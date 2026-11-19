import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';

let mpesaTablesInitialized = false;

async function ensureMpesaTables() {
  if (mpesaTablesInitialized) return;

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS mpesa_transactions (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      branch_id INTEGER,
      direction VARCHAR(20) NOT NULL,
      channel_type VARCHAR(40) NOT NULL,
      mpesa_receipt_number VARCHAR(100),
      checkout_request_id VARCHAR(150),
      merchant_request_id VARCHAR(150),
      conversation_id VARCHAR(150),
      originator_conversation_id VARCHAR(150),
      phone_or_shortcode VARCHAR(64),
      account_reference VARCHAR(150),
      amount NUMERIC(14, 2) NOT NULL,
      sale_id INTEGER,
      supplier_id INTEGER,
      supplier_invoice_id INTEGER,
      counterparty_name VARCHAR(255),
      remarks TEXT,
      gateway_status VARCHAR(40) NOT NULL DEFAULT 'AWAITING_PIN',
      result_code VARCHAR(32),
      result_desc TEXT,
      raw_callback JSONB,
      synced_settlement_id INTEGER,
      created_by INTEGER,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_mpesa_tx_tenant
    ON mpesa_transactions (tenant_id, created_at DESC);
  `);

  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS uq_mpesa_checkout_req
    ON mpesa_transactions (checkout_request_id)
    WHERE checkout_request_id IS NOT NULL;
  `);

  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS uq_mpesa_conversation
    ON mpesa_transactions (conversation_id)
    WHERE conversation_id IS NOT NULL;
  `);

  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS uq_mpesa_receipt_tenant
    ON mpesa_transactions (tenant_id, mpesa_receipt_number)
    WHERE mpesa_receipt_number IS NOT NULL;
  `);

  // Ensure treasury_settlements exists for bidirectional sync
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS treasury_settlements (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      branch_id INTEGER,
      document_number VARCHAR(64) NOT NULL,
      flow_direction VARCHAR(20) NOT NULL,
      payment_method VARCHAR(100) NOT NULL,
      clearing_channel VARCHAR(150) NOT NULL,
      reference_code VARCHAR(150),
      amount NUMERIC(14, 2) NOT NULL,
      supplier_id INTEGER,
      supplier_invoice_id INTEGER,
      origin_payment_id INTEGER,
      counterparty_name VARCHAR(255),
      counterparty_ref VARCHAR(150),
      description TEXT,
      clearing_status VARCHAR(40) DEFAULT 'POSTED_UNRECONCILED',
      reconciled_at TIMESTAMP,
      reconciled_by INTEGER,
      created_by INTEGER,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  mpesaTablesInitialized = true;
}

function resolveAuthContext(req: Request) {
  const user = (req as any).user;
  const rawTenant = Number(user?.tenantId ?? req.body?.tenantId ?? 0);
  const rawBranch = Number(user?.branchId ?? req.body?.branchId ?? 0);
  const rawUser = Number(user?.userId ?? user?.id ?? req.body?.userId ?? 0);

  return {
    tenantId: !isNaN(rawTenant) && rawTenant > 0 ? rawTenant : 0,
    branchId: !isNaN(rawBranch) && rawBranch > 0 ? rawBranch : null,
    userId: !isNaN(rawUser) && rawUser > 0 ? rawUser : null,
  };
}

function getDarajaConfig() {
  const env = (process.env.DARAJA_ENV || 'sandbox').toLowerCase() === 'production'
    ? 'production'
    : 'sandbox';
  const baseUrl =
    env === 'production'
      ? 'https://api.safaricom.co.ke'
      : 'https://sandbox.safaricom.co.ke';

  const consumerKey = process.env.DARAJA_CONSUMER_KEY || '';
  const consumerSecret = process.env.DARAJA_CONSUMER_SECRET || '';
  const shortcode = process.env.DARAJA_SHORTCODE || '';
  const passkey = process.env.DARAJA_PASSKEY || '';
  const callbackUrl = process.env.DARAJA_CALLBACK_URL || '';

  const initiatorName = process.env.DARAJA_INITIATOR_NAME || '';
  const securityCredential = process.env.DARAJA_SECURITY_CREDENTIAL || '';
  const b2bResultUrl = process.env.DARAJA_B2B_RESULT_URL || '';
  const b2bTimeoutUrl = process.env.DARAJA_B2B_TIMEOUT_URL || '';

  const stkMissing: string[] = [];
  if (!consumerKey) stkMissing.push('DARAJA_CONSUMER_KEY');
  if (!consumerSecret) stkMissing.push('DARAJA_CONSUMER_SECRET');
  if (!shortcode) stkMissing.push('DARAJA_SHORTCODE');
  if (!passkey) stkMissing.push('DARAJA_PASSKEY');
  if (!callbackUrl) stkMissing.push('DARAJA_CALLBACK_URL');

  const b2bMissing: string[] = [];
  if (!consumerKey) b2bMissing.push('DARAJA_CONSUMER_KEY');
  if (!consumerSecret) b2bMissing.push('DARAJA_CONSUMER_SECRET');
  if (!shortcode) b2bMissing.push('DARAJA_SHORTCODE');
  if (!initiatorName) b2bMissing.push('DARAJA_INITIATOR_NAME');
  if (!securityCredential) b2bMissing.push('DARAJA_SECURITY_CREDENTIAL');
  if (!b2bResultUrl) b2bMissing.push('DARAJA_B2B_RESULT_URL');
  if (!b2bTimeoutUrl) b2bMissing.push('DARAJA_B2B_TIMEOUT_URL');

  return {
    env,
    baseUrl,
    consumerKey,
    consumerSecret,
    shortcode,
    passkey,
    callbackUrl,
    initiatorName,
    securityCredential,
    b2bResultUrl,
    b2bTimeoutUrl,
    stkConfigured: stkMissing.length === 0,
    b2bConfigured: b2bMissing.length === 0,
    stkMissing,
    b2bMissing,
  };
}

