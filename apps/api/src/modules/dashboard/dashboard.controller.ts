import { Router, Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/kpis', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });
    
    const range = (req.query.range as string) || '1D';
    const branch = req.query.branch as string;
    const channel = req.query.channel as string;
    
    // Dynamic Date Range Injection
    let dateFilter = sql`created_at >= NOW() - INTERVAL '1 day'`;
    if (range === '1D_PREV') dateFilter = sql`created_at >= NOW() - INTERVAL '2 days' AND created_at < NOW() - INTERVAL '1 day'`;
    if (range === '7D') dateFilter = sql`created_at >= NOW() - INTERVAL '7 days'`;
    if (range === '30D') dateFilter = sql`created_at >= NOW() - INTERVAL '30 days'`;

    // Dynamic Branch Injection
    const branchFilter = (!branch || branch.includes('All')) ? sql`` : sql`AND branch_name = ${branch}`;
    
    // Dynamic Channel Injection
    const channelFilter = (!channel || channel.includes('All')) ? sql`` : sql`AND sale_channel = ${channel}`;

    // 1. Sales & ACTUAL Tax (No fake 0.16 multiplication)
    const salesResult = await db.execute(sql`
      SELECT 
        COALESCE(SUM(total), 0) as total_sales, 
        COUNT(*) as transaction_count,
        COALESCE(SUM(tax_amount), 0) as vat_amount 
      FROM sales 
      WHERE tenant_id = ${tenantId} AND ${dateFilter} ${branchFilter} ${channelFilter}
    `);
    const totalSales = Number((salesResult as any).rows?.[0]?.total_sales || 0);
    const transactionCount = Number((salesResult as any).rows?.[0]?.transaction_count || 0);
    const vatAmount = Number((salesResult as any).rows?.[0]?.vat_amount || 0);

    // 2. Stock Valuation & Alerts
    const stockResult = await db.execute(sql`
      SELECT 
        COUNT(*) as total_items,
        COALESCE(SUM(current_quantity * unit_cost), 0) as stock_valuation,
        SUM(CASE WHEN current_quantity < reorder_level THEN 1 ELSE 0 END) as low_stock,
        SUM(CASE WHEN expiry_date < NOW() + INTERVAL '30 days' THEN 1 ELSE 0 END) as expiring_batches
      FROM medicine_batches WHERE tenant_id = ${tenantId}
    `);

    // 3. Trend Data for SVG
    const trendResult = await db.execute(sql`
      SELECT TO_CHAR(created_at, 'Dy') as date, COALESCE(SUM(total), 0) as sales 
      FROM sales 
      WHERE tenant_id = ${tenantId} AND ${dateFilter} ${branchFilter} ${channelFilter}
      GROUP BY TO_CHAR(created_at, 'Dy'), DATE(created_at)
      ORDER BY DATE(created_at) ASC
    `);

    // 4. Channel Distribution (Dynamic Donut Data)
    const channelRes = await db.execute(sql`
      SELECT sale_channel as channel, COALESCE(SUM(total), 0) as amount 
      FROM sales 
      WHERE tenant_id = ${tenantId} AND ${dateFilter} ${branchFilter}
      GROUP BY sale_channel
    `);

    // 5. Top Selling Medicines
    const topSellingResult = await db.execute(sql`
      SELECT m.medicine_name as name, COALESCE(SUM(si.quantity), 0) as sold, COALESCE(SUM(si.subtotal), 0) as rev
      FROM sale_items si 
      JOIN medicines m ON si.medicine_id = m.id 
      JOIN sales s ON si.sale_id = s.id 
      WHERE s.tenant_id = ${tenantId} AND s.${dateFilter} ${branchFilter}
      GROUP BY m.medicine_name
      ORDER BY rev DESC LIMIT 4
    `);

    // 6. Live Audit Trail
    const auditRes = await db.execute(sql`
      SELECT action as event, user_name as user, TO_CHAR(created_at, 'HH12:MI AM') as timestamp 
      FROM audit_logs 
      WHERE tenant_id = ${tenantId} AND ${dateFilter}
      ORDER BY created_at DESC LIMIT 4
    `);

    // 7. REAL Patients, Tills, and Prescriptions (No fabricated multiplication)
    const patientRes = await db.execute(sql`SELECT COUNT(*) as count FROM patients WHERE tenant_id = ${tenantId}`);
    const rxRes = await db.execute(sql`
      SELECT 
        COUNT(*) as total_rx, 
        SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END) as active_rx 
      FROM prescriptions WHERE tenant_id = ${tenantId} AND ${dateFilter}
    `);
    const tillsRes = await db.execute(sql`
      SELECT COUNT(*) as active_tills, COALESCE(SUM(expected_amount), 0) as open_amount 
      FROM cash_registers WHERE tenant_id = ${tenantId} AND status = 'OPEN' ${branchFilter}
    `);
    const claimRes = await db.execute(sql`SELECT COUNT(*) as count FROM insurance_claims WHERE tenant_id = ${tenantId} AND status = 'PENDING'`);

    // Branch Fetching
    const branchRes = await db.execute(sql`SELECT name FROM branches WHERE tenant_id = ${tenantId}`);

    return res.json({
      totalSales,
      transactionCount,
      vatAmount,
      totalStockItems: Number((stockResult as any).rows?.[0]?.total_items || 0),
      stockValuation: Number((stockResult as any).rows?.[0]?.stock_valuation || 0),
      lowStockItems: Number((stockResult as any).rows?.[0]?.low_stock || 0),
      expiringBatches: Number((stockResult as any).rows?.[0]?.expiring_batches || 0),
      trendData: (trendResult as any).rows || trendResult,
      channelData: (channelRes as any).rows || channelRes,
      topSelling: (topSellingResult as any).rows || topSellingResult,
      auditTrail: (auditRes as any).rows || auditRes,
      availableBranches: ['All Branch Locations'].concat(((branchRes as any).rows || branchRes).map((b: any) => b.name)),
      enrolledPatients: Number((patientRes as any).rows?.[0]?.count || 0),
      totalPrescriptions: Number((rxRes as any).rows?.[0]?.total_rx || 0),
      activePrescriptions: Number((rxRes as any).rows?.[0]?.active_rx || 0),
      activeTills: Number((tillsRes as any).rows?.[0]?.active_tills || 0),
      openDrawerAmount: Number((tillsRes as any).rows?.[0]?.open_amount || 0),
      pendingClaims: Number((claimRes as any).rows?.[0]?.count || 0)
    });
  } catch (error) {
    console.error('Dashboard KPI error:', error);
    // Strict Blueprint Zeroing on Error
    return res.json({
      totalSales: 0, transactionCount: 0, vatAmount: 0, stockValuation: 0,
      trendData: [], topSelling: [], auditTrail: [], channelData: [], availableBranches: ['All Branch Locations']
    });
  }
});

export default router;