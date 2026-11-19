import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';

function resolveAuthContext(req: Request) {
  const user = (req as any).user || {};
  const rawTenant = Number(user?.tenantId ?? user?.tenant_id ?? 0);
  const rawUser = Number(user?.userId ?? user?.id ?? 0);
  const tokenName =
    user?.fullName ||
    user?.name ||
    (user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : '') ||
    user?.email ||
    '';

  return {
    tenantId: !isNaN(rawTenant) && rawTenant > 0 ? rawTenant : 0,
    userId: !isNaN(rawUser) && rawUser > 0 ? rawUser : null,
    tokenName: String(tokenName).trim(),
  };
}

async function resolveOperatorName(
  tenantId: number,
  userId: number | null,
  tokenName: string
): Promise<string> {
  if (tokenName) return tokenName;
  if (!userId) return 'System';

  try {
    const uRes = await db.execute(sql`
      SELECT COALESCE(
        NULLIF(TRIM(to_jsonb(u)->>'full_name'), ''),
        NULLIF(TRIM(to_jsonb(u)->>'name'), ''),
        NULLIF(TRIM(CONCAT(COALESCE(to_jsonb(u)->>'first_name', ''), ' ', COALESCE(to_jsonb(u)->>'last_name', ''))), ''),
        NULLIF(TRIM(to_jsonb(u)->>'email'), '')
      ) AS "displayName"
      FROM users u
      WHERE u.id = ${userId} AND u.tenant_id = ${tenantId}
      LIMIT 1;
    `);
    const row = (((uRes as any).rows || uRes || []) as any[])[0];
    if (row?.displayName) return String(row.displayName);
  } catch {
    // Fall back cleanly if users table schema differs
  }
  return `User #${userId}`;
}

function normalizeDateRange(startDate?: any, endDate?: any) {
  // Default to current East Africa Time (UTC+3) month-to-date
  const nowEat = new Date(Date.now() + 3 * 60 * 60 * 1000);
  const defaultEnd = nowEat.toISOString().slice(0, 10);
  const defaultStart = `${defaultEnd.slice(0, 8)}01`;

  const start =
    startDate && /^\d{4}-\d{2}-\d{2}$/.test(String(startDate))
      ? String(startDate)
      : defaultStart;
  const end =
    endDate && /^\d{4}-\d{2}-\d{2}$/.test(String(endDate))
      ? String(endDate)
      : defaultEnd;

  return start <= end ? { start, end } : { start: end, end: start };
}

async function validateTenantBranch(
  tenantId: number,
  rawBranchId: any
): Promise<number | null> {
  if (
    rawBranchId === undefined ||
    rawBranchId === null ||
    rawBranchId === '' ||
    String(rawBranchId).toUpperCase() === 'ALL'
  ) {
    return null;
  }

  const parsed = Number(rawBranchId);
  if (isNaN(parsed) || parsed <= 0) return null;

  const bRes = await db.execute(sql`
    SELECT id FROM branches
    WHERE id = ${parsed} AND tenant_id = ${tenantId}
    LIMIT 1;
  `);
  const row = (((bRes as any).rows || bRes || []) as any[])[0];
  if (!row) {
    throw Object.assign(new Error('Unauthorized branch filter for this pharmacy tenant.'), {
      statusCode: 403,
    });
  }
  return Number(row.id);
}