function normalizeKenyanPhone(raw: string): string | null {
  const digits = String(raw || '').replace(/\D/g, '');
  if (/^254(7|1)\d{8}$/.test(digits)) return digits;
  if (/^0(7|1)\d{8}$/.test(digits)) return `254${digits.slice(1)}`;
  if (/^(7|1)\d{8}$/.test(digits)) return `254${digits}`;
  return null;
}

function formatDarajaTimestamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    date.getFullYear().toString() +
    pad(date.getMonth() + 1) +
    pad(date.getDate()) +
    pad(date.getHours()) +
    pad(date.getMinutes()) +
    pad(date.getSeconds())
  );
}

async function getDarajaAccessToken(): Promise<string> {
  const cfg = getDarajaConfig();
  const auth = Buffer.from(`${cfg.consumerKey}:${cfg.consumerSecret}`).toString('base64');

  const response = await fetch(
    `${cfg.baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
    {
      method: 'GET',
      headers: { Authorization: `Basic ${auth}` },
    }
  );

  const data: any = await response.json();
  if (!response.ok || !data?.access_token) {
    throw new Error(data?.errorMessage || 'Failed to authenticate with Safaricom Daraja OAuth.');
  }
  return data.access_token;
}

async function syncCompletedMpesaToLedger(txRow: any, receiptNumber: string | null) {
  if (!txRow || txRow.synced_settlement_id) return txRow?.synced_settlement_id || null;

  const tenantId = Number(txRow.tenant_id);
  const branchId = txRow.branch_id ? Number(txRow.branch_id) : null;
  const userId = txRow.created_by ? Number(txRow.created_by) : null;
  const isInbound = txRow.direction === 'C2B_INBOUND';
  const amount = Number(txRow.amount || 0);

  const docPrefix = isInbound ? 'MPESA-AR' : 'MPESA-AP';
  const docNumber = `${docPrefix}-${String(txRow.id).padStart(6, '0')}`;
  const clearingChannel = isInbound
    ? 'M-Pesa Clearing'
    : `M-Pesa B2B (${txRow.phone_or_shortcode || txRow.channel_type})`;

  // 1. Insert verified & reconciled settlement document
  const settleRes = await db.execute(sql`
    INSERT INTO treasury_settlements (
      tenant_id,
      branch_id,
      document_number,
      flow_direction,
      payment_method,
      clearing_channel,
      reference_code,
      amount,
      supplier_id,
      supplier_invoice_id,
      counterparty_name,
      counterparty_ref,
      description,
      clearing_status,
      reconciled_at,
      reconciled_by,
      created_by
    )
    VALUES (
      ${tenantId},
      ${branchId},
      ${docNumber},
      ${isInbound ? 'INBOUND_AR' : 'OUTBOUND_AP'},
      ${isInbound ? 'M-Pesa STK Push' : 'M-Pesa B2B Paybill'},
      ${clearingChannel},
      ${receiptNumber || txRow.account_reference || null},
      ${amount.toFixed(2)},
      ${txRow.supplier_id || null},
      ${txRow.supplier_invoice_id || null},
      ${txRow.counterparty_name || null},
      ${txRow.sale_id ? `POS Sale #${txRow.sale_id}` : txRow.account_reference || null},
      ${txRow.remarks || 'Verified via Safaricom Daraja callback'},
      'RECONCILED',
      NOW(),
      ${userId},
      ${userId}
    )
    RETURNING id;
  `);

  const settlementId = (((settleRes as any).rows || settleRes || []) as any[])[0]?.id || null;

  if (settlementId) {
    await db.execute(sql`
      UPDATE mpesa_transactions
      SET synced_settlement_id = ${settlementId}, updated_at = NOW()
      WHERE id = ${txRow.id} AND tenant_id = ${tenantId};
    `);
  }

  // 2. If C2B STK is linked to a POS Sale, record verified payment in payments table if not already present
  if (isInbound && txRow.sale_id) {
    try {
      const existingPay = await db.execute(sql`
        SELECT p.id FROM payments p
        INNER JOIN sales s ON p.sale_id = s.id
        WHERE p.sale_id = ${txRow.sale_id}
          AND s.tenant_id = ${tenantId}
          AND LOWER(p.payment_method) LIKE '%pesa%'
          AND p.amount = ${amount.toFixed(2)}
        LIMIT 1;
      `);
      const existingPayRows: any[] = ((existingPay as any).rows || existingPay || []) as any[];
      if (existingPayRows.length === 0) {
        await db.execute(sql`
          INSERT INTO payments (sale_id, payment_method, amount, status)
          VALUES (${txRow.sale_id}, 'M-Pesa', ${amount.toFixed(2)}, 'completed');
        `);
      }
    } catch (payErr: any) {
      console.warn('POS payment sync skipped:', payErr.message);
    }
  }

  // 3. If B2B AP Payout is linked to a Supplier Invoice, recalculate invoice payment_status
  if (!isInbound && txRow.supplier_invoice_id) {
    const sumRes = await db.execute(sql`
      SELECT
        si.invoice_total AS "invoiceTotal",
        COALESCE(SUM(ts.amount), 0) AS "totalPaid"
      FROM supplier_invoices si
      LEFT JOIN treasury_settlements ts
        ON ts.supplier_invoice_id = si.id
        AND ts.tenant_id = ${tenantId}
        AND ts.flow_direction = 'OUTBOUND_AP'
      WHERE si.id = ${txRow.supplier_invoice_id} AND si.tenant_id = ${tenantId}
      GROUP BY si.id, si.invoice_total;
    `);

    const agg = (((sumRes as any).rows || sumRes || []) as any[])[0];
    if (agg) {
      const totalPaid = Number(agg.totalPaid || 0);
      const invoiceTotal = Number(agg.invoiceTotal || 0);
      const nextStatus = totalPaid >= invoiceTotal ? 'PAID' : 'PARTIALLY_PAID';

      await db.execute(sql`
        UPDATE supplier_invoices
        SET payment_status = ${nextStatus}
        WHERE id = ${txRow.supplier_invoice_id} AND tenant_id = ${tenantId};
      `);
    }
  }

  return settlementId;
}

export async function getMpesaConsole(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureMpesaTables();
    const cfg = getDarajaConfig();

    // 1. Direct Daraja M-Pesa gateway records for this tenant
    const gwRes = await db.execute(sql`
      SELECT
        m.id,
        m.direction,
        m.channel_type AS "channelType",
        m.mpesa_receipt_number AS "mpesaReceiptNumber",
        m.checkout_request_id AS "checkoutRequestId",
        m.conversation_id AS "conversationId",
        m.phone_or_shortcode AS "phoneOrShortcode",
        m.account_reference AS "accountReference",
        m.amount,
        m.sale_id AS "saleId",
        m.supplier_id AS "supplierId",
        m.supplier_invoice_id AS "supplierInvoiceId",
        COALESCE(
          NULLIF(TRIM(m.counterparty_name), ''),
          NULLIF(TRIM(to_jsonb(s)->>'company_name'), ''),
          NULLIF(TRIM(to_jsonb(s)->>'supplier_name'), ''),
          NULLIF(TRIM(to_jsonb(s)->>'name'), '')
        ) AS "counterpartyName",
        si.invoice_number AS "invoiceNumber",
        m.remarks,
        m.gateway_status AS "gatewayStatus",
        m.result_code AS "resultCode",
        m.result_desc AS "resultDesc",
        m.synced_settlement_id AS "syncedSettlementId",
        m.created_at AS "createdAt"
      FROM mpesa_transactions m
      LEFT JOIN suppliers s ON m.supplier_id = s.id AND s.tenant_id = ${tenantId}
      LEFT JOIN supplier_invoices si ON m.supplier_invoice_id = si.id AND si.tenant_id = ${tenantId}
      WHERE m.tenant_id = ${tenantId}
      ORDER BY m.created_at DESC
      LIMIT 200;
    `);

    const gatewayRows: any[] = (((gwRes as any).rows || gwRes || []) as any[]).map((r: any) => ({
      id: r.id,
      source: 'DARAJA_GATEWAY',
      direction: r.direction,
      channelType: r.channelType,
      mpesaReceiptNumber: r.mpesaReceiptNumber || null,
      checkoutRequestId: r.checkoutRequestId || null,
      conversationId: r.conversationId || null,
      phoneOrShortcode: r.phoneOrShortcode || null,
      accountReference: r.accountReference || null,
      amount: Number(r.amount || 0),
      saleId: r.saleId || null,
      supplierId: r.supplierId || null,
      supplierInvoiceId: r.supplierInvoiceId || null,
      beneficiaryOrOrderRef: r.invoiceNumber
        ? `${r.counterpartyName || 'Supplier'} (${r.invoiceNumber})`
        : r.saleId
          ? `POS Sale #${r.saleId}`
          : r.counterpartyName || 'Direct Counter Checkout',
      remarks: r.remarks || null,
      gatewayStatus: r.gatewayStatus,
      resultCode: r.resultCode || null,
      resultDesc: r.resultDesc || null,
      syncedSettlementId: r.syncedSettlementId || null,
      createdAt: r.createdAt,
    }));

    const syncedSettlementIds = new Set(
      gatewayRows
        .filter((r) => r.syncedSettlementId !== null)
        .map((r) => Number(r.syncedSettlementId))
    );
    const knownReceipts = new Set(
      gatewayRows
        .filter((r) => r.mpesaReceiptNumber)
        .map((r) => String(r.mpesaReceiptNumber).toUpperCase())
    );
    const knownSaleIds = new Set(
      gatewayRows
        .filter((r) => r.saleId !== null && r.gatewayStatus === 'COMPLETED')
        .map((r) => Number(r.saleId))
    );

    // 2. Sync M-Pesa rows from treasury_settlements (AP payouts & reconciled AR entries)
    let settlementMpesaRows: any[] = [];
    try {
      const tsRes = await db.execute(sql`
        SELECT
          ts.id,
          ts.document_number AS "documentNumber",
          ts.flow_direction AS "flowDirection",
          ts.payment_method AS "paymentMethod",
          ts.clearing_channel AS "clearingChannel",
          ts.reference_code AS "referenceCode",
          ts.amount,
          ts.origin_payment_id AS "originPaymentId",
          ts.supplier_id AS "supplierId",
          ts.supplier_invoice_id AS "supplierInvoiceId",
          COALESCE(
            NULLIF(TRIM(ts.counterparty_name), ''),
            NULLIF(TRIM(to_jsonb(s)->>'company_name'), ''),
            NULLIF(TRIM(to_jsonb(s)->>'supplier_name'), ''),
            NULLIF(TRIM(to_jsonb(s)->>'name'), '')
          ) AS "counterpartyName",
          COALESCE(NULLIF(TRIM(ts.counterparty_ref), ''), si.invoice_number) AS "counterpartyRef",
          ts.description,
          ts.clearing_status AS "clearingStatus",
          ts.created_at AS "createdAt"
        FROM treasury_settlements ts
        LEFT JOIN suppliers s ON ts.supplier_id = s.id AND s.tenant_id = ${tenantId}
        LEFT JOIN supplier_invoices si ON ts.supplier_invoice_id = si.id AND si.tenant_id = ${tenantId}
        WHERE ts.tenant_id = ${tenantId}
          AND (
            LOWER(COALESCE(ts.payment_method, '')) LIKE '%pesa%'
            OR LOWER(COALESCE(ts.clearing_channel, '')) LIKE '%pesa%'
          )
        ORDER BY ts.created_at DESC
        LIMIT 200;
      `);

      const rawTs: any[] = ((tsRes as any).rows || tsRes || []) as any[];
      settlementMpesaRows = rawTs
        .filter((r: any) => !syncedSettlementIds.has(Number(r.id)))
        .map((r: any) => {
          const isInbound = r.flowDirection === 'INBOUND_AR';
          if (r.referenceCode) knownReceipts.add(String(r.referenceCode).toUpperCase());
          return {
            id: `settle-${r.id}`,
            source: 'TREASURY_SETTLEMENT',
            direction: isInbound ? 'C2B_INBOUND' : 'B2B_OUTBOUND',
            channelType: isInbound ? 'POS_MPESA' : 'B2B_PAYBILL',
            mpesaReceiptNumber: r.referenceCode || r.documentNumber,
            checkoutRequestId: null,
            conversationId: null,
            phoneOrShortcode: null,
            accountReference: r.counterpartyRef || r.documentNumber,
            amount: Number(r.amount || 0),
            saleId: null,
            originPaymentId: r.originPaymentId ? Number(r.originPaymentId) : null,
            supplierId: r.supplierId || null,
            supplierInvoiceId: r.supplierInvoiceId || null,
            beneficiaryOrOrderRef: r.counterpartyName
              ? r.counterpartyRef
                ? `${r.counterpartyName} (${r.counterpartyRef})`
                : r.counterpartyName
              : r.counterpartyRef || 'Treasury Settlement',
            remarks: r.description || null,
            gatewayStatus: r.clearingStatus === 'RECONCILED' ? 'COMPLETED' : 'POSTED_UNRECONCILED',
            resultCode: null,
            resultDesc: null,
            syncedSettlementId: r.id,
            createdAt: r.createdAt,
          };
        });
    } catch (tsErr: any) {
      console.warn('Treasury M-Pesa sync warning:', tsErr.message);
    }

    const syncedOriginPaymentIds = new Set(
      settlementMpesaRows
        .filter((r) => r.originPaymentId !== null && r.originPaymentId !== undefined)
        .map((r) => Number(r.originPaymentId))
    );

    // 3. Sync live M-Pesa POS checkout payments (strict INNER JOIN sales for tenant isolation)
    let posMpesaRows: any[] = [];
    try {
      const posRes = await db.execute(sql`
        SELECT
          p.id,
          p.sale_id AS "saleId",
          p.payment_method AS "paymentMethod",
          p.amount,
          p.status,
          COALESCE(
            NULLIF(TRIM(to_jsonb(p)->>'mpesa_receipt_number'), ''),
            NULLIF(TRIM(to_jsonb(p)->>'mpesa_code'), ''),
            NULLIF(TRIM(to_jsonb(p)->>'transaction_reference'), ''),
            NULLIF(TRIM(to_jsonb(p)->>'reference'), ''),
            NULLIF(TRIM(to_jsonb(s)->>'receipt_number'), '')
          ) AS "receiptRef",
          COALESCE(
            NULLIF(TRIM(to_jsonb(p)->>'phone_number'), ''),
            NULLIF(TRIM(to_jsonb(s)->>'customer_phone'), '')
          ) AS "phoneNumber",
          COALESCE(p.created_at, NOW()) AS "createdAt"
        FROM payments p
        INNER JOIN sales s ON p.sale_id = s.id
        WHERE s.tenant_id = ${tenantId}
          AND LOWER(COALESCE(p.payment_method, '')) LIKE '%pesa%'
        ORDER BY p.created_at DESC
        LIMIT 200;
      `);

      const rawPos: any[] = ((posRes as any).rows || posRes || []) as any[];
      posMpesaRows = rawPos
        .filter((p: any) => {
          if (syncedOriginPaymentIds.has(Number(p.id))) return false;
          if (p.saleId && knownSaleIds.has(Number(p.saleId))) return false;
          if (p.receiptRef && knownReceipts.has(String(p.receiptRef).toUpperCase())) return false;
          return true;
        })
        .map((p: any) => {
          const st = String(p.status || '').toLowerCase();
          let normalizedStatus = 'COMPLETED';
          if (st.includes('fail') || st.includes('cancel') || st.includes('void')) {
            normalizedStatus = 'FAILED';
          } else if (st.includes('pend') || st.includes('await')) {
            normalizedStatus = 'AWAITING_PIN';
          }

          return {
            id: `pos-mpesa-${p.id}`,
            source: 'POS_CHECKOUT',
            direction: 'C2B_INBOUND',
            channelType: 'POS_MPESA',
            mpesaReceiptNumber: p.receiptRef || null,
            checkoutRequestId: null,
            conversationId: null,
            phoneOrShortcode: p.phoneNumber || null,
            accountReference: p.saleId ? `SALE-${p.saleId}` : `PMT-${p.id}`,
            amount: Number(p.amount || 0),
            saleId: p.saleId || null,
            supplierId: null,
            supplierInvoiceId: null,
            beneficiaryOrOrderRef: p.saleId ? `POS Sale #${p.saleId}` : `Payment #${p.id}`,
            remarks: null,
            gatewayStatus: normalizedStatus,
            resultCode: null,
            resultDesc: null,
            syncedSettlementId: null,
            createdAt: p.createdAt,
          };
        });
    } catch (posErr: any) {
      console.warn('POS M-Pesa sync warning:', posErr.message);
    }

    // 4. Recent tenant POS sales for the STK Push "Active POS Sale" selector
    let activeSales: any[] = [];
    try {
      const salesRes = await db.execute(sql`
        SELECT
          s.id,
          COALESCE(
            NULLIF(TRIM(to_jsonb(s)->>'receipt_number'), ''),
            'SALE-' || s.id::text
          ) AS "saleRef",
          COALESCE(
            (to_jsonb(s)->>'total_amount')::numeric,
            (to_jsonb(s)->>'grand_total')::numeric,
            (to_jsonb(s)->>'total')::numeric,
            0
          ) AS "totalAmount",
          COALESCE(
            NULLIF(TRIM(to_jsonb(s)->>'customer_name'), ''),
            NULLIF(TRIM(to_jsonb(s)->>'patient_name'), '')
          ) AS "customerName",
          s.created_at AS "createdAt"
        FROM sales s
        WHERE s.tenant_id = ${tenantId}
        ORDER BY s.created_at DESC
        LIMIT 30;
      `);
      activeSales = (((salesRes as any).rows || salesRes || []) as any[]).map((s: any) => ({
        id: Number(s.id),
        saleRef: s.saleRef,
        totalAmount: Number(s.totalAmount || 0),
        customerName: s.customerName || null,
        createdAt: s.createdAt,
      }));
    } catch (salesErr: any) {
      console.warn('Active POS sales lookup warning:', salesErr.message);
    }

    // 5. Merge chronologically
    const allTransactions = [...gatewayRows, ...settlementMpesaRows, ...posMpesaRows].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    // 6. Compute real KPIs strictly from confirmed / posted tenant figures (exclude FAILED/TIMEOUT/AWAITING_PIN from settled totals)
    const settledStatuses = new Set(['COMPLETED', 'POSTED_UNRECONCILED']);
    const pendingStatuses = new Set(['AWAITING_PIN', 'QUEUED', 'PENDING']);

    const totalInflow = allTransactions
      .filter((t) => t.direction === 'C2B_INBOUND' && settledStatuses.has(t.gatewayStatus))
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);

    const totalOutflow = allTransactions
      .filter((t) => t.direction === 'B2B_OUTBOUND' && settledStatuses.has(t.gatewayStatus))
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);

    const pendingCount = allTransactions.filter((t) =>
      pendingStatuses.has(t.gatewayStatus)
    ).length;

    return res.status(200).json({
      gateway: {
        environment: cfg.stkConfigured || cfg.b2bConfigured ? cfg.env : 'unconfigured',
        stkConfigured: cfg.stkConfigured,
        b2bConfigured: cfg.b2bConfigured,
        stkMissing: cfg.stkMissing,
        b2bMissing: cfg.b2bMissing,
      },
      summary: {
        totalInflow,
        totalOutflow,
        netLiquidity: totalInflow - totalOutflow,
        pendingCount,
      },
      activeSales,
      transactions: allTransactions,
    });
  } catch (error: any) {
    console.error('MPESA CONSOLE FETCH ERROR:', error);
    return res.status(500).json({ error: 'Failed to load M-Pesa gateway console.' });
  }
}

