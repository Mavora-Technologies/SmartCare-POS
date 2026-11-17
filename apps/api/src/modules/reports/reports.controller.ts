import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';

// Helper to safely extract tenantId from any structure the auth middleware provides
function resolveTenantId(req: Request): number | null {
  const user = req.user as any;
  const tid = user?.tenantId || user?.tenant_id || user?.id || req.headers['x-tenant-id'];
  const parsed = Number(tid);
  return !isNaN(parsed) && parsed > 0 ? parsed : null;
}

export async function getSalesSummary(req: Request, res: Response) {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token' });
    }

    const { startDate, endDate } = req.query;
    const start = startDate ? new Date(startDate as string).toISOString() : '2000-01-01T00:00:00.000Z';
    const end = endDate ? new Date(endDate as string).toISOString() : '2099-12-31T23:59:59.999Z';

    const result = await db.execute(sql`
      SELECT 
          s.receipt_number,
          s.created_at AS sale_date,
          u.first_name || ' ' || u.last_name AS cashier_name,
          s.subtotal,
          s.discount,
          s.tax,
          s.total AS final_total,
          p.payment_method,
          p.status AS payment_status
      FROM sales s
      LEFT JOIN users u ON s.cashier_id = u.id
      LEFT JOIN payments p ON p.sale_id = s.id
      WHERE s.tenant_id = ${tenantId}
        AND s.created_at >= ${start}::timestamp 
        AND s.created_at <= ${end}::timestamp
      ORDER BY s.created_at DESC;
    `);

    return res.json(result.rows || result);
  } catch (error: any) {
    console.error('SALES REPORT ERROR:', error);
    return res.status(500).json({ error: error.message });
  }
}

export async function getFinancialProfit(req: Request, res: Response) {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token' });
    }

    const { startDate, endDate } = req.query;
    const start = startDate ? new Date(startDate as string).toISOString() : '2000-01-01T00:00:00.000Z';
    const end = endDate ? new Date(endDate as string).toISOString() : '2099-12-31T23:59:59.999Z';

    const result = await db.execute(sql`
      SELECT 
          DATE(s.created_at) AS report_date,
          SUM(si.quantity) AS total_items_sold,
          SUM(si.subtotal) AS total_revenue,
          SUM(si.quantity * COALESCE(mp.unit_purchase_cost, 0)) AS total_cogs,
          SUM(si.subtotal - (si.quantity * COALESCE(mp.unit_purchase_cost, 0))) AS gross_profit
      FROM sale_items si
      JOIN sales s ON si.sale_id = s.id
      LEFT JOIN medicine_prices mp ON mp.medicine_id = si.medicine_id AND mp.branch_id = s.branch_id
      WHERE s.tenant_id = ${tenantId}
        AND s.created_at >= ${start}::timestamp 
        AND s.created_at <= ${end}::timestamp
      GROUP BY DATE(s.created_at)
      ORDER BY report_date DESC;
    `);

    return res.json(result.rows || result);
  } catch (error: any) {
    console.error('FINANCIAL REPORT ERROR:', error);
    return res.status(500).json({ error: error.message });
  }
}

export async function getInsuranceClaims(req: Request, res: Response) {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token' });
    }

    const { startDate, endDate } = req.query;
    const start = startDate ? new Date(startDate as string).toISOString() : '2000-01-01T00:00:00.000Z';
    const end = endDate ? new Date(endDate as string).toISOString() : '2099-12-31T23:59:59.999Z';

    const result = await db.execute(sql`
      SELECT 
          ic.id AS claim_id,
          ic.policy_number,
          ip.provider_name,
          p.name AS patient_name,
          ic.claim_amount,
          ic.status AS claim_status,
          ic.submitted_at
      FROM insurance_claims ic
      JOIN insurance_providers ip ON ic.provider_id = ip.id
      JOIN patients p ON ic.patient_id = p.id
      WHERE ic.tenant_id = ${tenantId}
        AND ic.created_at >= ${start}::timestamp 
        AND ic.created_at <= ${end}::timestamp
      ORDER BY ic.created_at DESC;
    `);

    return res.json(result.rows || result);
  } catch (error: any) {
    console.error('CLAIMS REPORT ERROR:', error);
    return res.status(500).json({ error: error.message });
  }
}

export async function getInventoryExpiry(req: Request, res: Response) {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token' });
    }

    const result = await db.execute(sql`
      SELECT 
          m.medicine_name,
          m.sku,
          mb.batch_number,
          mb.current_quantity AS batch_stock,
          mb.expiry_date,
          CASE 
              WHEN mb.expiry_date < CURRENT_DATE THEN 'EXPIRED'
              WHEN mb.expiry_date <= CURRENT_DATE + INTERVAL '90 days' THEN 'EXPIRING_SOON'
              ELSE 'HEALTHY'
          END AS expiry_status
      FROM medicine_batches mb
      JOIN medicines m ON mb.medicine_id = m.id
      WHERE mb.tenant_id = ${tenantId}
        AND mb.current_quantity > 0
      ORDER BY mb.expiry_date ASC;
    `);

    return res.json(result.rows || result);
  } catch (error: any) {
    console.error('EXPIRY REPORT ERROR:', error);
    return res.status(500).json({ error: error.message });
  }
}