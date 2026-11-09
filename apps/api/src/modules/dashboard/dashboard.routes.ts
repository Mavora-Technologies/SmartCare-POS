import { Router, Request, Response } from 'express';
import { db } from '../../db';
import { sql } from 'drizzle-orm';

const router = Router();

router.get('/kpis', async (req: Request, res: Response) => {
  try {
    const tenantId = Number((req as any).tenantId || 1);
    const range = (req.query.range as string) || '7D';
    
    // Determine interval for SQL
    let interval = '7 days';
    if (range === '30D') interval = '30 days';
    if (range === '12M') interval = '1 year';

    // 1. Total Sales & Transactions (Current Period)
    const salesResult = await db.execute(
      sql`SELECT COALESCE(SUM(total), 0) as total_sales, COUNT(*) as transaction_count 
          FROM sales 
          WHERE tenant_id = ${tenantId} AND created_at >= NOW() - ${interval}::interval`
    );
    const totalSales = Number((salesResult.rows?.[0] as any)?.total_sales || 0);
    const transactionCount = Number((salesResult.rows?.[0] as any)?.transaction_count || 0);

    // 1b. Previous Period Sales (For real comparative gauge percentages)
    const prevSalesResult = await db.execute(
      sql`SELECT COALESCE(SUM(total), 0) as prev_total_sales 
          FROM sales 
          WHERE tenant_id = ${tenantId} 
          AND created_at >= NOW() - (${interval}::interval * 2) 
          AND created_at < NOW() - ${interval}::interval`
    );
    const prevTotalSales = Number((prevSalesResult.rows?.[0] as any)?.prev_total_sales || 0);

    // 2. Prescriptions (Real counts for Fill Rate gauge)
    const rxResult = await db.execute(
      sql`SELECT 
            COUNT(*) as total_rx,
            SUM(CASE WHEN status IN ('PENDING', 'PENDING_VERIFICATION') THEN 1 ELSE 0 END) as active_rx
          FROM prescriptions WHERE tenant_id = ${tenantId}`
    );
    const totalPrescriptions = Number((rxResult.rows?.[0] as any)?.total_rx || 1);
    const activePrescriptions = Number((rxResult.rows?.[0] as any)?.active_rx || 0);

    // 3. Stock / Inventory (Real counts for Stock Health gauge)
    const stockResult = await db.execute(
      sql`SELECT 
            COUNT(*) as total_stock,
            SUM(CASE WHEN current_quantity < 20 THEN 1 ELSE 0 END) as low_stock 
          FROM medicine_batches WHERE tenant_id = ${tenantId}`
    );
    const totalStockItems = Number((stockResult.rows?.[0] as any)?.total_stock || 1);
    const lowStockItems = Number((stockResult.rows?.[0] as any)?.low_stock || 0);

    // 4. Trend Data (Real daily grouping for SVG area/bar charts)
    const trendResult = await db.execute(
      sql`SELECT TO_CHAR(created_at, 'Dy') as date, COALESCE(SUM(total), 0) as sales, COUNT(*) as transactions 
          FROM sales 
          WHERE tenant_id = ${tenantId} AND created_at >= NOW() - '7 days'::interval
          GROUP BY TO_CHAR(created_at, 'Dy'), DATE(created_at)
          ORDER BY DATE(created_at) ASC`
    );
    const trendData = trendResult.rows || trendResult;

    // 5. Top Selling Medicines (Real join from sale_items and medicines)
    const topSellingResult = await db.execute(
      sql`SELECT m.id, m.name, SUM(si.quantity) as sold, SUM(si.total) as rev, m.image_url as img
          FROM sale_items si 
          JOIN medicines m ON si.medicine_id = m.id 
          JOIN sales s ON si.sale_id = s.id 
          WHERE s.tenant_id = ${tenantId}
          GROUP BY m.id, m.name, m.image_url
          ORDER BY sold DESC LIMIT 5`
    );
    const topSelling = topSellingResult.rows || topSellingResult;

    return res.json({
      totalSales,
      transactionCount,
      prevTotalSales,
      activePrescriptions,
      totalPrescriptions,
      lowStockItems,
      totalStockItems,
      trendData,
      topSelling
    });
  } catch (error) {
    console.error('Dashboard KPI error:', error);
    return res.status(500).json({ error: 'Failed to fetch KPIs' });
  }
});

export default router;