export async function initiateStkPush(req: Request, res: Response) {
  try {
    const { tenantId, branchId, userId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureMpesaTables();
    const cfg = getDarajaConfig();

    if (!cfg.stkConfigured) {
      return res.status(503).json({
        error: `Safaricom Daraja STK Push is not configured on this server. Missing environment variables: ${cfg.stkMissing.join(', ')}.`,
      });
    }

    const { phoneNumber, amount, accountReference, saleId, remarks } = req.body;
    const normalizedPhone = normalizeKenyanPhone(phoneNumber);
    const numericAmount = Math.round(Number(amount));

    if (!normalizedPhone) {
      return res.status(400).json({
        error: 'Enter a valid Kenyan M-Pesa mobile number (e.g. 0712345678 or 254712345678).',
      });
    }
    if (isNaN(numericAmount) || numericAmount < 1) {
      return res.status(400).json({ error: 'STK Push amount must be at least KES 1.' });
    }

    let resolvedSaleId: number | null = null;
    let resolvedCounterparty: string | null = null;

    if (saleId) {
      const parsedSaleId = Number(saleId);
      const saleCheck = await db.execute(sql`
        SELECT
          s.id,
          COALESCE(
            NULLIF(TRIM(to_jsonb(s)->>'customer_name'), ''),
            NULLIF(TRIM(to_jsonb(s)->>'patient_name'), '')
          ) AS "customerName"
        FROM sales s
        WHERE s.id = ${parsedSaleId} AND s.tenant_id = ${tenantId}
        LIMIT 1;
      `);
      const saleRow = (((saleCheck as any).rows || saleCheck || []) as any[])[0];
      if (!saleRow) {
        return res.status(404).json({ error: 'Selected POS sale was not found for this pharmacy tenant.' });
      }
      resolvedSaleId = Number(saleRow.id);
      resolvedCounterparty = saleRow.customerName || `POS Sale #${saleRow.id}`;
    }

    const cleanAccountRef = String(
      accountReference || (resolvedSaleId ? `SALE-${resolvedSaleId}` : `PHARM-${Date.now().toString().slice(-6)}`)
    )
      .trim()
      .slice(0, 12);

    const cleanRemarks = String(remarks || 'Pharmacy POS Settlement').trim().slice(0, 13);

    // Real Safaricom Daraja STK Push API Request
    const accessToken = await getDarajaAccessToken();
    const timestamp = formatDarajaTimestamp(new Date());
    const password = Buffer.from(`${cfg.shortcode}${cfg.passkey}${timestamp}`).toString('base64');

    const darajaRes = await fetch(`${cfg.baseUrl}/mpesa/stkpush/v1/processrequest`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        BusinessShortCode: cfg.shortcode,
        Password: password,
        Timestamp: timestamp,
        TransactionType: process.env.DARAJA_TRANSACTION_TYPE || 'CustomerPayBillOnline',
        Amount: numericAmount,
        PartyA: normalizedPhone,
        PartyB: process.env.DARAJA_PARTY_B || cfg.shortcode,
        PhoneNumber: normalizedPhone,
        CallBackURL: cfg.callbackUrl,
        AccountReference: cleanAccountRef,
        TransactionDesc: cleanRemarks,
      }),
    });

    const darajaData: any = await darajaRes.json();
    if (!darajaRes.ok || darajaData?.ResponseCode !== '0') {
      return res.status(502).json({
        error: darajaData?.errorMessage || darajaData?.ResponseDescription || 'Daraja rejected the STK Push request.',
      });
    }

    const insertRes = await db.execute(sql`
      INSERT INTO mpesa_transactions (
        tenant_id,
        branch_id,
        direction,
        channel_type,
        checkout_request_id,
        merchant_request_id,
        phone_or_shortcode,
        account_reference,
        amount,
        sale_id,
        counterparty_name,
        remarks,
        gateway_status,
        created_by
      )
      VALUES (
        ${tenantId},
        ${branchId},
        'C2B_INBOUND',
        'STK_PUSH',
        ${darajaData.CheckoutRequestID || null},
        ${darajaData.MerchantRequestID || null},
        ${normalizedPhone},
        ${cleanAccountRef},
        ${numericAmount.toFixed(2)},
        ${resolvedSaleId},
        ${resolvedCounterparty},
        ${remarks ? String(remarks).trim() : null},
        'AWAITING_PIN',
        ${userId}
      )
      RETURNING *;
    `);

    const created = (((insertRes as any).rows || insertRes || []) as any[])[0];
    return res.status(201).json({
      success: true,
      message: darajaData.CustomerMessage || 'STK Push dispatched to handset. Awaiting customer PIN.',
      transaction: created,
    });
  } catch (error: any) {
    console.error('MPESA STK PUSH ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to dispatch M-Pesa STK Push.' });
  }
}

