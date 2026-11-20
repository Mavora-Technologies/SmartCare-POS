import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';
import { recordAuditLog } from '../../utils/audit.logger';

let apColumnsEnsured = false;

async function ensureSupplierInvoiceColumns() {
  if (apColumnsEnsured) return;
  try {
    await db.execute(sql`
      ALTER TABLE supplier_invoices ADD COLUMN IF NOT EXISTS grn_id INTEGER;
      ALTER TABLE supplier_invoices ADD COLUMN IF NOT EXISTS notes TEXT;
    `);
  } catch {
    // Non-blocking if managed externally
  }
  apColumnsEnsured = true;
}

function resolveTenantContext(req: Request) {
  const user = (req as any).user || {};
  const rawTenant = Number(
    user?.tenantId ?? user?.tenant_id ?? req.headers['x-tenant-id'] ?? req.body?.tenantId ?? 0
  );
  const rawBranch = Number(
    user?.branchId ?? user?.branch_id ?? req.headers['x-branch-id'] ?? req.body?.branchId ?? 0
  );
  const rawUser = Number(
    user?.userId ?? user?.id ?? req.body?.userId ?? 0
  );

  return {
    tenantId: !isNaN(rawTenant) && rawTenant > 0 ? rawTenant : 0,
    branchId: !isNaN(rawBranch) && rawBranch > 0 ? rawBranch : 0,
    userId: !isNaN(rawUser) && rawUser > 0 ? rawUser : 0,
  };
}

export async function getSupplierInvoices(req: Request, res: Response) {
  try {
    const { tenantId } = resolveTenantContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing' });
    }

    await ensureSupplierInvoiceColumns();

    const result = await db.execute(sql`
      SELECT
        si.id,
        si.invoice_number AS "invoiceNumber",
        COALESCE(
          NULLIF(TRIM(to_jsonb(s)->>'company_name'), ''),
          NULLIF(TRIM(to_jsonb(s)->>'name'), ''),
          'Registered Purveyor'
        ) AS supplier,
        COALESCE(to_jsonb(s)->>'phone', '') AS "supplierPhone",
        COALESCE(to_jsonb(s)->>'email', '') AS "supplierEmail",
        COALESCE(to_jsonb(s)->>'tax_pin', '') AS "supplierTaxPin",
        COALESCE(si.invoice_total, 0) AS "invoiceTotal",
        COALESCE(si.payment_status, 'PENDING') AS "paymentStatus",
        si.due_date AS "dueDate",
        si.purchase_order_id AS "purchaseOrderId",
        COALESCE(to_jsonb(si)->>'grn_id', '') AS "grnId",
        COALESCE(to_jsonb(si)->>'notes', '') AS "notes",
        po.po_number AS "poNumber",
        g.grn_number AS "grnNumber"
      FROM supplier_invoices si
      LEFT JOIN suppliers s ON si.supplier_id = s.id AND s.tenant_id = ${tenantId}
      LEFT JOIN purchase_orders po ON si.purchase_order_id = po.id AND po.tenant_id = ${tenantId}
      LEFT JOIN goods_received_notes g ON NULLIF(to_jsonb(si)->>'grn_id', '')::int = g.id AND g.tenant_id = ${tenantId}
      WHERE si.tenant_id = ${tenantId}
      ORDER BY si.created_at DESC NULLS LAST, si.id DESC;
    `);

    const rows = (((result as any).rows || result || []) as any[]);

    const mapped = rows.map((inv: any, index: number) => {
      const total = Number(inv.invoiceTotal || 0);
      const vat = total * 0.16;
      const statusStr = String(inv.paymentStatus || 'PENDING').toUpperCase();
      return {
        ...inv,
        id: Number(inv.id),
        invoiceTotal: total,
        internalRef: `PIN-2026-${String(inv.id || index + 1).padStart(4, '0')}`,
        vatTax: vat.toFixed(2),
        balanceDue: statusStr === 'PAID' ? '0.00' : total.toFixed(2),
        paymentStatus: statusStr,
      };
    });

    return res.status(200).json(mapped);
  } catch (error: any) {
    console.error('SUPPLIER INVOICES FETCH ERROR:', error);
    return res.status(500).json({ error: 'Failed to fetch supplier invoices' });
  }
}

