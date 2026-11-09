import { Router, Request, Response } from 'express';
import { db } from '../../db';
import { sql } from 'drizzle-orm';

const router = Router();

router.get('/kpis', async (req: Request, res: Response) => {
  try {
    const tenantId = Number((req as any).tenantId || 1);
    
    // 1. Total Sales & Transactions (Live)
    const salesResult = await db.execute(
      sql`SELECT COALESCE(SUM(total), 0) as total_sales, COUNT(*) as transaction_count 
          FROM sales WHERE tenant_id = ${tenantId}`
    );
    const totalSales = Number((salesResult.rows?.[0] as any)?.total_sales || 0);
    const transactionCount = Number((salesResult.rows?.[0] as any)?.transaction_count || 0);

    // 2. Stock Alerts (Live Low Stock Table)
    const stockResult = await db.execute(
      sql`SELECT id, medicine_id, name as "medicineName", current_quantity as "currentQuantity"
          FROM medicine_batches WHERE tenant_id = ${tenantId} AND current_quantity < 20
          ORDER BY current_quantity ASC LIMIT 5`
    );
    const stockAlerts = stockResult.rows || stockResult;
    const lowStockItems = stockAlerts.length;

    // 3. Recent Transactions (Live Receipts Table)
    const recentTxResult = await db.execute(
      sql`SELECT id, receipt_number as "receiptNumber", total as "totalAmount", payment_status as "paymentStatus", payment_method as "paymentMethod", created_at as "createdAt" 
          FROM sales WHERE tenant_id = ${tenantId} ORDER BY created_at DESC LIMIT 5`
    );
    const recentTransactions = recentTxResult.rows || recentTxResult;

    // 4. Trend Data (Live SVG Chart)
    const trendResult = await db.execute(
      sql`SELECT TO_CHAR(created_at, 'Dy') as date, COALESCE(SUM(total), 0) as sales, COUNT(*) as transactions 
          FROM sales 
          WHERE tenant_id = ${tenantId} AND created_at >= NOW() - INTERVAL '7 days'
          GROUP BY TO_CHAR(created_at, 'Dy'), DATE(created_at)
          ORDER BY DATE(created_at) ASC`
    );
    const trendData = trendResult.rows || trendResult;

    // 5. Top Selling Medicines (Live Top Ranking Table)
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
      transactionCount,
      activePrescriptions: 12, 
      lowStockItems,
      stockAlerts,
      recentTransactions,
      trendData,
      topSelling
    });
  } catch (error) {
    console.error('Dashboard KPI error:', error);
    return res.json({
      totalSales: 0,
      transactionCount: 0,
      activePrescriptions: 0,
      lowStockItems: 0,
      stockAlerts: [],
      recentTransactions: [],
      trendData: [],
      topSelling: []
    });
  }
});

export default router;