export async function initiateB2bPayout(req: Request, res: Response) {
  try {
    const { tenantId, branchId, userId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureMpesaTables();
    const cfg = getDarajaConfig();

    if (!cfg.b2bConfigured) {
      return res.status(503).json({
        error: `Safaricom Daraja B2B Payout is not configured on this server. Missing environment variables: ${cfg.b2bMissing.join(', ')}.`,
      });
    }

    const {
      receiverAccountType,
      shortcode,
      amount,
      accountReference,
      supplierId,
      supplierInvoiceId,
      remarks,
    } = req.body;

    const cleanShortcode = String(shortcode || '').replace(/\D/g, '');
    const numericAmount = Number(amount);
    const isBuyGoods = String(receiverAccountType || '').toLowerCase().includes('till') ||
      String(receiverAccountType || '').toLowerCase().includes('goods');

    if (!cleanShortcode || cleanShortcode.length < 5) {
      return res.status(400).json({ error: 'Enter a valid supplier Paybill or Buy Goods Till number.' });
    }
    if (isNaN(numericAmount) || numericAmount < 10) {
      return res.status(400).json({ error: 'B2B disbursement amount must be at least KES 10.' });
    }
    if (!isBuyGoods && !String(accountReference || '').trim()) {
      return res.status(400).json({ error: 'Account Reference is required for Business Paybill payouts.' });
    }

    let resolvedSupplierId = supplierId ? Number(supplierId) : null;
    let resolvedInvoiceId = supplierInvoiceId ? Number(supplierInvoiceId) : null;
    let resolvedSupplierName: string | null = null;
    let resolvedAccountRef = String(accountReference || '').trim();

    // Enforce tenant ownership on linked Supplier Invoice
    if (resolvedInvoiceId) {
      const invRes = await db.execute(sql`
        SELECT
          si.id,
          si.supplier_id AS "supplierId",
          si.invoice_number AS "invoiceNumber",
          COALESCE(
            NULLIF(TRIM(to_jsonb(s)->>'company_name'), ''),
            NULLIF(TRIM(to_jsonb(s)->>'supplier_name'), ''),
            NULLIF(TRIM(to_jsonb(s)->>'name'), '')
          ) AS "supplierName"
        FROM supplier_invoices si
        LEFT JOIN suppliers s ON si.supplier_id = s.id AND s.tenant_id = ${tenantId}
        WHERE si.id = ${resolvedInvoiceId} AND si.tenant_id = ${tenantId}
        LIMIT 1;
      `);
      const invRow = (((invRes as any).rows || invRes || []) as any[])[0];
      if (!invRow) {
        return res.status(404).json({ error: 'Selected supplier invoice not found for this pharmacy tenant.' });
      }
      resolvedSupplierId = invRow.supplierId || resolvedSupplierId;
      resolvedSupplierName = invRow.supplierName || resolvedSupplierName;
      if (!resolvedAccountRef) resolvedAccountRef = invRow.invoiceNumber;
    } else if (resolvedSupplierId) {
      const supRes = await db.execute(sql`
        SELECT COALESCE(
          NULLIF(TRIM(to_jsonb(s)->>'company_name'), ''),
          NULLIF(TRIM(to_jsonb(s)->>'supplier_name'), ''),
          NULLIF(TRIM(to_jsonb(s)->>'name'), '')
        ) AS "supplierName"
        FROM suppliers s
        WHERE s.id = ${resolvedSupplierId} AND s.tenant_id = ${tenantId}
        LIMIT 1;
      `);
      const supRow = (((supRes as any).rows || supRes || []) as any[])[0];
      if (!supRow) {
        return res.status(404).json({ error: 'Selected supplier not found for this pharmacy tenant.' });
      }
      resolvedSupplierName = supRow.supplierName || null;
    }

    // Real Safaricom Daraja B2B API Request
    const accessToken = await getDarajaAccessToken();
    const darajaRes = await fetch(`${cfg.baseUrl}/mpesa/b2b/v1/paymentrequest`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        Initiator: cfg.initiatorName,
        SecurityCredential: cfg.securityCredential,
        CommandID: isBuyGoods ? 'BusinessBuyGoods' : 'BusinessPayBill',
        SenderIdentifierType: '4',
        RecieverIdentifierType: '4',
        Amount: Math.round(numericAmount),
        PartyA: cfg.shortcode,
        PartyB: cleanShortcode,
        AccountReference: resolvedAccountRef || cleanShortcode,
        Remarks: String(remarks || 'Supplier Invoice Settlement').trim().slice(0, 100),
        QueueTimeOutURL: cfg.b2bTimeoutUrl,
        ResultURL: cfg.b2bResultUrl,
      }),
    });

    const darajaData: any = await darajaRes.json();
    if (!darajaRes.ok || darajaData?.ResponseCode !== '0') {
      return res.status(502).json({
        error: darajaData?.errorMessage || darajaData?.ResponseDescription || 'Daraja rejected the B2B payout request.',
      });
    }

    const insertRes = await db.execute(sql`
      INSERT INTO mpesa_transactions (
        tenant_id,
        branch_id,
        direction,
        channel_type,
        conversation_id,
        originator_conversation_id,
        phone_or_shortcode,
        account_reference,
        amount,
        supplier_id,
        supplier_invoice_id,
        counterparty_name,
        remarks,
        gateway_status,
        created_by
      )
      VALUES (
        ${tenantId},
        ${branchId},
        'B2B_OUTBOUND',
        ${isBuyGoods ? 'BUY_GOODS' : 'PAYBILL'},
        ${darajaData.ConversationID || null},
        ${darajaData.OriginatorConversationID || null},
        ${cleanShortcode},
        ${resolvedAccountRef || null},
        ${numericAmount.toFixed(2)},
        ${resolvedSupplierId},
        ${resolvedInvoiceId},
        ${resolvedSupplierName},
        ${remarks ? String(remarks).trim() : null},
        'QUEUED',
        ${userId}
      )
      RETURNING *;
    `);

    const created = (((insertRes as any).rows || insertRes || []) as any[])[0];
    return res.status(201).json({
      success: true,
      message: darajaData.ResponseDescription || 'B2B payout queued with Safaricom Daraja. Awaiting settlement confirmation.',
      transaction: created,
    });
  } catch (error: any) {
    console.error('MPESA B2B PAYOUT ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to authorize M-Pesa B2B payout.' });
  }
}