export async function createSupplierInvoice(req: Request, res: Response) {
  try {
    const { tenantId, branchId: rawBranchId, userId } = resolveTenantContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing' });
    }

    await ensureSupplierInvoiceColumns();

    const { supplierId, purchaseOrderId, grnId, invoiceNumber, invoiceTotal, dueDate, notes } =
      req.body || {};

    const cleanInvoiceNumber = String(invoiceNumber || '').trim();
    const numericTotal = Number(invoiceTotal);
    const numericSupplierId = Number(supplierId);

    if (
      !numericSupplierId ||
      isNaN(numericSupplierId) ||
      !cleanInvoiceNumber ||
      isNaN(numericTotal) ||
      numericTotal <= 0
    ) {
      return res.status(400).json({
        error: 'Valid registered supplier, Vendor Invoice Number, and positive Total are required.',
      });
    }

    let createdInvoice: any = null;

    await db.transaction(async (tx) => {
      const supCheck = await tx.execute(sql`
        SELECT id, company_name FROM suppliers
        WHERE id = ${numericSupplierId} AND tenant_id = ${tenantId}
        LIMIT 1;
      `);
      const supRow = (((supCheck as any).rows || supCheck || []) as any[])[0];
      if (!supRow) {
        throw new Error('Selected supplier does not belong to this pharmacy tenant.');
      }

      let resolvedPoId =
        purchaseOrderId && !isNaN(Number(purchaseOrderId)) ? Number(purchaseOrderId) : null;
      const resolvedGrnId = grnId && !isNaN(Number(grnId)) ? Number(grnId) : null;

      if (resolvedGrnId) {
        try {
          const grnRowRes = await tx.execute(sql`
            SELECT purchase_order_id FROM goods_received_notes
            WHERE id = ${resolvedGrnId} AND tenant_id = ${tenantId}
            LIMIT 1;
          `);
          const grnRow = (((grnRowRes as any).rows || grnRowRes || []) as any[])[0];
          if (!resolvedPoId && grnRow?.purchase_order_id) {
            resolvedPoId = Number(grnRow.purchase_order_id);
          }
        } catch {
          // Non-blocking if goods_received_notes is absent
        }
      }

      const insRes = await tx.execute(sql`
        INSERT INTO supplier_invoices (
          tenant_id, supplier_id, purchase_order_id, grn_id, invoice_number, invoice_total, payment_status, due_date, notes
        )
        VALUES (
          ${tenantId},
          ${numericSupplierId},
          ${resolvedPoId},
          ${resolvedGrnId},
          ${cleanInvoiceNumber},
          ${numericTotal.toFixed(2)},
          'PENDING',
          ${dueDate && /^\d{4}-\d{2}-\d{2}$/.test(String(dueDate)) ? String(dueDate) : null}::date,
          ${notes ? String(notes).trim() : null}
        )
        RETURNING *;
      `);

      createdInvoice = (((insRes as any).rows || insRes || []) as any[])[0];

      if (userId > 0) {
        let validBranchId = rawBranchId;
        if (!validBranchId) {
          const brRes = await tx.execute(sql`
            SELECT id FROM branches WHERE tenant_id = ${tenantId} ORDER BY id ASC LIMIT 1;
          `);
          validBranchId = Number((((brRes as any).rows || brRes || []) as any[])[0]?.id || 0);
        }
        if (validBranchId > 0) {
          await recordAuditLog({
            tenantId,
            branchId: validBranchId,
            userId,
            action: 'CREATE',
            recordType: 'SUPPLIER_INVOICE',
            recordId: Number(createdInvoice?.id || 0),
            details: {
              invoiceNumber: cleanInvoiceNumber,
              supplierId: numericSupplierId,
              supplierName: supRow.company_name,
              invoiceTotal: numericTotal,
              grnId: resolvedGrnId,
              purchaseOrderId: resolvedPoId,
            },
          });
        }
      }
    });

    return res.status(201).json(createdInvoice);
  } catch (error: any) {
    console.error('SUPPLIER INVOICE CREATE ERROR:', error);
    return res.status(422).json({ error: error.message || 'Failed to create supplier invoice' });
  }
}