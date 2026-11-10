import { Router, Request, Response } from 'express';
import { db } from '../../config/db'; 
import * as schema from '../../db/schema';
import { sql } from 'drizzle-orm';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const period = (req.query.period as string) || 'week';
    let interval = '7 days';
    if (period === 'day') interval = '1 day';
    if (period === 'month') interval = '30 days';

    // Real DB Queries for Analytics
    const salesRes = await db.execute(sql`SELECT COALESCE(SUM(total), 0) as total, COUNT(*) as count FROM sales WHERE tenant_id = ${tenantId} AND created_at >= NOW() - ${interval}::interval`);
    const stockRes = await db.execute(sql`SELECT COALESCE(SUM(current_quantity), 0) as qty FROM medicine_batches WHERE tenant_id = ${tenantId}`);
    
    // Dynamic Breakdown
    const breakdownRes = await db.execute(sql`SELECT payment_method, COALESCE(SUM(amount), 0) as total FROM payments p JOIN sales s ON p.sale_id = s.id WHERE s.tenant_id = ${tenantId} AND s.created_at >= NOW() - ${interval}::interval GROUP BY payment_method`);
    const breakdown = { cash: '0', mpesa: '0', card: '0' };
    (breakdownRes.rows || breakdownRes).forEach((r: any) => {
      if (r.payment_method === 'cash') breakdown.cash = r.total.toString();
      if (r.payment_method === 'mpesa') breakdown.mpesa = r.total.toString();
      if (r.payment_method === 'card') breakdown.card = r.total.toString();
    });

    // Dynamic Trend Line
    const trendRes = await db.execute(sql`SELECT TO_CHAR(created_at, 'Dy') as label, COALESCE(SUM(total), 0) as sales FROM sales WHERE tenant_id = ${tenantId} AND created_at >= NOW() - ${interval}::interval GROUP BY TO_CHAR(created_at, 'Dy'), DATE(created_at) ORDER BY DATE(created_at) ASC`);

    return res.json({
      period,
      todaySales: (salesRes.rows?.[0] as any)?.total || '0.00',
      todayTransactionsCount: (salesRes.rows?.[0] as any)?.count || 0,
      totalStockQuantity: (stockRes.rows?.[0] as any)?.qty || 0,
      salesBreakdown: breakdown,
      trendLabel: `Breakdown (${period})`,
      dailyTrend: trendRes.rows || trendRes
    });
  } catch (error) {
    console.error('Error fetching analytics:', error);
    return res.status(500).json({ error: 'Failed to fetch analytics data' });
  }
});

export default router;