export async function queryStkPushStatus(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureMpesaTables();
    const cfg = getDarajaConfig();
    if (!cfg.stkConfigured) {
      return res.status(503).json({ error: 'Daraja STK credentials are not configured.' });
    }

    const txId = Number(req.params.id);
    if (isNaN(txId) || txId <= 0) {
      return res.status(400).json({ error: 'Invalid transaction ID.' });
    }

    const txRes = await db.execute(sql`
      SELECT * FROM mpesa_transactions
      WHERE id = ${txId} AND tenant_id = ${tenantId}
      LIMIT 1;
    `);
    const txRow = (((txRes as any).rows || txRes || []) as any[])[0];
    if (!txRow || !txRow.checkout_request_id) {
      return res.status(404).json({ error: 'Daraja STK transaction not found for this tenant.' });
    }

    if (txRow.gateway_status === 'COMPLETED') {
      return res.status(200).json({ success: true, status: 'COMPLETED', transaction: txRow });
    }

    const accessToken = await getDarajaAccessToken();
    const timestamp = formatDarajaTimestamp(new Date());
    const password = Buffer.from(`${cfg.shortcode}${cfg.passkey}${timestamp}`).toString('base64');

    const queryRes = await fetch(`${cfg.baseUrl}/mpesa/stkpushquery/v1/query`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        BusinessShortCode: cfg.shortcode,
        Password: password,
        Timestamp: timestamp,
        CheckoutRequestID: txRow.checkout_request_id,
      }),
    });

    const queryData: any = await queryRes.json();
    const resultCode = String(queryData?.ResultCode ?? '');
    const resultDesc = String(queryData?.ResultDesc || queryData?.errorMessage || '');

    let nextStatus = txRow.gateway_status;
    if (resultCode === '0') {
      nextStatus = 'COMPLETED';
    } else if (resultCode === '1037') {
      nextStatus = 'TIMEOUT';
    } else if (resultCode === '1032') {
      nextStatus = 'CANCELLED';
    } else if (resultCode && resultCode !== '0') {
      nextStatus = 'FAILED';
    }

    await db.execute(sql`
      UPDATE mpesa_transactions
      SET
        gateway_status = ${nextStatus},
        result_code = ${resultCode || null},
        result_desc = ${resultDesc || null},
        updated_at = NOW()
      WHERE id = ${txRow.id} AND tenant_id = ${tenantId};
    `);

    if (nextStatus === 'COMPLETED') {
      await syncCompletedMpesaToLedger(txRow, txRow.mpesa_receipt_number || null);
    }

    return res.status(200).json({
      success: true,
      status: nextStatus,
      resultCode,
      resultDesc,
    });
  } catch (error: any) {
    console.error('MPESA STK QUERY ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to query Daraja status.' });
  }
}

