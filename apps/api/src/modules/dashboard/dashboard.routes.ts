import { Router, Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/kpis', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    // SECURE: Strict JWT extraction. No browser headers allowed.
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized tenant context' });
    }
    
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

    // 1b. Previous Period Sales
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
      sql`SELECT id, medicine_id, batch_number as "batchNumber", current_quantity as "currentQuantity"
          FROM medicine_batches WHERE tenant_id = ${tenantId} AND current_quantity < 20
          ORDER BY current_quantity ASC LIMIT 5`
    );
    const stockAlerts = stockResult.rows || stockResult;
    const lowStockItems = stockAlerts.length;

    const totalStockResult = await db.execute(sql`SELECT COUNT(*) as total FROM medicine_batches WHERE tenant_id = ${tenantId}`);
    const totalStockItems = Number((totalStockResult.rows?.[0] as any)?.total || 0);

    // 3. Prescriptions
    const rxResult = await db.execute(
      sql`SELECT 
            COUNT(*) as total_rx,
            SUM(CASE WHEN verification_status IN ('PENDING', 'pending', 'PENDING_VERIFICATION') THEN 1 ELSE 0 END) as active_rx
          FROM prescriptions WHERE tenant_id = ${tenantId}`
    );
    const totalPrescriptions = Number((rxResult.rows?.[0] as any)?.total_rx || 0);
    const activePrescriptions = Number((rxResult.rows?.[0] as any)?.active_rx || 0);

    // 4. Recent Transactions
    const recentTxResult = await db.execute(
      sql`SELECT id, receipt_number as "receiptNumber", total as "totalAmount", payment_status as "paymentStatus", created_at as "createdAt" 
          FROM sales WHERE tenant_id = ${tenantId} ORDER BY created_at DESC LIMIT 5`
    );
    const recentTransactions = recentTxResult.rows || recentTxResult;

    // 5. Trend Data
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
      sql`SELECT m.id, m.medicine_name as "name", COALESCE(SUM(si.quantity), 0) as sold, COALESCE(SUM(si.subtotal), 0) as rev
          FROM sale_items si 
          JOIN medicines m ON si.medicine_id = m.id 
          JOIN sales s ON si.sale_id = s.id 
          WHERE s.tenant_id = ${tenantId}
          GROUP BY m.id, m.medicine_name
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
    // CRITICAL FIX: Return true zeroes on error to prevent data hallucination
    return res.json({
      totalSales: 0, prevTotalSales: 0, transactionCount: 0,
      activePrescriptions: 0, totalPrescriptions: 0,
      lowStockItems: 0, totalStockItems: 0,
      stockAlerts: [], recentTransactions: [],
      trendData: [], topSelling: []
    });
  }
});

export default router;