export async function getSalesAnalyticsOverview(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    const { start, end } = normalizeDateRange(req.query.startDate, req.query.endDate);
    const branchId = await validateTenantBranch(tenantId, req.query.branchId);
    const isSingleDay = start === end;

    // 1. Load real tenant branches for the branch selector
    let branches: any[] = [];
    try {
      const bRes = await db.execute(sql`
        SELECT
          b.id,
          COALESCE(
            NULLIF(TRIM(to_jsonb(b)->>'branch_name'), ''),
            NULLIF(TRIM(to_jsonb(b)->>'name'), ''),
            'Branch #' || b.id::text
          ) AS "name"
        FROM branches b
        WHERE b.tenant_id = ${tenantId}
        ORDER BY b.id ASC;
      `);
      branches = (((bRes as any).rows || bRes || []) as any[]).map((b: any) => ({
        id: Number(b.id),
        name: String(b.name),
      }));
    } catch {
      branches = [];
    }

    // 2. Top-level Sales KPIs (strictly tenant-scoped)
    const kpiRes = await db.execute(sql`
      SELECT
        COUNT(*) FILTER (
          WHERE LOWER(COALESCE(to_jsonb(s)->>'status', 'completed')) NOT IN ('void', 'voided', 'cancelled', 'draft')
        )::int AS "salesCount",
        COUNT(*) FILTER (
          WHERE LOWER(COALESCE(to_jsonb(s)->>'status', 'completed')) IN ('void', 'voided', 'cancelled')
        )::int AS "voidedCount",
        COALESCE(SUM(
          CASE
            WHEN LOWER(COALESCE(to_jsonb(s)->>'status', 'completed')) NOT IN ('void', 'voided', 'cancelled', 'draft')
            THEN COALESCE((to_jsonb(s)->>'total')::numeric, (to_jsonb(s)->>'total_amount')::numeric, (to_jsonb(s)->>'grand_total')::numeric, 0)
            ELSE 0
          END
        ), 0) AS "grossSales",
        COALESCE(SUM(
          CASE
            WHEN LOWER(COALESCE(to_jsonb(s)->>'status', 'completed')) NOT IN ('void', 'voided', 'cancelled', 'draft')
            THEN COALESCE((to_jsonb(s)->>'discount')::numeric, (to_jsonb(s)->>'discount_amount')::numeric, 0)
            ELSE 0
          END
        ), 0) AS "totalDiscount",
        COALESCE(SUM(
          CASE
            WHEN LOWER(COALESCE(to_jsonb(s)->>'status', 'completed')) NOT IN ('void', 'voided', 'cancelled', 'draft')
            THEN COALESCE((to_jsonb(s)->>'tax')::numeric, (to_jsonb(s)->>'tax_amount')::numeric, (to_jsonb(s)->>'vat_amount')::numeric, 0)
            ELSE 0
          END
        ), 0) AS "totalTax"
      FROM sales s
      WHERE s.tenant_id = ${tenantId}
        AND s.created_at >= ${start}::date
        AND s.created_at < (${end}::date + INTERVAL '1 day')
        AND (${branchId}::int IS NULL OR s.branch_id = ${branchId}::int);
    `);
    const kpiRow = (((kpiRes as any).rows || kpiRes || []) as any[])[0] || {};

    const salesCount = Number(kpiRow.salesCount || 0);
    const voidedCount = Number(kpiRow.voidedCount || 0);
    const grossSales = Number(kpiRow.grossSales || 0);
    const totalDiscount = Number(kpiRow.totalDiscount || 0);
    const totalTax = Number(kpiRow.totalTax || 0);

    // Pull customer refunds from treasury_refunds (if initialized) for accurate net reconciliation
    let refundsTotal = 0;
    let refundsCount = 0;
    try {
      const refRes = await db.execute(sql`
        SELECT
          COUNT(*)::int AS "refundCount",
          COALESCE(SUM(tr.amount), 0) AS "refundTotal"
        FROM treasury_refunds tr
        WHERE tr.tenant_id = ${tenantId}
          AND tr.refund_flow = 'AR_CUSTOMER_REFUND'
          AND tr.created_at >= ${start}::date
          AND tr.created_at < (${end}::date + INTERVAL '1 day')
          AND (${branchId}::int IS NULL OR tr.branch_id = ${branchId}::int);
      `);
      const rRow = (((refRes as any).rows || refRes || []) as any[])[0];
      refundsCount = Number(rRow?.refundCount || 0);
      refundsTotal = Number(rRow?.refundTotal || 0);
    } catch {
      // treasury_refunds may not exist yet for new tenant
    }

    const netSalesExclTax = Math.max(0, Number((grossSales - totalTax).toFixed(2)));
    const avgBasketValue = salesCount > 0 ? Number((grossSales / salesCount).toFixed(2)) : 0;

    // 3. Medicines Dispensed KPI (total units & distinct medicines sold)
    let totalUnitsDispensed = 0;
    let distinctMedicinesSold = 0;
    try {
      const unitsRes = await db.execute(sql`
        SELECT
          COALESCE(SUM(si.quantity), 0) AS "totalUnits",
          COUNT(DISTINCT si.medicine_id)::int AS "uniqueMedicines"
        FROM sale_items si
        INNER JOIN sales s ON si.sale_id = s.id
        WHERE s.tenant_id = ${tenantId}
          AND s.created_at >= ${start}::date
          AND s.created_at < (${end}::date + INTERVAL '1 day')
          AND LOWER(COALESCE(to_jsonb(s)->>'status', 'completed')) NOT IN ('void', 'voided', 'cancelled', 'draft')
          AND (${branchId}::int IS NULL OR s.branch_id = ${branchId}::int);
      `);
      const uRow = (((unitsRes as any).rows || unitsRes || []) as any[])[0];
      totalUnitsDispensed = Number(uRow?.totalUnits || 0);
      distinctMedicinesSold = Number(uRow?.uniqueMedicines || 0);
    } catch {
      totalUnitsDispensed = 0;
      distinctMedicinesSold = 0;
    }

    // 4. Periodic Revenue Timeline & Chart Buckets (hourly for single-day, daily for multi-day)
    const timelineRes = isSingleDay
      ? await db.execute(sql`
          SELECT
            TO_CHAR(DATE_TRUNC('hour', s.created_at), 'HH24:00') AS "period",
            COUNT(*)::int AS "orderVolume",
            COALESCE(SUM(
              COALESCE((to_jsonb(s)->>'total')::numeric, (to_jsonb(s)->>'total_amount')::numeric, (to_jsonb(s)->>'grand_total')::numeric, 0)
              - COALESCE((to_jsonb(s)->>'tax')::numeric, (to_jsonb(s)->>'tax_amount')::numeric, (to_jsonb(s)->>'vat_amount')::numeric, 0)
            ), 0) AS "netSales",
            COALESCE(SUM(
              COALESCE((to_jsonb(s)->>'tax')::numeric, (to_jsonb(s)->>'tax_amount')::numeric, (to_jsonb(s)->>'vat_amount')::numeric, 0)
            ), 0) AS "statutoryTax",
            COALESCE(SUM(
              COALESCE((to_jsonb(s)->>'total')::numeric, (to_jsonb(s)->>'total_amount')::numeric, (to_jsonb(s)->>'grand_total')::numeric, 0)
            ), 0) AS "grossCollections"
          FROM sales s
          WHERE s.tenant_id = ${tenantId}
            AND s.created_at >= ${start}::date
            AND s.created_at < (${end}::date + INTERVAL '1 day')
            AND LOWER(COALESCE(to_jsonb(s)->>'status', 'completed')) NOT IN ('void', 'voided', 'cancelled', 'draft')
            AND (${branchId}::int IS NULL OR s.branch_id = ${branchId}::int)
          GROUP BY DATE_TRUNC('hour', s.created_at)
          ORDER BY DATE_TRUNC('hour', s.created_at) ASC;
        `)
      : await db.execute(sql`
          SELECT
            TO_CHAR(DATE(s.created_at), 'YYYY-MM-DD') AS "period",
            COUNT(*)::int AS "orderVolume",
            COALESCE(SUM(
              COALESCE((to_jsonb(s)->>'total')::numeric, (to_jsonb(s)->>'total_amount')::numeric, (to_jsonb(s)->>'grand_total')::numeric, 0)
              - COALESCE((to_jsonb(s)->>'tax')::numeric, (to_jsonb(s)->>'tax_amount')::numeric, (to_jsonb(s)->>'vat_amount')::numeric, 0)
            ), 0) AS "netSales",
            COALESCE(SUM(
              COALESCE((to_jsonb(s)->>'tax')::numeric, (to_jsonb(s)->>'tax_amount')::numeric, (to_jsonb(s)->>'vat_amount')::numeric, 0)
            ), 0) AS "statutoryTax",
            COALESCE(SUM(
              COALESCE((to_jsonb(s)->>'total')::numeric, (to_jsonb(s)->>'total_amount')::numeric, (to_jsonb(s)->>'grand_total')::numeric, 0)
            ), 0) AS "grossCollections"
          FROM sales s
          WHERE s.tenant_id = ${tenantId}
            AND s.created_at >= ${start}::date
            AND s.created_at < (${end}::date + INTERVAL '1 day')
            AND LOWER(COALESCE(to_jsonb(s)->>'status', 'completed')) NOT IN ('void', 'voided', 'cancelled', 'draft')
            AND (${branchId}::int IS NULL OR s.branch_id = ${branchId}::int)
          GROUP BY DATE(s.created_at)
          ORDER BY DATE(s.created_at) ASC;
        `);

    const timeline = (((timelineRes as any).rows || timelineRes || []) as any[]).map((row: any) => ({
      period: String(row.period),
      orderVolume: Number(row.orderVolume || 0),
      netSales: Number(row.netSales || 0),
      statutoryTax: Number(row.statutoryTax || 0),
      grossCollections: Number(row.grossCollections || 0),
    }));

    // 5. Top Pharmacy Branches by Sales
    let topBranches: any[] = [];
    try {
      const brSalesRes = await db.execute(sql`
        SELECT
          s.branch_id AS "branchId",
          COALESCE(
            NULLIF(TRIM(to_jsonb(b)->>'branch_name'), ''),
            NULLIF(TRIM(to_jsonb(b)->>'name'), ''),
            CASE WHEN s.branch_id IS NOT NULL THEN 'Branch #' || s.branch_id::text ELSE 'Main Dispensary' END
          ) AS "branchName",
          COUNT(*)::int AS "salesCount",
          COALESCE(SUM(
            COALESCE((to_jsonb(s)->>'total')::numeric, (to_jsonb(s)->>'total_amount')::numeric, (to_jsonb(s)->>'grand_total')::numeric, 0)
          ), 0) AS "totalRevenue"
        FROM sales s
        LEFT JOIN branches b ON s.branch_id = b.id AND b.tenant_id = ${tenantId}
        WHERE s.tenant_id = ${tenantId}
          AND s.created_at >= ${start}::date
          AND s.created_at < (${end}::date + INTERVAL '1 day')
          AND LOWER(COALESCE(to_jsonb(s)->>'status', 'completed')) NOT IN ('void', 'voided', 'cancelled', 'draft')
          AND (${branchId}::int IS NULL OR s.branch_id = ${branchId}::int)
        GROUP BY s.branch_id, to_jsonb(b)->>'branch_name', to_jsonb(b)->>'name'
        ORDER BY "totalRevenue" DESC
        LIMIT 10;
      `);
      topBranches = (((brSalesRes as any).rows || brSalesRes || []) as any[]).map((b: any) => ({
        branchId: b.branchId ? Number(b.branchId) : null,
        branchName: String(b.branchName),
        salesCount: Number(b.salesCount || 0),
        totalRevenue: Number(b.totalRevenue || 0),
      }));
    } catch {
      topBranches = [];
    }

    // 6. Sales by Payment Method (strictly via payments INNER JOIN sales on tenant_id)
    let paymentMethods: any[] = [];
    try {
      const pmRes = await db.execute(sql`
        SELECT
          COALESCE(NULLIF(TRIM(p.payment_method), ''), 'Unspecified') AS "method",
          COUNT(*)::int AS "transactionCount",
          COALESCE(SUM(p.amount), 0) AS "totalAmount"
        FROM payments p
        INNER JOIN sales s ON p.sale_id = s.id
        WHERE s.tenant_id = ${tenantId}
          AND s.created_at >= ${start}::date
          AND s.created_at < (${end}::date + INTERVAL '1 day')
          AND LOWER(COALESCE(p.status, 'completed')) NOT IN ('failed', 'cancelled', 'void')
          AND LOWER(COALESCE(to_jsonb(s)->>'status', 'completed')) NOT IN ('void', 'voided', 'cancelled', 'draft')
          AND (${branchId}::int IS NULL OR s.branch_id = ${branchId}::int)
        GROUP BY COALESCE(NULLIF(TRIM(p.payment_method), ''), 'Unspecified')
        ORDER BY "totalAmount" DESC;
      `);
      const rawPm: any[] = ((pmRes as any).rows || pmRes || []) as any[];
      const pmSum = rawPm.reduce((acc: number, r: any) => acc + Number(r.totalAmount || 0), 0);
      paymentMethods = rawPm.map((r: any) => {
        const amt = Number(r.totalAmount || 0);
        return {
          method: String(r.method),
          transactionCount: Number(r.transactionCount || 0),
          totalAmount: amt,
          percentage: pmSum > 0 ? Number(((amt / pmSum) * 100).toFixed(1)) : 0,
        };
      });
    } catch {
      paymentMethods = [];
    }

    // 7. Sales by Medicine Category (tries medicine_categories relation, falls back cleanly to medicine columns)
    let categoryBreakdown: any[] = [];
    try {
      const catRes = await db.execute(sql`
        SELECT
          COALESCE(
            NULLIF(TRIM(to_jsonb(mc)->>'category_name'), ''),
            NULLIF(TRIM(to_jsonb(mc)->>'name'), ''),
            NULLIF(TRIM(to_jsonb(m)->>'category'), ''),
            NULLIF(TRIM(to_jsonb(m)->>'therapeutic_class'), ''),
            NULLIF(TRIM(to_jsonb(m)->>'dosage_form'), ''),
            'Uncategorized'
          ) AS "categoryName",
          COALESCE(SUM(si.quantity), 0) AS "unitsSold",
          COALESCE(SUM(si.subtotal), 0) AS "totalRevenue"
        FROM sale_items si
        INNER JOIN sales s ON si.sale_id = s.id
        LEFT JOIN medicines m ON si.medicine_id = m.id AND m.tenant_id = ${tenantId}
        LEFT JOIN medicine_categories mc
          ON NULLIF(to_jsonb(m)->>'category_id', '')::int = mc.id
        WHERE s.tenant_id = ${tenantId}
          AND s.created_at >= ${start}::date
          AND s.created_at < (${end}::date + INTERVAL '1 day')
          AND LOWER(COALESCE(to_jsonb(s)->>'status', 'completed')) NOT IN ('void', 'voided', 'cancelled', 'draft')
          AND (${branchId}::int IS NULL OR s.branch_id = ${branchId}::int)
        GROUP BY 1
        ORDER BY "totalRevenue" DESC
        LIMIT 8;
      `);
      categoryBreakdown = (((catRes as any).rows || catRes || []) as any[]).map((c: any) => ({
        categoryName: String(c.categoryName),
        unitsSold: Number(c.unitsSold || 0),
        totalRevenue: Number(c.totalRevenue || 0),
      }));
    } catch {
      try {
        const fallbackCatRes = await db.execute(sql`
          SELECT
            COALESCE(
              NULLIF(TRIM(to_jsonb(m)->>'category'), ''),
              NULLIF(TRIM(to_jsonb(m)->>'therapeutic_class'), ''),
              NULLIF(TRIM(to_jsonb(m)->>'dosage_form'), ''),
              'Uncategorized'
            ) AS "categoryName",
            COALESCE(SUM(si.quantity), 0) AS "unitsSold",
            COALESCE(SUM(si.subtotal), 0) AS "totalRevenue"
          FROM sale_items si
          INNER JOIN sales s ON si.sale_id = s.id
          LEFT JOIN medicines m ON si.medicine_id = m.id AND m.tenant_id = ${tenantId}
          WHERE s.tenant_id = ${tenantId}
            AND s.created_at >= ${start}::date
            AND s.created_at < (${end}::date + INTERVAL '1 day')
            AND LOWER(COALESCE(to_jsonb(s)->>'status', 'completed')) NOT IN ('void', 'voided', 'cancelled', 'draft')
            AND (${branchId}::int IS NULL OR s.branch_id = ${branchId}::int)
          GROUP BY 1
          ORDER BY "totalRevenue" DESC
          LIMIT 8;
        `);
        categoryBreakdown = (((fallbackCatRes as any).rows || fallbackCatRes || []) as any[]).map(
          (c: any) => ({
            categoryName: String(c.categoryName),
            unitsSold: Number(c.unitsSold || 0),
            totalRevenue: Number(c.totalRevenue || 0),
          })
        );
      } catch {
        categoryBreakdown = [];
      }
    }

    // 8. Top Medicine Sales Velocity (best-selling medicines by revenue & physical units)
    let topMedicines: any[] = [];
    try {
      const topMedRes = await db.execute(sql`
        SELECT
          si.medicine_id AS "medicineId",
          COALESCE(
            NULLIF(TRIM(to_jsonb(m)->>'medicine_name'), ''),
            NULLIF(TRIM(to_jsonb(m)->>'name'), ''),
            'Medicine #' || si.medicine_id::text
          ) AS "itemName",
          NULLIF(TRIM(to_jsonb(m)->>'sku'), '') AS "sku",
          NULLIF(TRIM(to_jsonb(m)->>'strength'), '') AS "strength",
          NULLIF(TRIM(to_jsonb(m)->>'dosage_form'), '') AS "dosageForm",
          COALESCE(SUM(si.quantity), 0) AS "unitsSold",
          COALESCE(SUM(si.subtotal), 0) AS "grossRevenue"
        FROM sale_items si
        INNER JOIN sales s ON si.sale_id = s.id
        LEFT JOIN medicines m ON si.medicine_id = m.id AND m.tenant_id = ${tenantId}
        WHERE s.tenant_id = ${tenantId}
          AND s.created_at >= ${start}::date
          AND s.created_at < (${end}::date + INTERVAL '1 day')
          AND LOWER(COALESCE(to_jsonb(s)->>'status', 'completed')) NOT IN ('void', 'voided', 'cancelled', 'draft')
          AND (${branchId}::int IS NULL OR s.branch_id = ${branchId}::int)
        GROUP BY
          si.medicine_id,
          to_jsonb(m)->>'medicine_name',
          to_jsonb(m)->>'name',
          to_jsonb(m)->>'sku',
          to_jsonb(m)->>'strength',
          to_jsonb(m)->>'dosage_form'
        ORDER BY "grossRevenue" DESC, "unitsSold" DESC
        LIMIT 25;
      `);
      topMedicines = (((topMedRes as any).rows || topMedRes || []) as any[]).map((m: any) => ({
        medicineId: Number(m.medicineId),
        itemName: String(m.itemName),
        sku: m.sku || null,
        strength: m.strength || null,
        dosageForm: m.dosageForm || null,
        unitsSold: Number(m.unitsSold || 0),
        grossRevenue: Number(m.grossRevenue || 0),
      }));
    } catch {
      topMedicines = [];
    }

    return res.status(200).json({
      range: {
        startDate: start,
        endDate: end,
        granularity: isSingleDay ? 'HOURLY' : 'DAILY',
        branchId,
      },
      branches,
      kpis: {
        grossSales,
        netSalesExclTax,
        totalTax,
        totalDiscount,
        voidedCount,
        refundsCount,
        refundsTotal,
        salesCount,
        avgBasketValue,
        totalUnitsDispensed,
        distinctMedicinesSold,
      },
      timeline,
      topBranches,
      paymentMethods,
      categoryBreakdown,
      topMedicines,
    });
  } catch (error: any) {
    console.error('SALES ANALYTICS OVERVIEW ERROR:', error);
    const status = error.statusCode || 500;
    return res.status(status).json({
      error: error.message || 'Failed to compute pharmacy sales analytics.',
    });
  }
}