// Public Safaricom Daraja STK Callback Webhook (Idempotent & Tenant-Derived from CheckoutRequestID)
export async function handleDarajaStkCallback(req: Request, res: Response) {
  try {
    const webhookSecret = process.env.DARAJA_WEBHOOK_SECRET;
    if (webhookSecret && req.query.secret !== webhookSecret) {
      return res.status(403).json({ ResultCode: 1, ResultDesc: 'Forbidden webhook token' });
    }

    await ensureMpesaTables();
    const stkCallback = req.body?.Body?.stkCallback;
    if (!stkCallback?.CheckoutRequestID) {
      return res.status(200).json({ ResultCode: 0, ResultDesc: 'Ignored malformed payload' });
    }

    const checkoutId = String(stkCallback.CheckoutRequestID);
    const resultCode = Number(stkCallback.ResultCode);
    const resultDesc = String(stkCallback.ResultDesc || '');

    const txRes = await db.execute(sql`
      SELECT * FROM mpesa_transactions
      WHERE checkout_request_id = ${checkoutId}
      LIMIT 1;
    `);
    const txRow = (((txRes as any).rows || txRes || []) as any[])[0];
    if (!txRow) {
      return res.status(200).json({ ResultCode: 0, ResultDesc: 'Transaction not registered' });
    }

    // Idempotency guard: never replay an already completed transaction
    if (txRow.gateway_status === 'COMPLETED') {
      return res.status(200).json({ ResultCode: 0, ResultDesc: 'Already processed' });
    }

    if (resultCode === 0) {
      const items: any[] = stkCallback.CallbackMetadata?.Item || [];
      const findMeta = (name: string) => items.find((i) => i.Name === name)?.Value;
      const receipt = findMeta('MpesaReceiptNumber') ? String(findMeta('MpesaReceiptNumber')) : null;
      const paidAmount = findMeta('Amount') ? Number(findMeta('Amount')) : Number(txRow.amount);

      // Protect against duplicate receipt reuse across tenant
      if (receipt) {
        const dupCheck = await db.execute(sql`
          SELECT id FROM mpesa_transactions
          WHERE tenant_id = ${txRow.tenant_id}
            AND mpesa_receipt_number = ${receipt}
            AND id != ${txRow.id}
          LIMIT 1;
        `);
        const dupRows: any[] = ((dupCheck as any).rows || dupCheck || []) as any[];
        if (dupRows.length > 0) {
          return res.status(200).json({ ResultCode: 0, ResultDesc: 'Duplicate receipt ignored' });
        }
      }

      await db.execute(sql`
        UPDATE mpesa_transactions
        SET
          mpesa_receipt_number = ${receipt},
          amount = ${paidAmount.toFixed(2)},
          gateway_status = 'COMPLETED',
          result_code = '0',
          result_desc = ${resultDesc},
          raw_callback = ${JSON.stringify(req.body)}::jsonb,
          updated_at = NOW()
        WHERE id = ${txRow.id};
      `);

      await syncCompletedMpesaToLedger({ ...txRow, amount: paidAmount }, receipt);
    } else {
      const failStatus =
        resultCode === 1037 ? 'TIMEOUT' : resultCode === 1032 ? 'CANCELLED' : 'FAILED';

      await db.execute(sql`
        UPDATE mpesa_transactions
        SET
          gateway_status = ${failStatus},
          result_code = ${String(resultCode)},
          result_desc = ${resultDesc},
          raw_callback = ${JSON.stringify(req.body)}::jsonb,
          updated_at = NOW()
        WHERE id = ${txRow.id};
      `);
    }

    return res.status(200).json({ ResultCode: 0, ResultDesc: 'Accepted' });
  } catch (error: any) {
    console.error('DARAJA STK CALLBACK ERROR:', error);
    return res.status(200).json({ ResultCode: 0, ResultDesc: 'Logged error' });
  }
}

