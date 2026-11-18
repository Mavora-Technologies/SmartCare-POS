import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';

export async function getSupplierInvoices(req: Request, res: Response) {
  try {
    const tenantId = req.body.tenantId;
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing' });
    }

    const result = await db.execute(sql`
      SELECT 
        si.id,
        si.invoice_number AS "invoiceNumber",
        COALESCE(s.company_name, s.name, 'Test Vendor') AS supplier,
        si.invoice_total AS "invoiceTotal",
        COALESCE(si.payment_status, 'PENDING') AS "paymentStatus",
        si.due_date AS "dueDate",
        si.purchase_order_id AS "purchaseOrderId",
        po.po_number AS "poNumber"
      FROM supplier_invoices si
      LEFT JOIN suppliers s ON si.supplier_id = s.id
      LEFT JOIN purchase_orders po ON si.purchase_order_id = po.id
      WHERE si.tenant_id = ${tenantId}
      ORDER BY si.created_at DESC;
    `);

    const rows = (result as any).rows || result;
    
    // Calculate metrics and add tax metrics (VAT 16%)
    const mapped = rows.map((inv: any, index: number) => {
      const total = Number(inv.invoiceTotal || 0);
      const vat = total * 0.16;
      return {
        ...inv,
        internalRef: `PIN-2026-${String(index + 1).padStart(4, '0')}`,
        vatTax: vat.toFixed(2),
        balanceDue: inv.paymentStatus === 'PAID' ? '0.00' : total.toFixed(2),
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
    const tenantId = req.body.tenantId;
    const { supplierId, purchaseOrderId, grnId, invoiceNumber, invoiceTotal, dueDate } = req.body;

    if (!supplierId || !invoiceNumber || !invoiceTotal) {
      return res.status(400).json({ error: 'Supplier, Vendor Invoice Number, and Total are required' });
    }

    const result = await db.execute(sql`
      INSERT INTO supplier_invoices (
        tenant_id, supplier_id, purchase_order_id, grn_id, invoice_number, invoice_total, payment_status, due_date
      )
      VALUES (
        ${tenantId}, ${supplierId || 1}, ${purchaseOrderId || null}, ${grnId || null}, ${invoiceNumber}, ${invoiceTotal}, 'PENDING', ${dueDate || null}
      )
      RETURNING *;
    `);

    const rawResult = result as any;
    const newInvoice = rawResult.rows ? rawResult.rows[0] : rawResult[0];
    
    return res.status(201).json(newInvoice);
  } catch (error: any) {
    console.error('SUPPLIER INVOICE CREATE ERROR:', error);
    return res.status(500).json({ error: 'Failed to create supplier invoice' });
  }
}