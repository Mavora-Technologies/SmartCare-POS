import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';

let tableInitialized = false;

async function ensureSettlementTable() {
  if (tableInitialized) return;
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS treasury_settlements (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      branch_id INTEGER DEFAULT 1,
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
  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_treasury_settlements_tenant
    ON treasury_settlements (tenant_id, created_at DESC);
  `);
  tableInitialized = true;
}

function resolveContext(req: Request) {
  const user = (req as any).user;
  const tenantId = Number(user?.tenantId || req.body?.tenantId || 0);
  const branchId = Number(req.body?.branchId || user?.branchId || 1);
  const userId = Number(user?.userId || user?.id || req.body?.userId || 1);
  return { tenantId, branchId, userId };
}

function mapChannelLabel(method: string): string {
  const m = (method || '').toLowerCase();
  if (m.includes('mpesa') || m.includes('m-pesa')) return 'M-Pesa Clearing';
  if (m.includes('card') || m.includes('pdq')) return 'Card Clearing';
  if (m.includes('bank') || m.includes('eft') || m.includes('rtgs')) return 'Bank Transfer Clearing';
  if (m.includes('insurance') || m.includes('sha') || m.includes('nhif')) return 'Insurance / SHA Clearing';
  return 'POS Cash Drawer Register';
}

export async function getSettlementLedger(req: Request, res: Response) {
  try {
    const { tenantId } = resolveContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureSettlementTable();

    // 1. Fetch tenant-scoped treasury settlement documents
    const ledgerRes = await db.execute(sql`
      SELECT
        ts.id,
        ts.document_number AS "documentNumber",
        ts.flow_direction AS "flowDirection",
        ts.payment_method AS "paymentMethod",
        ts.clearing_channel AS "clearingChannel",
        ts.reference_code AS "referenceCode",
        ts.amount,
        ts.supplier_id AS "supplierId",
        ts.supplier_invoice_id AS "supplierInvoiceId",
        ts.origin_payment_id AS "originPaymentId",
        COALESCE(
          ts.counterparty_name,
          to_jsonb(s)->>'company_name',
          to_jsonb(s)->>'supplier_name',
          to_jsonb(s)->>'name',
          'Walk-In / General'
        ) AS "counterpartyName",
        COALESCE(
          ts.counterparty_ref,
          si.invoice_number,
          'Unallocated'
        ) AS "counterpartyRef",
        ts.description,
        ts.clearing_status AS "clearingStatus",
        ts.reconciled_at AS "reconciledAt",
        ts.created_at AS "createdAt"
      FROM treasury_settlements ts
      LEFT JOIN suppliers s ON ts.supplier_id = s.id AND s.tenant_id = ${tenantId}
      LEFT JOIN supplier_invoices si ON ts.supplier_invoice_id = si.id AND si.tenant_id = ${tenantId}
      WHERE ts.tenant_id = ${tenantId}
      ORDER BY ts.created_at DESC;
    `);

    const settledRows: any[] = ((ledgerRes as any).rows || ledgerRes).map((row: any) => ({
      ...row,
      sourceType: 'TREASURY_DOCUMENT',
      amount: Number(row.amount || 0),
    }));

    const syncedOriginIds = new Set(
      settledRows
        .filter((r) => r.originPaymentId !== null && r.originPaymentId !== undefined)
        .map((r) => Number(r.originPaymentId))
    );

    // 2. Sync live POS inbound AR payments via INNER JOIN sales (matches exact schema)
    let livePosRows: any[] = [];
    try {
      const posRes = await db.execute(sql`
        SELECT
          p.id,
          p.sale_id AS "saleId",
          p.payment_method AS "paymentMethod",
          p.amount AS "rawAmount",
          p.status,
          COALESCE(
            to_jsonb(p)->>'transaction_reference',
            to_jsonb(p)->>'reference',
            to_jsonb(p)->>'mpesa_receipt_number',
            'SRV-' || p.id::text
          ) AS "referenceCode",
          COALESCE(p.created_at, NOW()) AS "createdAt"
        FROM payments p
        INNER JOIN sales s ON p.sale_id = s.id
        WHERE s.tenant_id = ${tenantId}
        ORDER BY p.created_at DESC
        LIMIT 200;
      `);

      const rawPos = (posRes as any).rows || posRes;
      livePosRows = rawPos
        .filter((p: any) => !syncedOriginIds.has(Number(p.id)))
        .map((p: any) => {
          const amount = Number(p.rawAmount || 0);
          return {
            id: `pos-${p.id}`,
            originPaymentId: Number(p.id),
            sourceType: 'POS_PAYMENT',
            documentNumber: `PMT-${String(p.id).padStart(6, '0')}`,
            flowDirection: 'INBOUND_AR',
            paymentMethod: p.paymentMethod || 'Cash',
            clearingChannel: mapChannelLabel(p.paymentMethod),
            referenceCode: p.referenceCode,
            amount,
            supplierId: null,
            supplierInvoiceId: null,
            counterpartyName: 'Pharmacy POS Customer',
            counterpartyRef: p.saleId ? `POS Sale #${p.saleId}` : `Receipt #${p.id}`,
            description: 'Automated inbound collection synced from Pharmacy POS checkout',
            clearingStatus: 'POSTED_UNRECONCILED',
            reconciledAt: null,
            createdAt: p.createdAt,
          };
        });
    } catch (posErr: any) {
      console.warn('POS payments sync warning:', posErr.message);
    }

    // 3. Merge and sort chronologically
    const allTransactions = [...settledRows, ...livePosRows].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    // 4. Calculate live KPI summaries
    const outboundApPayouts = allTransactions
      .filter((t) => t.flowDirection === 'OUTBOUND_AP')
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);

    const inboundArReceipts = allTransactions
      .filter((t) => t.flowDirection === 'INBOUND_AR')
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);

    const pendingClearingCount = allTransactions.filter(
      (t) => t.clearingStatus !== 'RECONCILED'
    ).length;

    return res.status(200).json({
      summary: {
        outboundApPayouts,
        inboundArReceipts,
        netCashPosition: inboundArReceipts - outboundApPayouts,
        pendingClearingCount,
      },
      transactions: allTransactions,
    });
  } catch (error: any) {
    console.error('SETTLEMENT LEDGER FETCH ERROR:', error);
    return res.status(500).json({ error: 'Failed to load treasury settlement ledger.' });
  }
}