// Public Safaricom Daraja B2B Result Webhook (Idempotent & Syncs AP Invoices + Treasury)
export async function handleDarajaB2bCallback(req: Request, res: Response) {
  try {
    const webhookSecret = process.env.DARAJA_WEBHOOK_SECRET;
    if (webhookSecret && req.query.secret !== webhookSecret) {
      return res.status(403).json({ ResultCode: 1, ResultDesc: 'Forbidden webhook token' });
    }

    await ensureMpesaTables();
    const result = req.body?.Result;
    if (!result?.ConversationID) {
      return res.status(200).json({ ResultCode: 0, ResultDesc: 'Ignored malformed payload' });
    }

    const conversationId = String(result.ConversationID);
    const resultCode = Number(result.ResultCode);
    const resultDesc = String(result.ResultDesc || '');
    const transactionId = result.TransactionID ? String(result.TransactionID) : null;

    const txRes = await db.execute(sql`
      SELECT * FROM mpesa_transactions
      WHERE conversation_id = ${conversationId}
      LIMIT 1;
    `);
    const txRow = (((txRes as any).rows || txRes || []) as any[])[0];
    if (!txRow || txRow.gateway_status === 'COMPLETED') {
      return res.status(200).json({ ResultCode: 0, ResultDesc: 'Skipped or already processed' });
    }

    if (resultCode === 0) {
      await db.execute(sql`
        UPDATE mpesa_transactions
        SET
          mpesa_receipt_number = ${transactionId},
          gateway_status = 'COMPLETED',
          result_code = '0',
          result_desc = ${resultDesc},
          raw_callback = ${JSON.stringify(req.body)}::jsonb,
          updated_at = NOW()
        WHERE id = ${txRow.id};
      `);

      await syncCompletedMpesaToLedger(txRow, transactionId);
    } else {
      await db.execute(sql`
        UPDATE mpesa_transactions
        SET
          gateway_status = 'FAILED',
          result_code = ${String(resultCode)},
          result_desc = ${resultDesc},
          raw_callback = ${JSON.stringify(req.body)}::jsonb,
          updated_at = NOW()
        WHERE id = ${txRow.id};
      `);
    }

    return res.status(200).json({ ResultCode: 0, ResultDesc: 'Accepted' });
  } catch (error: any) {
    console.error('DARAJA B2B CALLBACK ERROR:', error);
    return res.status(200).json({ ResultCode: 0, ResultDesc: 'Logged error' });
  }
}