// Bidirectional Audit Sync: log exports from /dashboard/analytics/sales into report_executions
export async function logSalesAnalyticsExport(req: Request, res: Response) {
  try {
    const { tenantId, userId, tokenName } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    const { reportName, rowCount, startDate, endDate, branchId } = req.body;
    const validBranchId = await validateTenantBranch(tenantId, branchId);
    const { start, end } = normalizeDateRange(startDate, endDate);
    const operatorName = await resolveOperatorName(tenantId, userId, tokenName);
    const rowsNum = Math.max(0, Number(rowCount || 0));
    const execId = `EXP-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;

    // Ensure report_executions exists before inserting audit trail
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS report_executions (
        id SERIAL PRIMARY KEY,
        tenant_id INTEGER NOT NULL,
        execution_id VARCHAR(64) NOT NULL,
        report_key VARCHAR(100) NOT NULL,
        template_id INTEGER,
        report_name VARCHAR(200) NOT NULL,
        category VARCHAR(80) NOT NULL,
        operator_user_id INTEGER,
        operator_name VARCHAR(255) NOT NULL,
        branch_id INTEGER,
        start_date DATE,
        end_date DATE,
        export_format VARCHAR(16) NOT NULL DEFAULT 'CSV',
        row_count INTEGER NOT NULL DEFAULT 0,
        exported_rows INTEGER NOT NULL DEFAULT 0,
        exported_at TIMESTAMP,
        duration_ms INTEGER NOT NULL DEFAULT 0,
        status VARCHAR(32) NOT NULL DEFAULT 'COMPLETED',
        error_message TEXT,
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);

    await db.execute(sql`
      INSERT INTO report_executions (
        tenant_id,
        execution_id,
        report_key,
        report_name,
        category,
        operator_user_id,
        operator_name,
        branch_id,
        start_date,
        end_date,
        export_format,
        row_count,
        exported_rows,
        exported_at,
        duration_ms,
        status
      )
      VALUES (
        ${tenantId},
        ${execId},
        'sales-analytics-overview',
        ${String(reportName || 'Pharmacy Sales Overview Export').slice(0, 200)},
        'Sales & Revenue',
        ${userId},
        ${operatorName},
        ${validBranchId},
        ${start}::date,
        ${end}::date,
        'CSV',
        ${rowsNum},
        ${rowsNum},
        NOW(),
        1,
        'COMPLETED'
      );
    `);

    return res.status(201).json({ success: true, executionId: execId });
  } catch (error: any) {
    console.error('SALES ANALYTICS EXPORT AUDIT ERROR:', error);
    return res.status(500).json({ error: 'Failed to log analytics export.' });
  }
}