export async function createSettlementDocument(req: Request, res: Response) {
  try {
    const { tenantId, branchId, userId } = resolveContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureSettlementTable();

    const {
      flowDirection,
      paymentMethod,
      clearingChannel,
      supplierId,
      supplierInvoiceId,
      amount,
      referenceCode,
      counterpartyName,
      description,
    } = req.body;

    const numericAmount = Number(amount);
    if (!flowDirection || !paymentMethod || !clearingChannel || isNaN(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({
        error: 'Payment flow, disbursement method, clearing account, and a valid positive amount are required.',
      });
    }

    const prefix = flowDirection === 'OUTBOUND_AP' ? 'DISB' : 'RCPT';
    const documentNumber = `${prefix}-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;

    let resolvedSupplierId = supplierId ? Number(supplierId) : null;
    let resolvedInvoiceId = supplierInvoiceId ? Number(supplierInvoiceId) : null;
    let resolvedCounterpartyName = counterpartyName || null;
    let resolvedCounterpartyRef =
      flowDirection === 'OUTBOUND_AP' ? 'On-Account Prepayment' : 'Direct Treasury Collection';

    // Validate & resolve linked Supplier Invoice strictly within this tenant
    if (flowDirection === 'OUTBOUND_AP' && resolvedInvoiceId) {
      const invRes = await db.execute(sql`
        SELECT
          si.id,
          si.supplier_id AS "supplierId",
          si.invoice_number AS "invoiceNumber",
          si.invoice_total AS "invoiceTotal",
          COALESCE(to_jsonb(s)->>'company_name', to_jsonb(s)->>'supplier_name', to_jsonb(s)->>'name') AS "supplierName"
        FROM supplier_invoices si
        LEFT JOIN suppliers s ON si.supplier_id = s.id AND s.tenant_id = ${tenantId}
        WHERE si.id = ${resolvedInvoiceId} AND si.tenant_id = ${tenantId}
        LIMIT 1;
      `);

      const invRows = (invRes as any).rows || invRes;
      if (!invRows || invRows.length === 0) {
        return res.status(404).json({ error: 'Selected supplier invoice not found for this pharmacy tenant.' });
      }

      const invoice = invRows[0];
      resolvedSupplierId = invoice.supplierId || resolvedSupplierId;
      resolvedCounterpartyName = invoice.supplierName || resolvedCounterpartyName;
      resolvedCounterpartyRef = invoice.invoiceNumber;
    } else if (resolvedSupplierId) {
      const supRes = await db.execute(sql`
        SELECT COALESCE(to_jsonb(s)->>'company_name', to_jsonb(s)->>'supplier_name', to_jsonb(s)->>'name') AS "supplierName"
        FROM suppliers s
        WHERE s.id = ${resolvedSupplierId} AND s.tenant_id = ${tenantId}
        LIMIT 1;
      `);
      const supRows = (supRes as any).rows || supRes;
      if (supRows && supRows[0]?.supplierName) {
        resolvedCounterpartyName = supRows[0].supplierName;
      }
    }

    // 1. Insert Treasury Payment Document
    const insertRes = await db.execute(sql`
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
        created_by
      )
      VALUES (
        ${tenantId},
        ${branchId},
        ${documentNumber},
        ${flowDirection},
        ${paymentMethod},
        ${clearingChannel},
        ${referenceCode || null},
        ${numericAmount.toFixed(2)},
        ${resolvedSupplierId},
        ${resolvedInvoiceId},
        ${resolvedCounterpartyName},
        ${resolvedCounterpartyRef},
        ${description || null},
        'POSTED_UNRECONCILED',
        ${userId}
      )
      RETURNING *;
    `);

    const createdDoc = ((insertRes as any).rows || insertRes)[0];

    // 2. BIDIRECTIONAL SYNC: Automatically update Supplier Invoice payment status
    let updatedInvoiceStatus: string | null = null;
    if (flowDirection === 'OUTBOUND_AP' && resolvedInvoiceId) {
      const sumRes = await db.execute(sql`
        SELECT
          si.invoice_total AS "invoiceTotal",
          COALESCE(SUM(ts.amount), 0) AS "totalPaid"
        FROM supplier_invoices si
        LEFT JOIN treasury_settlements ts
          ON ts.supplier_invoice_id = si.id
          AND ts.tenant_id = ${tenantId}
          AND ts.flow_direction = 'OUTBOUND_AP'
        WHERE si.id = ${resolvedInvoiceId} AND si.tenant_id = ${tenantId}
        GROUP BY si.id, si.invoice_total;
      `);

      const agg = ((sumRes as any).rows || sumRes)[0];
      if (agg) {
        const totalPaid = Number(agg.totalPaid || 0);
        const invoiceTotal = Number(agg.invoiceTotal || 0);
        updatedInvoiceStatus = totalPaid >= invoiceTotal ? 'PAID' : 'PARTIALLY_PAID';

        await db.execute(sql`
          UPDATE supplier_invoices
          SET payment_status = ${updatedInvoiceStatus}
          WHERE id = ${resolvedInvoiceId} AND tenant_id = ${tenantId};
        `);
      }
    }

    return res.status(201).json({
      success: true,
      document: createdDoc,
      syncedInvoiceStatus: updatedInvoiceStatus,
    });
  } catch (error: any) {
    console.error('SETTLEMENT CREATE ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to commit treasury payment document.' });
  }
}

export async function clearSettlementDocument(req: Request, res: Response) {
  try {
    const { tenantId, branchId, userId } = resolveContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureSettlementTable();

    const { id } = req.params;
    const { sourceType, originPaymentId, snapshot } = req.body;

    // Case A: Clearing a live POS payment (joins sales to verify tenant ownership)
    if (sourceType === 'POS_PAYMENT' || String(id).startsWith('pos-')) {
      const rawPosId = Number(originPaymentId || String(id).replace('pos-', ''));
      if (!rawPosId || isNaN(rawPosId)) {
        return res.status(400).json({ error: 'Invalid POS payment identifier.' });
      }

      const verifyPos = await db.execute(sql`
        SELECT
          p.id,
          p.sale_id AS "saleId",
          p.payment_method AS "paymentMethod",
          p.amount AS "rawAmount",
          COALESCE(
            to_jsonb(p)->>'transaction_reference',
            to_jsonb(p)->>'reference',
            to_jsonb(p)->>'mpesa_receipt_number',
            'SRV-' || p.id::text
          ) AS "referenceCode",
          COALESCE(p.created_at, NOW()) AS "createdAt"
        FROM payments p
        INNER JOIN sales s ON p.sale_id = s.id
        WHERE p.id = ${rawPosId} AND s.tenant_id = ${tenantId}
        LIMIT 1;
      `);

      const posRow = ((verifyPos as any).rows || verifyPos)[0];
      if (!posRow) {
        return res.status(404).json({ error: 'POS payment not found in your pharmacy tenant.' });
      }

      // Prevent duplicate reconciled rows if clicked twice
      const existingCheck = await db.execute(sql`
        SELECT id FROM treasury_settlements
        WHERE tenant_id = ${tenantId} AND origin_payment_id = ${posRow.id}
        LIMIT 1;
      `);
      const existingRows = (existingCheck as any).rows || existingCheck;
      if (existingRows && existingRows.length > 0) {
        await db.execute(sql`
          UPDATE treasury_settlements
          SET clearing_status = 'RECONCILED', reconciled_at = NOW(), reconciled_by = ${userId}
          WHERE id = ${existingRows[0].id} AND tenant_id = ${tenantId};
        `);
        return res.status(200).json({ success: true, message: 'POS collection already reconciled.' });
      }

      const amount = Number(posRow.rawAmount || snapshot?.amount || 0);
      const docNum = `PMT-${String(posRow.id).padStart(6, '0')}`;

      await db.execute(sql`
        INSERT INTO treasury_settlements (
          tenant_id,
          branch_id,
          document_number,
          flow_direction,
          payment_method,
          clearing_channel,
          reference_code,
          amount,
          origin_payment_id,
          counterparty_name,
          counterparty_ref,
          description,
          clearing_status,
          reconciled_at,
          reconciled_by,
          created_by,
          created_at
        )
        VALUES (
          ${tenantId},
          ${branchId},
          ${docNum},
          'INBOUND_AR',
          ${posRow.paymentMethod || 'Cash'},
          ${mapChannelLabel(posRow.paymentMethod)},
          ${posRow.referenceCode},
          ${amount.toFixed(2)},
          ${posRow.id},
          'Pharmacy POS Customer',
          ${posRow.saleId ? `POS Sale #${posRow.saleId}` : `Receipt #${posRow.id}`},
          'Reconciled Pharmacy POS checkout collection',
          'RECONCILED',
          NOW(),
          ${userId},
          ${userId},
          ${posRow.createdAt}
        );
      `);

      return res.status(200).json({ success: true, message: 'POS collection cleared and reconciled.' });
    }

    // Case B: Clearing an existing treasury_settlements document
    const docId = Number(id);
    const updateRes = await db.execute(sql`
      UPDATE treasury_settlements
      SET
        clearing_status = 'RECONCILED',
        reconciled_at = NOW(),
        reconciled_by = ${userId}
      WHERE id = ${docId} AND tenant_id = ${tenantId}
      RETURNING *;
    `);

    const updated = ((updateRes as any).rows || updateRes)[0];
    if (!updated) {
      return res.status(404).json({ error: 'Treasury document not found.' });
    }

    return res.status(200).json({ success: true, document: updated });
  } catch (error: any) {
    console.error('SETTLEMENT CLEAR ERROR:', error);
    return res.status(500).json({ error: 'Failed to clear settlement document.' });
  }
}