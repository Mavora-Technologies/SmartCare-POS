import { Router, Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

function buildDateWindow(range: string, startDate?: string, endDate?: string) {
  const r = (range || '1D').toUpperCase();

  if (
    r === 'CUSTOM' &&
    startDate &&
    endDate &&
    /^\d{4}-\d{2}-\d{2}$/.test(startDate) &&
    /^\d{4}-\d{2}-\d{2}$/.test(endDate)
  ) {
    return {
      isHourly: startDate === endDate,
      salesPredicate: sql`(s.created_at AT TIME ZONE 'Africa/Nairobi')::date >= ${startDate}::date AND (s.created_at AT TIME ZONE 'Africa/Nairobi')::date <= ${endDate}::date`,
      genericPredicate: sql`(created_at AT TIME ZONE 'Africa/Nairobi')::date >= ${startDate}::date AND (created_at AT TIME ZONE 'Africa/Nairobi')::date <= ${endDate}::date`,
      shiftPredicate: sql`COALESCE(operational_date, (opened_at AT TIME ZONE 'Africa/Nairobi')::date) >= ${startDate}::date AND COALESCE(operational_date, (opened_at AT TIME ZONE 'Africa/Nairobi')::date) <= ${endDate}::date`,
    };
  }

  if (r === '1D_PREV') {
    return {
      isHourly: true,
      salesPredicate: sql`(s.created_at AT TIME ZONE 'Africa/Nairobi')::date = ((NOW() AT TIME ZONE 'Africa/Nairobi')::date - INTERVAL '1 day')::date`,
      genericPredicate: sql`(created_at AT TIME ZONE 'Africa/Nairobi')::date = ((NOW() AT TIME ZONE 'Africa/Nairobi')::date - INTERVAL '1 day')::date`,
      shiftPredicate: sql`COALESCE(operational_date, (opened_at AT TIME ZONE 'Africa/Nairobi')::date) = ((NOW() AT TIME ZONE 'Africa/Nairobi')::date - INTERVAL '1 day')::date`,
    };
  }

  if (r === '7D') {
    return {
      isHourly: false,
      salesPredicate: sql`(s.created_at AT TIME ZONE 'Africa/Nairobi')::date >= ((NOW() AT TIME ZONE 'Africa/Nairobi')::date - INTERVAL '6 days')::date`,
      genericPredicate: sql`(created_at AT TIME ZONE 'Africa/Nairobi')::date >= ((NOW() AT TIME ZONE 'Africa/Nairobi')::date - INTERVAL '6 days')::date`,
      shiftPredicate: sql`COALESCE(operational_date, (opened_at AT TIME ZONE 'Africa/Nairobi')::date) >= ((NOW() AT TIME ZONE 'Africa/Nairobi')::date - INTERVAL '6 days')::date`,
    };
  }

  if (r === '30D') {
    return {
      isHourly: false,
      salesPredicate: sql`(s.created_at AT TIME ZONE 'Africa/Nairobi')::date >= ((NOW() AT TIME ZONE 'Africa/Nairobi')::date - INTERVAL '29 days')::date`,
      genericPredicate: sql`(created_at AT TIME ZONE 'Africa/Nairobi')::date >= ((NOW() AT TIME ZONE 'Africa/Nairobi')::date - INTERVAL '29 days')::date`,
      shiftPredicate: sql`COALESCE(operational_date, (opened_at AT TIME ZONE 'Africa/Nairobi')::date) >= ((NOW() AT TIME ZONE 'Africa/Nairobi')::date - INTERVAL '29 days')::date`,
    };
  }

  // Default: Today (1D)
  return {
    isHourly: true,
    salesPredicate: sql`(s.created_at AT TIME ZONE 'Africa/Nairobi')::date = (NOW() AT TIME ZONE 'Africa/Nairobi')::date`,
    genericPredicate: sql`(created_at AT TIME ZONE 'Africa/Nairobi')::date = (NOW() AT TIME ZONE 'Africa/Nairobi')::date`,
    shiftPredicate: sql`COALESCE(operational_date, (opened_at AT TIME ZONE 'Africa/Nairobi')::date) = (NOW() AT TIME ZONE 'Africa/Nairobi')::date`,
  };
}

router.get('/kpis', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    const tenantId = Number(
      (req as any).user?.tenantId ?? (req as any).user?.tenant_id ?? req.body?.tenantId ?? 0
    );
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized tenant context' });
    }

    const range = String(req.query.range || '1D');
    const branchParam = String(req.query.branch || 'All Branch Locations').trim();
    const channelParam = String(req.query.channel || 'All Service Channels').trim();
    const startDate = req.query.startDate ? String(req.query.startDate).trim() : undefined;
    const endDate = req.query.endDate ? String(req.query.endDate).trim() : undefined;

    const { isHourly, salesPredicate, genericPredicate, shiftPredicate } = buildDateWindow(
      range,
      startDate,
      endDate
    );

    // 1. Load real branches strictly for this tenant
    let branchList: { id: number; name: string }[] = [];
    try {
      const bRes = await db.execute(sql`
        SELECT
          b.id,
          COALESCE(
            NULLIF(TRIM(to_jsonb(b)->>'branch_name'), ''),
            NULLIF(TRIM(to_jsonb(b)->>'name'), ''),
            NULLIF(TRIM(to_jsonb(b)->>'branchName'), ''),
            'Branch #' || b.id::text
          ) AS "name"
        FROM branches b
        WHERE b.tenant_id = ${tenantId}
          AND LOWER(COALESCE(to_jsonb(b)->>'is_active', 'true')) NOT IN ('false', '0', 'f')
        ORDER BY b.id ASC;
      `);
      branchList = (((bRes as any).rows || bRes || []) as any[]).map((b: any) => ({
        id: Number(b.id),
        name: String(b.name),
      }));
    } catch (e) {
      console.warn('Dashboard branches lookup warning:', e);
      branchList = [];
    }

    const matchedBranch =
      branchParam && !branchParam.toLowerCase().includes('all')
        ? branchList.find((b) => b.name.toLowerCase() === branchParam.toLowerCase()) || null
        : null;

    const selectedBranchId = matchedBranch ? matchedBranch.id : null;
    const salesBranchFilter = selectedBranchId ? sql`AND s.branch_id = ${selectedBranchId}` : sql``;

    // Channel filter: Over The Counter (OTC) vs Delivery
    const normalizedChannelParam = channelParam.toLowerCase();
    let salesChannelFilter = sql``;
    if (normalizedChannelParam.includes('delivery')) {
      salesChannelFilter = sql`AND LOWER(COALESCE(NULLIF(TRIM(to_jsonb(s)->>'sale_channel'), ''), NULLIF(TRIM(to_jsonb(s)->>'channel'), ''), 'otc')) LIKE '%deliver%'`;
    } else if (
      normalizedChannelParam.includes('otc') ||
      normalizedChannelParam.includes('over the counter')
    ) {
      salesChannelFilter = sql`AND LOWER(COALESCE(NULLIF(TRIM(to_jsonb(s)->>'sale_channel'), ''), NULLIF(TRIM(to_jsonb(s)->>'channel'), ''), 'otc')) NOT LIKE '%deliver%'`;
    }

    const validSaleStatus = sql`AND LOWER(COALESCE(to_jsonb(s)->>'status', 'completed')) NOT IN ('void', 'voided', 'cancelled', 'draft')`;

    // 2. Sales, Transaction Count & VAT (Strictly Date + Branch + Channel + Tenant)
    let totalSales = 0;
    let transactionCount = 0;
    let vatAmount = 0;
    try {
      const salesRes = await db.execute(sql`
        SELECT
          COALESCE(SUM(COALESCE((to_jsonb(s)->>'total')::numeric, (to_jsonb(s)->>'total_amount')::numeric, 0)), 0) AS "totalSales",
          COUNT(*)::int AS "transactionCount",
          COALESCE(SUM(COALESCE(
            NULLIF((to_jsonb(s)->>'tax_amount')::numeric, 0),
            NULLIF((to_jsonb(s)->>'vat_amount')::numeric, 0),
            NULLIF((to_jsonb(s)->>'tax')::numeric, 0),
            0
          )), 0) AS "vatAmount"
        FROM sales s
        WHERE s.tenant_id = ${tenantId}
          AND ${salesPredicate}
          ${validSaleStatus}
          ${salesBranchFilter}
          ${salesChannelFilter};
      `);
      const row = (((salesRes as any).rows || salesRes || []) as any[])[0] || {};
      totalSales = Number(row.totalSales || 0);
      transactionCount = Number(row.transactionCount || 0);
      vatAmount = Number(row.vatAmount || 0);
    } catch (e) {
      console.warn('Dashboard sales query warning:', e);
    }

    // 3. Stock Valuation, Low Stock & Expiring Batches (Tenant + Branch)
    let totalStockItems = 0;
    let stockValuation = 0;
    let lowStockItems = 0;
    let expiringBatches = 0;
    try {
      const stockBranchFilter = selectedBranchId
        ? sql`AND NULLIF(to_jsonb(mb)->>'branch_id', '')::int = ${selectedBranchId}`
        : sql``;
      const stockRes = await db.execute(sql`
        SELECT
          COUNT(*)::int AS "totalItems",
          COALESCE(SUM(
            GREATEST(0, COALESCE(mb.current_quantity, 0)) * COALESCE(
              NULLIF((to_jsonb(mb)->>'unit_cost')::numeric, 0),
              NULLIF((to_jsonb(mb)->>'purchase_cost')::numeric, 0),
              NULLIF((to_jsonb(mb)->>'unit_purchase_cost')::numeric, 0),
              (
                SELECT MAX(COALESCE(mp.unit_purchase_cost, 0))
                FROM medicine_prices mp
                WHERE mp.medicine_id = mb.medicine_id
                  AND (${selectedBranchId}::int IS NULL OR mp.branch_id = ${selectedBranchId}::int)
              ),
              NULLIF((to_jsonb(m)->>'unit_purchase_cost')::numeric, 0),
              NULLIF((to_jsonb(m)->>'cost_price')::numeric, 0),
              0
            )
          ), 0) AS "stockValuation",
          SUM(CASE WHEN COALESCE(mb.current_quantity, 0) <= COALESCE(NULLIF((to_jsonb(mb)->>'reorder_level')::numeric, 0), NULLIF((to_jsonb(m)->>'reorder_level')::numeric, 0), 10) THEN 1 ELSE 0 END)::int AS "lowStock",
          SUM(CASE WHEN mb.expiry_date IS NOT NULL AND mb.expiry_date <= (CURRENT_DATE + INTERVAL '30 days') AND COALESCE(mb.current_quantity, 0) > 0 THEN 1 ELSE 0 END)::int AS "expiringBatches"
        FROM medicine_batches mb
        LEFT JOIN medicines m ON mb.medicine_id = m.id AND m.tenant_id = ${tenantId}
        WHERE mb.tenant_id = ${tenantId} ${stockBranchFilter};
      `);
      const sRow = (((stockRes as any).rows || stockRes || []) as any[])[0] || {};
      totalStockItems = Number(sRow.totalItems || 0);
      stockValuation = Number(sRow.stockValuation || 0);
      lowStockItems = Number(sRow.lowStock || 0);
      expiringBatches = Number(sRow.expiringBatches || 0);
    } catch (e) {
      console.warn('Dashboard stock query warning:', e);
    }

    // 4. Trend Data ({ label, sales })
    let trendData: { label: string; sales: number }[] = [];
    try {
      const trendRes = isHourly
        ? await db.execute(sql`
            SELECT
              TO_CHAR(s.created_at AT TIME ZONE 'Africa/Nairobi', 'HH12 AM') AS "label",
              EXTRACT(HOUR FROM (s.created_at AT TIME ZONE 'Africa/Nairobi'))::int AS "sortKey",
              COALESCE(SUM(COALESCE((to_jsonb(s)->>'total')::numeric, (to_jsonb(s)->>'total_amount')::numeric, 0)), 0) AS "sales"
            FROM sales s
            WHERE s.tenant_id = ${tenantId}
              AND ${salesPredicate}
              ${validSaleStatus}
              ${salesBranchFilter}
              ${salesChannelFilter}
            GROUP BY 1, 2
            ORDER BY 2 ASC;
          `)
        : await db.execute(sql`
            SELECT
              TO_CHAR(s.created_at AT TIME ZONE 'Africa/Nairobi', 'Mon DD') AS "label",
              (s.created_at AT TIME ZONE 'Africa/Nairobi')::date AS "sortDate",
              COALESCE(SUM(COALESCE((to_jsonb(s)->>'total')::numeric, (to_jsonb(s)->>'total_amount')::numeric, 0)), 0) AS "sales"
            FROM sales s
            WHERE s.tenant_id = ${tenantId}
              AND ${salesPredicate}
              ${validSaleStatus}
              ${salesBranchFilter}
              ${salesChannelFilter}
            GROUP BY 1, 2
            ORDER BY 2 ASC;
          `);

      trendData = (((trendRes as any).rows || trendRes || []) as any[]).map((r: any) => ({
        label: String(r.label || ''),
        sales: Number(r.sales || 0),
      }));
    } catch (e) {
      console.warn('Dashboard trend query warning:', e);
    }

    // 5. Channel Distribution (Over The Counter (OTC) vs Delivery)
    let channelData: { channel: string; amount: number }[] = [];
    try {
      const chRes = await db.execute(sql`
        SELECT
          CASE
            WHEN LOWER(COALESCE(NULLIF(TRIM(to_jsonb(s)->>'sale_channel'), ''), NULLIF(TRIM(to_jsonb(s)->>'channel'), ''), 'otc')) LIKE '%deliver%'
              THEN 'Delivery'
            ELSE 'Over The Counter (OTC)'
          END AS "channel",
          COALESCE(SUM(COALESCE((to_jsonb(s)->>'total')::numeric, (to_jsonb(s)->>'total_amount')::numeric, 0)), 0) AS "amount"
        FROM sales s
        WHERE s.tenant_id = ${tenantId}
          AND ${salesPredicate}
          ${validSaleStatus}
          ${salesBranchFilter}
        GROUP BY 1
        ORDER BY "amount" DESC;
      `);
      channelData = (((chRes as any).rows || chRes || []) as any[]).map((r: any) => ({
        channel: String(r.channel),
        amount: Number(r.amount || 0),
      }));
    } catch (e) {
      console.warn('Dashboard channel query warning:', e);
    }

    // 6. Top Dispensed Medicines (Date + Branch + Channel + Tenant)
    let topSelling: { name: string; sold: number; rev: number }[] = [];
    try {
      const topRes = await db.execute(sql`
        SELECT
          COALESCE(NULLIF(TRIM(to_jsonb(m)->>'medicine_name'), ''), NULLIF(TRIM(to_jsonb(m)->>'name'), ''), 'Medicine #' || m.id::text) AS "name",
          COALESCE(SUM(si.quantity), 0)::int AS "sold",
          COALESCE(SUM(si.subtotal), 0) AS "rev"
        FROM sale_items si
        INNER JOIN medicines m ON si.medicine_id = m.id
        INNER JOIN sales s ON si.sale_id = s.id
        WHERE s.tenant_id = ${tenantId}
          AND ${salesPredicate}
          ${validSaleStatus}
          ${salesBranchFilter}
          ${salesChannelFilter}
        GROUP BY m.id, "name"
        ORDER BY "rev" DESC
        LIMIT 5;
      `);
      topSelling = (((topRes as any).rows || topRes || []) as any[]).map((r: any) => ({
        name: String(r.name),
        sold: Number(r.sold || 0),
        rev: Number(r.rev || 0),
      }));
    } catch (e) {
      console.warn('Dashboard topSelling query warning:', e);
    }

    // 7. Live Audit Trail (Date + Tenant)
    let auditTrail: { event: string; user: string; timestamp: string }[] = [];
    try {
      const auditRes = await db.execute(sql`
        SELECT
          COALESCE(NULLIF(TRIM(to_jsonb(a)->>'action'), ''), 'SYSTEM_EVENT') AS "event",
          COALESCE(NULLIF(TRIM(to_jsonb(a)->>'user_name'), ''), 'System') AS "user",
          TO_CHAR(a.created_at AT TIME ZONE 'Africa/Nairobi', 'HH12:MI AM') AS "timestamp"
        FROM audit_logs a
        WHERE a.tenant_id = ${tenantId} AND ${genericPredicate}
        ORDER BY a.created_at DESC
        LIMIT 4;
      `);
      auditTrail = (((auditRes as any).rows || auditRes || []) as any[]).map((r: any) => ({
        event: String(r.event),
        user: String(r.user),
        timestamp: String(r.timestamp),
      }));
    } catch {
      auditTrail = [];
    }

    // 8. Patients Enrolled in Selected Period (Tenant + Date)
    let enrolledPatients = 0;
    try {
      const pRes = await db.execute(sql`
        SELECT COUNT(*)::int AS "count"
        FROM patients
        WHERE tenant_id = ${tenantId} AND ${genericPredicate};
      `);
      enrolledPatients = Number((((pRes as any).rows || pRes || []) as any[])[0]?.count || 0);
    } catch {
      try {
        const cRes = await db.execute(sql`
          SELECT COUNT(*)::int AS "count"
          FROM customers
          WHERE tenant_id = ${tenantId} AND ${genericPredicate};
        `);
        enrolledPatients = Number((((cRes as any).rows || cRes || []) as any[])[0]?.count || 0);
      } catch {
        enrolledPatients = 0;
      }
    }

    // 9. Prescriptions in Selected Period (Tenant + Date)
    let totalPrescriptions = 0;
    let activePrescriptions = 0;
    try {
      const rxRes = await db.execute(sql`
        SELECT
          COUNT(*)::int AS "totalRx",
          SUM(CASE WHEN UPPER(COALESCE(to_jsonb(p)->>'status', to_jsonb(p)->>'verification_status', '')) IN ('PENDING', 'PENDING_VERIFICATION') THEN 1 ELSE 0 END)::int AS "activeRx"
        FROM prescriptions p
        WHERE p.tenant_id = ${tenantId} AND ${genericPredicate};
      `);
      const rxRow = (((rxRes as any).rows || rxRes || []) as any[])[0] || {};
      totalPrescriptions = Number(rxRow.totalRx || 0);
      activePrescriptions = Number(rxRow.activeRx || 0);
    } catch {}

    // 10. Cash Tills & Net Drift in Selected Period (Tenant + Branch + Date)
    let activeTills = 0;
    let openDrawerAmount = 0;
    let netDrift = 0;
    try {
      const tillBranchFilter = selectedBranchId ? sql`AND branch_id = ${selectedBranchId}` : sql``;
      const tRes = await db.execute(sql`
        SELECT
          COUNT(*) FILTER (WHERE UPPER(COALESCE(status, '')) = 'OPEN')::int AS "activeTills",
          COALESCE(SUM(COALESCE(expected_cash, opening_float, 0)), 0) AS "openAmount",
          COALESCE(SUM(COALESCE(cash_variance, 0)), 0) AS "netDrift"
        FROM cash_register_shifts
        WHERE tenant_id = ${tenantId}
          AND ${shiftPredicate}
          ${tillBranchFilter};
      `);
      const tRow = (((tRes as any).rows || tRes || []) as any[])[0] || {};
      activeTills = Number(tRow.activeTills || 0);
      openDrawerAmount = Number(tRow.openAmount || 0);
      netDrift = Number(tRow.netDrift || 0);
    } catch {}

    // 11. Signed eTIMS Invoices in Selected Period (Tenant + Date)
    let signedInvoicesCount = transactionCount;
    try {
      const etRes = await db.execute(sql`
        SELECT
          COUNT(*)::int AS "cnt",
          COALESCE(SUM(COALESCE((to_jsonb(ei)->>'tax_amount')::numeric, 0)), 0) AS "taxTotal"
        FROM etims_invoices ei
        WHERE ei.tenant_id = ${tenantId} AND ${genericPredicate};
      `);
      const etRow = (((etRes as any).rows || etRes || []) as any[])[0];
      if (etRow) {
        signedInvoicesCount = Number(etRow.cnt || 0);
        if (vatAmount === 0 && Number(etRow.taxTotal || 0) > 0) {
          vatAmount = Number(etRow.taxTotal);
        }
      }
    } catch {
      signedInvoicesCount = transactionCount;
    }

    // 12. Insurance Claims in Selected Period (Tenant + Date)
    let pendingClaims = 0;
    try {
      const cRes = await db.execute(sql`
        SELECT COUNT(*)::int AS "count"
        FROM insurance_claims
        WHERE tenant_id = ${tenantId}
          AND UPPER(COALESCE(status, '')) = 'PENDING'
          AND ${genericPredicate};
      `);
      pendingClaims = Number((((cRes as any).rows || cRes || []) as any[])[0]?.count || 0);
    } catch {}

    return res.json({
      totalSales,
      transactionCount,
      vatAmount,
      signedInvoicesCount,
      totalStockItems,
      stockValuation,
      lowStockItems,
      expiringBatches,
      trendData,
      channelData,
      topSelling,
      auditTrail,
      availableBranches: ['All Branch Locations', ...branchList.map((b) => b.name)],
      enrolledPatients,
      totalPrescriptions,
      activePrescriptions,
      activeTills,
      openDrawerAmount,
      netDrift,
      pendingClaims,
    });
  } catch (error) {
    console.error('Dashboard KPI error:', error);
    return res.json({
      totalSales: 0,
      transactionCount: 0,
      vatAmount: 0,
      signedInvoicesCount: 0,
      stockValuation: 0,
      totalStockItems: 0,
      lowStockItems: 0,
      expiringBatches: 0,
      trendData: [],
      topSelling: [],
      auditTrail: [],
      channelData: [],
      availableBranches: ['All Branch Locations'],
      enrolledPatients: 0,
      totalPrescriptions: 0,
      activePrescriptions: 0,
      activeTills: 0,
      openDrawerAmount: 0,
      netDrift: 0,
      pendingClaims: 0,
    });
  }
});

export default router;