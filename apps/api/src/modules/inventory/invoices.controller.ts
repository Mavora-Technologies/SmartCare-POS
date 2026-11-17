import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';

function resolveTenantId(req: Request): number | null {
  const user = req.user as any;
  const tid = user?.tenantId || user?.tenant_id || user?.id || req.body?.tenantId || req.headers['x-tenant-id'];
  const parsed = Number(tid);
  return !isNaN(parsed) && parsed > 0 ? parsed : null;
}

export async function getSupplierInvoices(req: Request, res: Response) {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token' });
    }

    const result = await db.execute(sql`
      SELECT 
        si.id,
        si.invoice_number AS "invoiceNumber",
        COALESCE(s.supplier_name, s.name, 'Unknown Supplier') AS supplier,
        si.invoice_total AS "invoiceTotal",
        COALESCE(si.payment_status, 'PENDING') AS "paymentStatus",
        si.due_date AS "dueDate"
      FROM supplier_invoices si
      LEFT JOIN suppliers s ON si.supplier_id = s.id
      WHERE si.tenant_id = ${tenantId}
      ORDER BY si.created_at DESC;
    `);

    return res.json(result.rows || result);
  } catch (error: any) {
    console.error('SUPPLIER INVOICES FETCH ERROR:', error);
    return res.status(500).json({ error: error.message });
  }
}