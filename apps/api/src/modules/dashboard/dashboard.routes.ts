import { Router, Request, Response } from 'express';
import { db } from '../../db';
import { sql } from 'drizzle-orm';

const router = Router();

router.get('/kpis', async (req: Request, res: Response) => {
  try {
    // CRITICAL FIX: Extract tenantId from headers EXACTLY like the /sales POST route does
    const headerTenant = req.headers['x-tenant-id'];
    const tenantId = headerTenant ? parseInt(headerTenant as string) : Number((req as any).tenantId || 1);
    
    const range = (req.query.range as string) || '7D';
    let interval = '7 days';
    if (range === '30D') interval = '30 days';
    if (range === '12M') interval = '1 year';

    // 1. Total Sales & Transactions (Current Period)
    const salesResult = await db.execute(
      sql`SELECT COALESCE(SUM(total), 0) as total_sales, COUNT(*) as transaction_count 
          FROM sales WHERE tenant_id = ${tenantId} AND created_at >= NOW() - ${interval}::interval`
    );
    const totalSales = Number((salesResult.rows?.[0] as any)?.total_sales || 0);
    const transactionCount = Number((salesResult.rows?.[0] as any)?.transaction_count || 0);

    // 1b. Previous Period Sales (For dynamic trend percentages)
    const prevSalesResult = await db.execute(
      sql`SELECT COALESCE(SUM(total), 0) as prev_total_sales 
          FROM sales 
          WHERE tenant_id = ${tenantId} 
          AND created_at >= NOW() - (${interval}::interval * 2) 
          AND created_at < NOW() - ${interval}::interval`
    );
    const prevTotalSales = Number((prevSalesResult.rows?.[0] as any)?.prev_total_sales || 0);

    // 2. Stock Alerts & Totals
    const stockResult = await db.execute(
      sql`SELECT id, medicine_id, name as "medicineName", current_quantity as "currentQuantity"
          FROM medicine_batches WHERE tenant_id = ${tenantId} AND current_quantity < 20
          ORDER BY current_quantity ASC LIMIT 5`
    );
    const stockAlerts = stockResult.rows || stockResult;
    const lowStockItems = stockAlerts.length;

    const totalStockResult = await db.execute(sql`SELECT COUNT(*) as total FROM medicine_batches WHERE tenant_id = ${tenantId}`);
    const totalStockItems = Number((totalStockResult.rows?.[0] as any)?.total || 1);

    // 3. Prescriptions (For Fill Rate Gauge)
    const rxResult = await db.execute(
      sql`SELECT 
            COUNT(*) as total_rx,
            SUM(CASE WHEN status IN ('PENDING', 'PENDING_VERIFICATION') THEN 1 ELSE 0 END) as active_rx
          FROM prescriptions WHERE tenant_id = ${tenantId}`
    );
    const totalPrescriptions = Number((rxResult.rows?.[0] as any)?.total_rx || 1);
    const activePrescriptions = Number((rxResult.rows?.[0] as any)?.active_rx || 0);

    // 4. Recent Transactions (Live Receipts)
    const recentTxResult = await db.execute(
      sql`SELECT id, receipt_number as "receiptNumber", total as "totalAmount", payment_status as "paymentStatus", payment_method as "paymentMethod", created_at as "createdAt" 
          FROM sales WHERE tenant_id = ${tenantId} ORDER BY created_at DESC LIMIT 5`
    );
    const recentTransactions = recentTxResult.rows || recentTxResult;

    // 5. Trend Data (Live SVG Area Chart)
    const trendResult = await db.execute(
      sql`SELECT TO_CHAR(created_at, 'Dy') as date, COALESCE(SUM(total), 0) as sales, COUNT(*) as transactions 
          FROM sales 
          WHERE tenant_id = ${tenantId} AND created_at >= NOW() - INTERVAL '7 days'
          GROUP BY TO_CHAR(created_at, 'Dy'), DATE(created_at)
          ORDER BY DATE(created_at) ASC`
    );
    const trendData = trendResult.rows || trendResult;

    // 6. Top Selling Medicines
    const topSellingResult = await db.execute(
      sql`SELECT m.id, m.name, COALESCE(SUM(si.quantity), 0) as sold, COALESCE(SUM(si.total), 0) as rev
          FROM sale_items si 
          JOIN medicines m ON si.medicine_id = m.id 
          JOIN sales s ON si.sale_id = s.id 
          WHERE s.tenant_id = ${tenantId}
          GROUP BY m.id, m.name
          ORDER BY sold DESC LIMIT 5`
    );
    const topSelling = topSellingResult.rows || topSellingResult;

    return res.json({
      totalSales,
      prevTotalSales,
      transactionCount,
      activePrescriptions,
      totalPrescriptions,
      lowStockItems,
      totalStockItems,
      stockAlerts,
      recentTransactions,
      trendData,
      topSelling
    });
  } catch (error) {
    console.error('Dashboard KPI error:', error);
    return res.json({
      totalSales: 0, prevTotalSales: 0, transactionCount: 0,
      activePrescriptions: 0, totalPrescriptions: 1,
      lowStockItems: 0, totalStockItems: 1,
      stockAlerts: [], recentTransactions: [],
      trendData: [], topSelling: []
    });
  }
});

export default router;