import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';

function resolveTenantId(req: Request): number | null {
  const user = req.user as any;
  const tid = user?.tenantId || user?.tenant_id || user?.id || req.headers['x-tenant-id'];
  const parsed = Number(tid);
  return !isNaN(parsed) && parsed > 0 ? parsed : null;
}

export async function getSupplierReturns(req: Request, res: Response) {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token' });
    }

    const result = await db.execute(sql`
      SELECT 
        sr.id,
        sr.return_number,
        COALESCE(s.supplier_name, s.name, 'Unknown Supplier') AS supplier_name,
        sr.reason,
        sr.total_refund_amount,
        sr.status,
        sr.notes,
        sr.created_at
      FROM supplier_returns sr
      LEFT JOIN suppliers s ON sr.supplier_id = s.id
      WHERE sr.tenant_id = ${tenantId}
      ORDER BY sr.created_at DESC;
    `);

    return res.json(result.rows || result);
  } catch (error: any) {
    console.error('SUPPLIER RETURNS FETCH ERROR:', error);
    return res.status(500).json({ error: error.message });
  }
}

export async function createSupplierReturn(req: Request, res: Response) {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token' });
    }

    const { supplierId, returnNumber, reason, totalRefundAmount, notes } = req.body;
    if (!supplierId || !returnNumber || !totalRefundAmount) {
      return res.status(400).json({ error: 'Supplier, return number, and refund amount are required.' });
    }

    const result = await db.execute(sql`
      INSERT INTO supplier_returns (tenant_id, supplier_id, return_number, reason, total_refund_amount, notes, status)
      VALUES (${tenantId}, ${supplierId}, ${returnNumber}, ${reason || 'Damaged/Expired'}, ${totalRefundAmount}, ${notes || ''}, 'pending')
      RETURNING *;
    `);

    const newReturn = (result.rows || result)[0];
    return res.status(201).json(newReturn);
  } catch (error: any) {
    console.error('SUPPLIER RETURN CREATE ERROR:', error);
    return res.status(500).json({ error: error.message });
  }
}