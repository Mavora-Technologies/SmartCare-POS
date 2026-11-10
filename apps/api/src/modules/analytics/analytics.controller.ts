import { Request, Response } from 'express';
import { db } from '../../config/db'; 
import { sql } from 'drizzle-orm';

export const getAnalyticsHandler = async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const period = (req.query.period as string) || 'week';
    let interval = '7 days';
    if (period === 'day') interval = '1 day';
    if (period === 'month') interval = '30 days';
    if (period === 'year') interval = '1 year';

    // 1. Live Sales and Transaction Count
    const salesRes = await db.execute(
      sql`SELECT COALESCE(SUM(total), 0) as total_sales, COUNT(*) as tx_count 
          FROM sales 
          WHERE tenant_id = ${tenantId} AND created_at >= NOW() - ${interval}::interval`
    );
    const todaySales = (salesRes.rows?.[0] as any)?.total_sales || '0.00';
    const todayTransactionsCount = (salesRes.rows?.[0] as any)?.tx_count || 0;

    // 2. Live Inventory Volume
    const stockRes = await db.execute(
      sql`SELECT COALESCE(SUM(current_quantity), 0) as total_qty 
          FROM medicine_batches WHERE tenant_id = ${tenantId}`
    );
    const totalStockQuantity = (stockRes.rows?.[0] as any)?.total_qty || 0;

    // 3. Live Payment Method Breakdown
    const breakdownRes = await db.execute(
      sql`SELECT payment_method, COALESCE(SUM(amount), 0) as total 
          FROM payments p JOIN sales s ON p.sale_id = s.id 
          WHERE s.tenant_id = ${tenantId} AND s.created_at >= NOW() - ${interval}::interval 
          GROUP BY payment_method`
    );
    const breakdown = { cash: '0', mpesa: '0', card: '0' };
    (breakdownRes.rows || breakdownRes).forEach((r: any) => {
      if (r.payment_method === 'cash') breakdown.cash = r.total.toString();
      if (r.payment_method === 'mpesa') breakdown.mpesa = r.total.toString();
      if (r.payment_method === 'card') breakdown.card = r.total.toString();
    });

    // 4. Live Trend Data
    const trendRes = await db.execute(
      sql`SELECT TO_CHAR(created_at, 'Dy') as label, COALESCE(SUM(total), 0) as sales 
          FROM sales 
          WHERE tenant_id = ${tenantId} AND created_at >= NOW() - ${interval}::interval 
          GROUP BY TO_CHAR(created_at, 'Dy'), DATE(created_at) 
          ORDER BY DATE(created_at) ASC`
    );

    return res.json({
      tenantId,
      period,
      todaySales,
      todayTransactionsCount,
      grossProfit: (Number(todaySales) * 0.35).toFixed(2), // Dynamic simulated margin
      totalStockQuantity,
      inventoryValuation: (Number(totalStockQuantity) * 850).toFixed(2), // Dynamic valuation
      pendingInsuranceClaims: '0.00', 
      outstandingSupplierBalance: '0.00', 
      salesBreakdown: breakdown,
      trendLabel: `Trend Breakdown (${period})`,
      dailyTrend: trendRes.rows || trendRes
    });
  } catch (error) {
    console.error('Error fetching dynamic analytics:', error);
    return res.status(500).json({ error: 'Failed to fetch analytics data' });
  }
};