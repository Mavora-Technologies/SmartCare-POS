import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';

let refundsTablesInitialized = false;

async function ensureRefundsTables() {
  if (refundsTablesInitialized) return;

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS treasury_refunds (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      branch_id INTEGER,
      refund_number VARCHAR(64) NOT NULL,
      refund_flow VARCHAR(30) NOT NULL,
      disbursement_method VARCHAR(100) NOT NULL,
      clearing_channel VARCHAR(150) NOT NULL,
      reason_code VARCHAR(80) NOT NULL,
      amount NUMERIC(14, 2) NOT NULL,
      sale_id INTEGER,
      supplier_id INTEGER,
      supplier_invoice_id INTEGER,
      origin_supplier_return_id INTEGER,
      counterparty_name VARCHAR(255),
      counterparty_ref VARCHAR(150),
      reference_code VARCHAR(150),
      stock_disposition VARCHAR(50) NOT NULL DEFAULT 'QUARANTINE_INSPECTION',
      disposition_verified_by INTEGER,
      disposition_verified_at TIMESTAMP,
      audit_notes TEXT,
      synced_settlement_id INTEGER,
      created_by INTEGER,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_treasury_refunds_tenant
    ON treasury_refunds (tenant_id, created_at DESC);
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

  refundsTablesInitialized = true;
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

export async function getRefundsLedger(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureRefundsTables();

    // 1. Fetch persisted tenant refund & credit memo documents
    const refundRes = await db.execute(sql`
      SELECT
        tr.id,
        tr.refund_number AS "refundNumber",
        tr.refund_flow AS "refundFlow",
        tr.disbursement_method AS "disbursementMethod",
        tr.clearing_channel AS "clearingChannel",
        tr.reason_code AS "reasonCode",
        tr.amount,
        tr.sale_id AS "saleId",
        tr.supplier_id AS "supplierId",
        tr.supplier_invoice_id AS "supplierInvoiceId",
        tr.origin_supplier_return_id AS "originSupplierReturnId",
        COALESCE(
          NULLIF(TRIM(tr.counterparty_name), ''),
          NULLIF(TRIM(to_jsonb(s)->>'company_name'), ''),
          NULLIF(TRIM(to_jsonb(s)->>'supplier_name'), ''),
          NULLIF(TRIM(to_jsonb(s)->>'name'), '')
        ) AS "counterpartyName",
        COALESCE(
          NULLIF(TRIM(tr.counterparty_ref), ''),
          NULLIF(TRIM(si.invoice_number), '')
        ) AS "counterpartyRef",
        tr.reference_code AS "referenceCode",
        tr.stock_disposition AS "stockDisposition",
        tr.disposition_verified_at AS "dispositionVerifiedAt",
        tr.audit_notes AS "auditNotes",
        tr.synced_settlement_id AS "syncedSettlementId",
        tr.created_at AS "createdAt"
      FROM treasury_refunds tr
      LEFT JOIN suppliers s ON tr.supplier_id = s.id AND s.tenant_id = ${tenantId}
      LEFT JOIN supplier_invoices si ON tr.supplier_invoice_id = si.id AND si.tenant_id = ${tenantId}
      WHERE tr.tenant_id = ${tenantId}
      ORDER BY tr.created_at DESC
      LIMIT 250;
    `);

    const directRefunds: any[] = (((refundRes as any).rows || refundRes || []) as any[]).map((r) => ({
      ...r,
      source: 'TREASURY_REFUND',
      amount: Number(r.amount || 0),
    }));

    const syncedReturnIds = new Set(
      directRefunds
        .filter((r) => r.originSupplierReturnId !== null && r.originSupplierReturnId !== undefined)
        .map((r) => Number(r.originSupplierReturnId))
    );

    // 2. Sync live credited supplier returns from Procurement -> Supplier Returns (tenant-scoped)
    let syncedSupplierReturns: any[] = [];
    try {
      const retRes = await db.execute(sql`
        SELECT
          sr.id,
          COALESCE(
            NULLIF(TRIM(to_jsonb(sr)->>'return_number'), ''),
            'RET-' || sr.id::text
          ) AS "returnNumber",
          sr.supplier_id AS "supplierId",
          COALESCE(
            NULLIF(TRIM(to_jsonb(s)->>'company_name'), ''),
            NULLIF(TRIM(to_jsonb(s)->>'supplier_name'), ''),
            NULLIF(TRIM(to_jsonb(s)->>'name'), '')
          ) AS "supplierName",
          COALESCE(NULLIF(TRIM(to_jsonb(sr)->>'reason'), ''), 'SUPPLIER_RETURN_CREDIT') AS "reason",
          COALESCE((to_jsonb(sr)->>'total_refund_amount')::numeric, 0) AS "refundAmount",
          COALESCE(NULLIF(TRIM(to_jsonb(sr)->>'status'), ''), 'PENDING') AS "status",
          to_jsonb(sr)->>'notes' AS "notes",
          COALESCE(sr.created_at, NOW()) AS "createdAt"
        FROM supplier_returns sr
        LEFT JOIN suppliers s ON sr.supplier_id = s.id AND s.tenant_id = ${tenantId}
        WHERE sr.tenant_id = ${tenantId}
          AND UPPER(COALESCE(to_jsonb(sr)->>'status', '')) IN ('CREDITED', 'APPROVED', 'COMPLETED')
        ORDER BY sr.created_at DESC
        LIMIT 100;
      `);

      const rawReturns: any[] = ((retRes as any).rows || retRes || []) as any[];
      syncedSupplierReturns = rawReturns
        .filter((r) => !syncedReturnIds.has(Number(r.id)) && Number(r.refundAmount || 0) > 0)
        .map((r) => ({
          id: `sret-${r.id}`,
          source: 'SUPPLIER_RETURN',
          refundNumber: r.returnNumber,
          refundFlow: 'AP_VENDOR_CREDIT',
          disbursementMethod: 'Supplier Debit / Credit Note',
          clearingChannel: 'AP Supplier Credit Offset',
          reasonCode: String(r.reason).toUpperCase().replace(/[^A-Z0-9]+/g, '_'),
          amount: Number(r.refundAmount || 0),
          saleId: null,
          supplierId: r.supplierId ? Number(r.supplierId) : null,
          supplierInvoiceId: null,
          originSupplierReturnId: Number(r.id),
          counterpartyName: r.supplierName || null,
          counterpartyRef: r.returnNumber,
          referenceCode: r.returnNumber,
          stockDisposition: 'RETURNED_TO_SUPPLIER',
          dispositionVerifiedAt: r.createdAt,
          auditNotes: r.notes || 'Synced automatically from Procurement Supplier Returns',
          syncedSettlementId: null,
          createdAt: r.createdAt,
        }));
    } catch (retErr: any) {
      console.warn('Supplier returns sync warning:', retErr.message);
    }

    // 3. Load recent tenant POS sales (with already-refunded totals) for verified AR refund linkage
    let refundableSales: any[] = [];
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
          COALESCE((
            SELECT SUM(tr2.amount)
            FROM treasury_refunds tr2
            WHERE tr2.tenant_id = ${tenantId}
              AND tr2.sale_id = s.id
              AND tr2.refund_flow = 'AR_CUSTOMER_REFUND'
          ), 0) AS "alreadyRefunded",
          s.created_at AS "createdAt"
        FROM sales s
        WHERE s.tenant_id = ${tenantId}
        ORDER BY s.created_at DESC
        LIMIT 50;
      `);

      refundableSales = (((salesRes as any).rows || salesRes || []) as any[]).map((s) => {
        const total = Number(s.totalAmount || 0);
        const refunded = Number(s.alreadyRefunded || 0);
        return {
          id: Number(s.id),
          saleRef: s.saleRef,
          totalAmount: total,
          alreadyRefunded: refunded,
          remainingRefundable: Math.max(0, Number((total - refunded).toFixed(2))),
          customerName: s.customerName || null,
          createdAt: s.createdAt,
        };
      });
    } catch (salesErr: any) {
      console.warn('Refundable POS sales lookup warning:', salesErr.message);
    }

    // 4. Discover real tenant clearing channels from treasury_settlements
    const discoveredChannels = new Set();
    try {
      const chRes = await db.execute(sql`
        SELECT DISTINCT clearing_channel AS "channel"
        FROM treasury_settlements
        WHERE tenant_id = ${tenantId} AND clearing_channel IS NOT NULL
        LIMIT 50;
      `);
      for (const row of (((chRes as any).rows || chRes || []) as any[])) {
        if (row.channel) discoveredChannels.add(String(row.channel));
      }
    } catch {
      // Optional enrichment
    }

    // 5. Merge and sort chronologically
    const allRefunds = [...directRefunds, ...syncedSupplierReturns].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    // 6. Compute KPI summaries strictly from persisted tenant records
    const customerRefundsTotal = allRefunds
      .filter((r) => r.refundFlow === 'AR_CUSTOMER_REFUND')
      .reduce((sum, r) => sum + Number(r.amount || 0), 0);

    const vendorCreditsTotal = allRefunds
      .filter((r) => r.refundFlow === 'AP_VENDOR_CREDIT')
      .reduce((sum, r) => sum + Number(r.amount || 0), 0);

    return res.status(200).json({
      summary: {
        customerRefundsTotal,
        vendorCreditsTotal,
        netRefundOutflow: customerRefundsTotal - vendorCreditsTotal,
        totalRecords: allRefunds.length,
      },
      clearingChannels: Array.from(discoveredChannels),
      refundableSales,
      refunds: allRefunds,
    });
  } catch (error: any) {
    console.error('REFUNDS LEDGER FETCH ERROR:', error);
    return res.status(500).json({ error: 'Failed to load refunds and credit memos ledger.' });
  }
}

export async function createRefundDocument(req: Request, res: Response) {
  try {
    const { tenantId, branchId, userId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureRefundsTables();

    const {
      refundFlow,
      disbursementMethod,
      clearingChannel,
      reasonCode,
      amount,
      saleId,
      supplierId,
      supplierInvoiceId,
      referenceCode,
      stockDisposition,
      auditNotes,
    } = req.body;

    const numericAmount = Number(amount);
    if (
      !['AR_CUSTOMER_REFUND', 'AP_VENDOR_CREDIT'].includes(refundFlow) ||
      !disbursementMethod?.trim() ||
      !clearingChannel?.trim() ||
      !reasonCode?.trim() ||
      isNaN(numericAmount) ||
      numericAmount <= 0
    ) {
      return res.status(400).json({
        error: 'Refund flow, method, clearing account, reason code, and a positive amount are required.',
      });
    }

    if (!auditNotes || String(auditNotes).trim().length < 5) {
      return res.status(400).json({
        error: 'Audit justification notes (minimum 5 characters) are mandatory for all pharmacy refunds and credit memos.',
      });
    }

    const isCustomerRefund = refundFlow === 'AR_CUSTOMER_REFUND';
    const docPrefix = isCustomerRefund ? 'REF' : 'CM';
    const refundNumber = `${docPrefix}-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    let resolvedSaleId: number | null = null;
    let resolvedSupplierId: number | null = null;
    let resolvedInvoiceId: number | null = null;
    let resolvedCounterpartyName: string | null = null;
    let resolvedCounterpartyRef: string | null = null;

    if (isCustomerRefund) {
      // SMARTCARE BLUEPRINT SEC 14: Every customer refund MUST reference a valid tenant sale
      const parsedSaleId = Number(saleId);
      if (!parsedSaleId || isNaN(parsedSaleId)) {
        return res.status(400).json({
          error: 'Original POS Sale reference is required for every customer refund.',
        });
      }

      const saleRes = await db.execute(sql`
        SELECT
          s.id,
          COALESCE(
            NULLIF(TRIM(to_jsonb(s)->>'receipt_number'), ''),
            'POS Sale #' || s.id::text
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
          COALESCE((
            SELECT SUM(tr2.amount)
            FROM treasury_refunds tr2
            WHERE tr2.tenant_id = ${tenantId}
              AND tr2.sale_id = s.id
              AND tr2.refund_flow = 'AR_CUSTOMER_REFUND'
          ), 0) AS "alreadyRefunded"
        FROM sales s
        WHERE s.id = ${parsedSaleId} AND s.tenant_id = ${tenantId}
        LIMIT 1;
      `);

      const saleRow = (((saleRes as any).rows || saleRes || []) as any[])[0];
      if (!saleRow) {
        return res.status(404).json({ error: 'Referenced POS sale not found for this pharmacy tenant.' });
      }

      const saleTotal = Number(saleRow.totalAmount || 0);
      const alreadyRefunded = Number(saleRow.alreadyRefunded || 0);
      if (saleTotal > 0 && alreadyRefunded + numericAmount > saleTotal + 0.01) {
        const remaining = Math.max(0, saleTotal - alreadyRefunded);
        return res.status(400).json({
          error: `Refund amount (KES ${numericAmount.toFixed(2)}) exceeds remaining refundable sale balance (KES ${remaining.toFixed(2)}).`,
        });
      }

      resolvedSaleId = Number(saleRow.id);
      resolvedCounterpartyName = saleRow.customerName || null;
      resolvedCounterpartyRef = saleRow.saleRef;
    } else {
      // AP Vendor Credit Memo: validate tenant-scoped Supplier and optional Supplier Invoice
      resolvedSupplierId = supplierId ? Number(supplierId) : null;
      resolvedInvoiceId = supplierInvoiceId ? Number(supplierInvoiceId) : null;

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
        resolvedCounterpartyName = invRow.supplierName || null;
        resolvedCounterpartyRef = invRow.invoiceNumber;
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
        resolvedCounterpartyName = supRow.supplierName || null;
        resolvedCounterpartyRef = 'Vendor Credit Memo';
      } else {
        return res.status(400).json({ error: 'Select a pharmaceutical supplier or open supplier invoice for a Vendor Credit Memo.' });
      }
    }

    // Pharmacy-safe stock disposition: default to QUARANTINE_INSPECTION for AR returns (never blind restock)
    const allowedDispositions = [
      'QUARANTINE_INSPECTION',
      'DISPOSAL_WRITE_OFF',
      'ELIGIBLE_UNOPENED_RESTOCK',
      'NO_PHYSICAL_RETURN',
      'RETURNED_TO_SUPPLIER',
    ];
    const cleanDisposition = allowedDispositions.includes(stockDisposition)
      ? stockDisposition
      : isCustomerRefund
        ? 'QUARANTINE_INSPECTION'
        : 'RETURNED_TO_SUPPLIER';

    // 1. BIDIRECTIONAL SYNC -> treasury_settlements (skip cash posting only for pure non-cash AP Invoice Offset)
    let syncedSettlementId: number | null = null;
    const isNonCashInvoiceOffset =
      !isCustomerRefund &&
      clearingChannel.toLowerCase().includes('invoice credit offset');

    if (!isNonCashInvoiceOffset) {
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
          created_by
        )
        VALUES (
          ${tenantId},
          ${branchId},
          ${refundNumber},
          ${isCustomerRefund ? 'OUTBOUND_AP' : 'INBOUND_AR'},
          ${disbursementMethod.trim()},
          ${clearingChannel.trim()},
          ${referenceCode?.trim() || null},
          ${numericAmount.toFixed(2)},
          ${resolvedSupplierId},
          ${resolvedInvoiceId},
          ${resolvedCounterpartyName},
          ${resolvedCounterpartyRef},
          ${`${isCustomerRefund ? 'Customer Refund' : 'Vendor Credit Memo'} (${reasonCode.trim()}):${String(auditNotes).trim()}`},
          'POSTED_UNRECONCILED',
          ${userId}
        )
        RETURNING id;
      `);
      syncedSettlementId = (((settleRes as any).rows || settleRes || []) as any[])[0]?.id || null;
    }

    // 2. Persist Refund / Credit Memo Document
    const insertRes = await db.execute(sql`
      INSERT INTO treasury_refunds (
        tenant_id,
        branch_id,
        refund_number,
        refund_flow,
        disbursement_method,
        clearing_channel,
        reason_code,
        amount,
        sale_id,
        supplier_id,
        supplier_invoice_id,
        counterparty_name,
        counterparty_ref,
        reference_code,
        stock_disposition,
        disposition_verified_by,
        disposition_verified_at,
        audit_notes,
        synced_settlement_id,
        created_by
      )
      VALUES (
        ${tenantId},
        ${branchId},
        ${refundNumber},
        ${refundFlow},
        ${disbursementMethod.trim()},
        ${clearingChannel.trim()},
        ${reasonCode.trim()},
        ${numericAmount.toFixed(2)},
        ${resolvedSaleId},
        ${resolvedSupplierId},
        ${resolvedInvoiceId},
        ${resolvedCounterpartyName},
        ${resolvedCounterpartyRef},
        ${referenceCode?.trim() || null},
        ${cleanDisposition},
        ${cleanDisposition === 'QUARANTINE_INSPECTION' ? null : userId},
        ${cleanDisposition === 'QUARANTINE_INSPECTION' ? null : sql`NOW()`},
        ${String(auditNotes).trim()},
        ${syncedSettlementId},
        ${userId}
      )
      RETURNING *;
    `);

    const createdRefund = (((insertRes as any).rows || insertRes || []) as any[])[0];

    // 3. BIDIRECTIONAL SYNC -> Recalculate Supplier Invoice status when AP Credit Memo is linked
    let updatedInvoiceStatus: string | null = null;
    if (!isCustomerRefund && resolvedInvoiceId) {
      const aggRes = await db.execute(sql`
        SELECT
          si.invoice_total AS "invoiceTotal",
          COALESCE((
            SELECT SUM(ts.amount)
            FROM treasury_settlements ts
            WHERE ts.supplier_invoice_id = si.id
              AND ts.tenant_id = ${tenantId}
              AND ts.flow_direction = 'OUTBOUND_AP'
          ), 0) AS "totalDisbursed",
          COALESCE((
            SELECT SUM(tr.amount)
            FROM treasury_refunds tr
            WHERE tr.supplier_invoice_id = si.id
              AND tr.tenant_id = ${tenantId}
              AND tr.refund_flow = 'AP_VENDOR_CREDIT'
          ), 0) AS "totalCredited"
        FROM supplier_invoices si
        WHERE si.id = ${resolvedInvoiceId} AND si.tenant_id = ${tenantId}
        LIMIT 1;
      `);

      const agg = (((aggRes as any).rows || aggRes || []) as any[])[0];
      if (agg) {
        const invoiceTotal = Number(agg.invoiceTotal || 0);
        const totalCovered = Number(agg.totalDisbursed || 0) + Number(agg.totalCredited || 0);
        updatedInvoiceStatus = totalCovered >= invoiceTotal ? 'PAID' : 'PARTIALLY_PAID';

        await db.execute(sql`
          UPDATE supplier_invoices
          SET payment_status = ${updatedInvoiceStatus}
          WHERE id = ${resolvedInvoiceId} AND tenant_id = ${tenantId};
        `);
      }
    }

    return res.status(201).json({
      success: true,
      refund: createdRefund,
      syncedSettlementId,
      syncedInvoiceStatus: updatedInvoiceStatus,
    });
  } catch (error: any) {
    console.error('REFUND DOCUMENT CREATE ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to commit refund / credit memo.' });
  }
}

export async function updateRefundStockDisposition(req: Request, res: Response) {
  try {
    const { tenantId, userId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureRefundsTables();

    const refundId = Number(req.params.id);
    if (isNaN(refundId) || refundId <= 0) {
      return res.status(400).json({ error: 'Invalid refund document ID.' });
    }

    const { stockDisposition, verificationNotes } = req.body;
    const allowed = ['QUARANTINE_INSPECTION', 'DISPOSAL_WRITE_OFF', 'ELIGIBLE_UNOPENED_RESTOCK'];
    if (!allowed.includes(stockDisposition)) {
      return res.status(400).json({ error: 'Invalid pharmaceutical stock disposition status.' });
    }

    const updateRes = await db.execute(sql`
      UPDATE treasury_refunds
      SET
        stock_disposition = ${stockDisposition},
        disposition_verified_by = ${userId},
        disposition_verified_at = NOW(),
        audit_notes = CASE
          WHEN ${verificationNotes ? String(verificationNotes).trim() : ''} != ''
          THEN COALESCE(audit_notes, '') || E'\n[Disposition Update]: ' || ${verificationNotes ? String(verificationNotes).trim() : ''}
          ELSE audit_notes
        END,
        updated_at = NOW()
      WHERE id = ${refundId} AND tenant_id = ${tenantId}
      RETURNING *;
    `);

    const updated = (((updateRes as any).rows || updateRes || []) as any[])[0];
    if (!updated) {
      return res.status(404).json({ error: 'Refund record not found for this pharmacy tenant.' });
    }

    return res.status(200).json({
      success: true,
      refund: updated,
    });
  } catch (error: any) {
    console.error('REFUND DISPOSITION UPDATE ERROR:', error);
    return res.status(500).json({ error: 'Failed to update stock disposition.' });
  }
}