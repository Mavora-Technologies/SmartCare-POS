import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';
import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'smartcare-secure-jwt-production-secret-key';

function resolveTenantId(req: Request): number | null {
  // 1. Check headers or body first
  const headerTid = req.headers['x-tenant-id'] || req.body?.tenantId || req.query?.tenantId;
  if (headerTid) {
    const parsed = Number(headerTid);
    if (!isNaN(parsed) && parsed > 0) return parsed;
  }

  // 2. Decode JWT token directly from Authorization header if present
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    try {
      const token = authHeader.split(' ')[1];
      const decoded: any = jwt.verify(token, JWT_SECRET);
      const tid = decoded?.tenantId || decoded?.tenant_id || decoded?.id;
      const parsed = Number(tid);
      if (!isNaN(parsed) && parsed > 0) return parsed;
    } catch (e) {
      // Token verification failed
    }
  }

  return null;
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

    const rows = (result as any).rows || result;
    return res.json(rows);
  } catch (error: any) {
    console.error('SUPPLIER INVOICES FETCH ERROR:', error);
    return res.status(500).json({ error: error.message });
  }
}