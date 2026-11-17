import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';

function resolveTenantId(req: Request): number | null {
  const user = req.user as any;
  const tid = user?.tenantId || user?.tenant_id || user?.id || req.headers['x-tenant-id'];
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
        si.invoice_number,
        COALESCE(s.supplier_name, s.name, 'Unknown Supplier') AS supplier_name,
        si.total_amount,
        si.status,
        si.due_date,
        si.created_at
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

export async function createSupplierInvoice(req: Request, res: Response) {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token' });
    }

    const { supplierId, invoiceNumber, totalAmount, dueDate, notes } = req.body;
    if (!supplierId || !invoiceNumber || !totalAmount) {
      return res.status(400).json({ error: 'Supplier, invoice number, and total amount are required.' });
    }

    const result = await db.execute(sql`
      INSERT INTO supplier_invoices (tenant_id, supplier_id, invoice_number, total_amount, due_date, notes, status)
      VALUES (${tenantId}, ${supplierId}, ${invoiceNumber}, ${totalAmount}, ${dueDate || null}, ${notes || ''}, 'pending')
      RETURNING *;
    `);

    const newInvoice = (result.rows || result)[0];
    return res.status(201).json(newInvoice);
  } catch (error: any) {
    console.error('SUPPLIER INVOICE CREATE ERROR:', error);
    return res.status(500).json({ error: error.message });
  }
}