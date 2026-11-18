import { Request, Response } from 'express';
import { db } from '../../../config/db'; 
import { sql } from 'drizzle-orm';

export async function getSupplierInvoices(req: Request, res: Response) {
  try {
    // requireEnterpriseContext middleware reliably injects this
    const tenantId = req.body.tenantId;
    
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing' });
    }

    // STRICT ALIGNMENT: Uses exact CSV column names and joins Purchase Orders per Blueprint Section 13
    const result = await db.execute(sql`
      SELECT 
        si.id,
        si.invoice_number AS "invoiceNumber",
        COALESCE(s.supplier_name, s.name, 'Unknown Supplier') AS supplier,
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

    // Standardize output regardless of the Postgres driver (pg vs neon-serverless)
    const rows = (result as any).rows || result;
    
    return res.status(200).json(rows);
  } catch (error: any) {
    console.error('SUPPLIER INVOICES FETCH ERROR:', error);
    return res.status(500).json({ error: 'Failed to fetch supplier invoices' });
  }
}

export async function createSupplierInvoice(req: Request, res: Response) {
  try {
    const tenantId = req.body.tenantId;
    const { supplierId, purchaseOrderId, invoiceNumber, invoiceTotal, dueDate } = req.body;

    if (!supplierId || !invoiceNumber || !invoiceTotal) {
      return res.status(400).json({ error: 'Supplier, Invoice Number, and Total are required' });
    }

    // Blueprint Section 14: Use decimal-safe financial records and prevent duplicates
    const result = await db.execute(sql`
      INSERT INTO supplier_invoices (
        tenant_id, supplier_id, purchase_order_id, invoice_number, invoice_total, payment_status, due_date
      )
      VALUES (
        ${tenantId}, ${supplierId}, ${purchaseOrderId || null}, ${invoiceNumber}, ${invoiceTotal}, 'PENDING', ${dueDate || null}
      )
      RETURNING *;
    `);

    // FIX: Cast result to 'any' once, so TypeScript stops complaining about indexing [0]
    const rawResult = result as any;
    const newInvoice = rawResult.rows ? rawResult.rows[0] : rawResult[0];
    
    return res.status(201).json(newInvoice);
  } catch (error: any) {
    console.error('SUPPLIER INVOICE CREATE ERROR:', error);
    return res.status(500).json({ error: 'Failed to create supplier invoice' });
  }
}