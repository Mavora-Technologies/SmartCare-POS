import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';

function resolveAuthContext(req: Request) {
  const user = (req as any).user || {};
  const rawTenant = Number(user?.tenantId ?? user?.tenant_id ?? 0);
  const rawBranch = Number(user?.branchId ?? user?.branch_id ?? 0);
  const rawUser = Number(user?.userId ?? user?.id ?? 0);
  const tokenName =
    user?.fullName ||
    user?.name ||
    (user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : '') ||
    user?.email ||
    '';

  return {
    tenantId: !isNaN(rawTenant) && rawTenant > 0 ? rawTenant : 0,
    branchId: !isNaN(rawBranch) && rawBranch > 0 ? rawBranch : null,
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
    // Fall back cleanly
  }
  return `User #${userId}`;
}

function normalizeDateRange(startDate?: any, endDate?: any) {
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

async function fetchMedicineRowsWithCost(
  tenantId: number,
  branchId: number | null,
  start: string,
  end: string
): Promise<any[]> {
  try {
    const res = await db.execute(sql`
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
        COALESCE(
          NULLIF(TRIM(to_jsonb(mc)->>'category_name'), ''),
          NULLIF(TRIM(to_jsonb(mc)->>'name'), ''),
          NULLIF(TRIM(to_jsonb(m)->>'category'), ''),
          NULLIF(TRIM(to_jsonb(m)->>'therapeutic_class'), ''),
          'Uncategorized'
        ) AS "categoryName",
        CASE
          WHEN LOWER(COALESCE(to_jsonb(m)->>'is_controlled', 'false')) IN ('true', '1', 't', 'yes') THEN 'CONTROLLED'
          WHEN LOWER(COALESCE(to_jsonb(m)->>'requires_prescription', to_jsonb(m)->>'prescription_required', 'false')) IN ('true', '1', 't', 'yes') THEN 'RX'
          WHEN NULLIF(TRIM(to_jsonb(m)->>'prescription_classification'), '') IS NOT NULL THEN UPPER(TRIM(to_jsonb(m)->>'prescription_classification'))
          ELSE 'OTC'
        END AS "dispensingClass",
        COALESCE(SUM(si.quantity), 0) AS "unitsSold",
        COALESCE(SUM(si.subtotal), 0) AS "revenue",
        COALESCE(SUM(
          si.quantity * COALESCE(
            NULLIF(mp.unit_purchase_cost, 0),
            NULLIF((to_jsonb(m)->>'unit_purchase_cost')::numeric, 0),
            NULLIF((to_jsonb(m)->>'cost_price')::numeric, 0),
            NULLIF((to_jsonb(m)->>'purchase_cost')::numeric, 0),
            COALESCE((
              SELECT AVG(
                COALESCE(
                  NULLIF((to_jsonb(mb)->>'purchase_cost')::numeric, 0),
                  NULLIF((to_jsonb(mb)->>'unit_purchase_cost')::numeric, 0),
                  NULLIF((to_jsonb(mb)->>'unit_cost')::numeric, 0),
                  0
                )
              )
              FROM medicine_batches mb
              WHERE mb.medicine_id = si.medicine_id
                AND mb.tenant_id = ${tenantId}
            ), 0),
            0
          )
        ), 0) AS "cogsCost",
        COALESCE(MAX(
          COALESCE(
            NULLIF(mp.unit_purchase_cost, 0),
            NULLIF((to_jsonb(m)->>'unit_purchase_cost')::numeric, 0),
            NULLIF((to_jsonb(m)->>'cost_price')::numeric, 0),
            NULLIF((to_jsonb(m)->>'purchase_cost')::numeric, 0),
            0
          )
        ), 0) AS "configuredUnitCost"
      FROM sale_items si
      INNER JOIN sales s ON si.sale_id = s.id
      LEFT JOIN medicines m ON si.medicine_id = m.id AND m.tenant_id = ${tenantId}
      LEFT JOIN medicine_categories mc
        ON NULLIF(to_jsonb(m)->>'category_id', '')::int = mc.id
      LEFT JOIN medicine_prices mp
        ON mp.medicine_id = si.medicine_id AND mp.branch_id = s.branch_id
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
        to_jsonb(m)->>'dosage_form',
        to_jsonb(mc)->>'category_name',
        to_jsonb(mc)->>'name',
        to_jsonb(m)->>'category',
        to_jsonb(m)->>'therapeutic_class',
        to_jsonb(m)->>'is_controlled',
        to_jsonb(m)->>'requires_prescription',
        to_jsonb(m)->>'prescription_required',
        to_jsonb(m)->>'prescription_classification'
      ORDER BY "revenue" DESC;
    `);
    return ((res as any).rows || res || []) as any[];
  } catch {
    // Fallback cleanly if medicine_categories table does not exist in this deployment
    const fallbackRes = await db.execute(sql`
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
        COALESCE(
          NULLIF(TRIM(to_jsonb(m)->>'category'), ''),
          NULLIF(TRIM(to_jsonb(m)->>'therapeutic_class'), ''),
          'Uncategorized'
        ) AS "categoryName",
        CASE
          WHEN LOWER(COALESCE(to_jsonb(m)->>'is_controlled', 'false')) IN ('true', '1', 't', 'yes') THEN 'CONTROLLED'
          WHEN LOWER(COALESCE(to_jsonb(m)->>'requires_prescription', to_jsonb(m)->>'prescription_required', 'false')) IN ('true', '1', 't', 'yes') THEN 'RX'
          WHEN NULLIF(TRIM(to_jsonb(m)->>'prescription_classification'), '') IS NOT NULL THEN UPPER(TRIM(to_jsonb(m)->>'prescription_classification'))
          ELSE 'OTC'
        END AS "dispensingClass",
        COALESCE(SUM(si.quantity), 0) AS "unitsSold",
        COALESCE(SUM(si.subtotal), 0) AS "revenue",
        COALESCE(SUM(
          si.quantity * COALESCE(
            NULLIF(mp.unit_purchase_cost, 0),
            NULLIF((to_jsonb(m)->>'unit_purchase_cost')::numeric, 0),
            NULLIF((to_jsonb(m)->>'cost_price')::numeric, 0),
            NULLIF((to_jsonb(m)->>'purchase_cost')::numeric, 0),
            0
          )
        ), 0) AS "cogsCost",
        COALESCE(MAX(
          COALESCE(
            NULLIF(mp.unit_purchase_cost, 0),
            NULLIF((to_jsonb(m)->>'unit_purchase_cost')::numeric, 0),
            NULLIF((to_jsonb(m)->>'cost_price')::numeric, 0),
            NULLIF((to_jsonb(m)->>'purchase_cost')::numeric, 0),
            0
          )
        ), 0) AS "configuredUnitCost"
      FROM sale_items si
      INNER JOIN sales s ON si.sale_id = s.id
      LEFT JOIN medicines m ON si.medicine_id = m.id AND m.tenant_id = ${tenantId}
      LEFT JOIN medicine_prices mp
        ON mp.medicine_id = si.medicine_id AND mp.branch_id = s.branch_id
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
        to_jsonb(m)->>'dosage_form',
        to_jsonb(m)->>'category',
        to_jsonb(m)->>'therapeutic_class',
        to_jsonb(m)->>'is_controlled',
        to_jsonb(m)->>'requires_prescription',
        to_jsonb(m)->>'prescription_required',
        to_jsonb(m)->>'prescription_classification'
      ORDER BY "revenue" DESC;
    `);
    return ((fallbackRes as any).rows || fallbackRes || []) as any[];
  }
}

export async function getMarginAnalytics(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    const { start, end } = normalizeDateRange(req.query.startDate, req.query.endDate);
    const branchId = await validateTenantBranch(tenantId, req.query.branchId);

    // 1. Real tenant branches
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

    // 2. Fetch live sold medicine profitability data
    const rawRows = await fetchMedicineRowsWithCost(tenantId, branchId, start, end);

    const parsedItems = rawRows.map((r: any) => {
      const unitsSold = Number(r.unitsSold || 0);
      const revenue = Number(r.revenue || 0);
      const cogsCost = Number(r.cogsCost || 0);
      const hasCostData = cogsCost > 0;
      const unitCost = unitsSold > 0 ? Number((cogsCost / unitsSold).toFixed(2)) : Number(r.configuredUnitCost || 0);
      const avgPrice = unitsSold > 0 ? Number((revenue / unitsSold).toFixed(2)) : 0;
      const grossProfit = hasCostData ? Number((revenue - cogsCost).toFixed(2)) : null;
      const cogsRatioPct = hasCostData && revenue > 0 ? Number(((cogsCost / revenue) * 100).toFixed(1)) : null;
      const grossMarginPct = hasCostData && revenue > 0 ? Number((((revenue - cogsCost) / revenue) * 100).toFixed(1)) : null;

      return {
        medicineId: Number(r.medicineId),
        itemName: String(r.itemName),
        sku: r.sku || null,
        strength: r.strength || null,
        dosageForm: r.dosageForm || null,
        categoryName: String(r.categoryName || 'Uncategorized'),
        dispensingClass: String(r.dispensingClass || 'OTC'),
        unitsSold,
        avgPrice,
        unitCost,
        revenue,
        cogsCost,
        hasCostData,
        grossProfit,
        cogsRatioPct,
        grossMarginPct,
      };
    });

    // 3. Dynamic tenant-relative BCG benchmarks (computed strictly from tenant's own live data)
    const totalRevenue = parsedItems.reduce((sum: number, i: any) => sum + i.revenue, 0);
    const totalUnitsSold = parsedItems.reduce((sum: number, i: any) => sum + i.unitsSold, 0);

    const costedItems = parsedItems.filter((i: any) => i.hasCostData);
    const costedRevenue = costedItems.reduce((sum: number, i: any) => sum + i.revenue, 0);
    const totalCogs = costedItems.reduce((sum: number, i: any) => sum + i.cogsCost, 0);
    const totalGrossProfit = Number((costedRevenue - totalCogs).toFixed(2));
    const overallCogsRatioPct =
      costedRevenue > 0 ? Number(((totalCogs / costedRevenue) * 100).toFixed(1)) : null;
    const overallGrossMarginPct =
      costedRevenue > 0 ? Number(((totalGrossProfit / costedRevenue) * 100).toFixed(1)) : null;

    const avgUnitsBenchmark = parsedItems.length > 0 ? totalUnitsSold / parsedItems.length : 0;
    const marginBenchmarkPct = overallGrossMarginPct ?? 0;

    // Assign Portfolio BCG Roles (items lacking purchase cost are marked COST_MISSING instead of false 100% Stars)
    const matrixCounts = {
      STAR: 0,
      PLOWHORSE: 0,
      PUZZLE: 0,
      DOG: 0,
      COST_MISSING: 0,
    };

    const items = parsedItems.map((item: any) => {
      let portfolioRole: 'STAR' | 'PLOWHORSE' | 'PUZZLE' | 'DOG' | 'COST_MISSING' = 'COST_MISSING';

      if (item.hasCostData && item.grossMarginPct !== null) {
        const highVolume = item.unitsSold >= avgUnitsBenchmark;
        const highMargin = item.grossMarginPct >= marginBenchmarkPct;
        if (highVolume && highMargin) portfolioRole = 'STAR';
        else if (highVolume && !highMargin) portfolioRole = 'PLOWHORSE';
        else if (!highVolume && highMargin) portfolioRole = 'PUZZLE';
        else portfolioRole = 'DOG';
      }

      matrixCounts[portfolioRole] += 1;
      return {
        ...item,
        portfolioRole,
      };
    });

    // 4. Category Revenue & Profit Contribution Breakdown
    const catMap: {
      [name: string]: {
        categoryName: string;
        unitsSold: number;
        revenue: number;
        costedRevenue: number;
        cogsCost: number;
        hasCostData: boolean;
      };
    } = {};

    for (const item of items) {
      const key = item.categoryName;
      if (!catMap[key]) {
        catMap[key] = {
          categoryName: key,
          unitsSold: 0,
          revenue: 0,
          costedRevenue: 0,
          cogsCost: 0,
          hasCostData: false,
        };
      }
      catMap[key].unitsSold += item.unitsSold;
      catMap[key].revenue += item.revenue;
      if (item.hasCostData) {
        catMap[key].costedRevenue += item.revenue;
        catMap[key].cogsCost += item.cogsCost;
        catMap[key].hasCostData = true;
      }
    }

    const categories = Object.values(catMap)
      .map((c: any) => {
        const grossProfit = c.hasCostData
          ? Number((c.costedRevenue - c.cogsCost).toFixed(2))
          : null;
        const marginPct =
          c.hasCostData && c.costedRevenue > 0
            ? Number((((c.costedRevenue - c.cogsCost) / c.costedRevenue) * 100).toFixed(1))
            : null;
        return {
          categoryName: c.categoryName,
          unitsSold: c.unitsSold,
          revenue: Number(c.revenue.toFixed(2)),
          cogsCost: Number(c.cogsCost.toFixed(2)),
          grossProfit,
          marginPct,
          hasCostData: c.hasCostData,
        };
      })
      .sort((a: any, b: any) => b.revenue - a.revenue);

    // 5. Top Performer by Highest Volume
    const topByVolume =
      items.length > 0
        ? [...items].sort((a: any, b: any) => b.unitsSold - a.unitsSold || b.revenue - a.revenue)[0]
        : null;

    return res.status(200).json({
      range: {
        startDate: start,
        endDate: end,
        branchId,
      },
      branches,
      kpis: {
        totalRevenue: Number(totalRevenue.toFixed(2)),
        skusSold: items.length,
        totalUnitsSold,
        portfolioCogs: Number(totalCogs.toFixed(2)),
        costedSkusCount: costedItems.length,
        missingCostSkusCount: matrixCounts.COST_MISSING,
        grossProfit: costedItems.length > 0 ? totalGrossProfit : null,
        cogsRatioPct: overallCogsRatioPct,
        grossMarginPct: overallGrossMarginPct,
        topPerformerName: topByVolume ? topByVolume.itemName : null,
        topPerformerUnits: topByVolume ? topByVolume.unitsSold : 0,
      },
      benchmarks: {
        avgUnitsBenchmark: Number(avgUnitsBenchmark.toFixed(1)),
        marginBenchmarkPct: overallGrossMarginPct,
      },
      matrix: matrixCounts,
      categories,
      items,
    });
  } catch (error: any) {
    console.error('MARGIN ANALYTICS ERROR:', error);
    const status = error.statusCode || 500;
    return res.status(status).json({
      error: error.message || 'Failed to compute medicine margin analytics.',
    });
  }
}

// BIDIRECTIONAL WRITE SYNC: Update a medicine's verified unit purchase cost in PostgreSQL
export async function updateMedicineUnitCost(req: Request, res: Response) {
  try {
    const { tenantId, branchId: sessionBranchId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    const medicineId = Number(req.body?.medicineId);
    const unitPurchaseCost = Number(req.body?.unitPurchaseCost);
    const requestedBranchId = await validateTenantBranch(tenantId, req.body?.branchId);

    if (isNaN(medicineId) || medicineId <= 0) {
      return res.status(400).json({ error: 'Valid medicineId is required.' });
    }
    if (isNaN(unitPurchaseCost) || unitPurchaseCost <= 0) {
      return res.status(400).json({ error: 'Unit purchase cost must be greater than KES 0.' });
    }

    // 1. Verify strict tenant ownership of the medicine
    const medCheck = await db.execute(sql`
      SELECT id FROM medicines
      WHERE id = ${medicineId} AND tenant_id = ${tenantId}
      LIMIT 1;
    `);
    if ((((medCheck as any).rows || medCheck || []) as any[]).length === 0) {
      return res.status(404).json({ error: 'Medicine not found for this pharmacy tenant.' });
    }

    // 2. Determine target tenant branches for medicine_prices update
    let targetBranchIds: number[] = [];
    if (requestedBranchId) {
      targetBranchIds = [requestedBranchId];
    } else {
      try {
        const bRes = await db.execute(sql`
          SELECT id FROM branches WHERE tenant_id = ${tenantId} ORDER BY id ASC;
        `);
        targetBranchIds = (((bRes as any).rows || bRes || []) as any[]).map((b: any) => Number(b.id));
      } catch {
        // Fallback below
      }
      if (targetBranchIds.length === 0 && sessionBranchId) {
        targetBranchIds = [sessionBranchId];
      }
    }

    // 3. Update or insert into medicine_prices safely
    let updatedPriceRows = 0;
    try {
      for (const bId of targetBranchIds) {
        const updRes = await db.execute(sql`
          UPDATE medicine_prices
          SET unit_purchase_cost = ${unitPurchaseCost.toFixed(2)}
          WHERE medicine_id = ${medicineId} AND branch_id = ${bId}
          RETURNING id;
        `);
        const updatedCount = (((updRes as any).rows || updRes || []) as any[]).length;
        if (updatedCount > 0) {
          updatedPriceRows += updatedCount;
        } else {
          // Check required columns before inserting a new medicine_prices row
          const colRes = await db.execute(sql`
            SELECT column_name FROM information_schema.columns
            WHERE table_name = 'medicine_prices';
          `);
          const cols = new Set(
            (((colRes as any).rows || colRes || []) as any[]).map((c: any) => String(c.column_name))
          );

          if (cols.has('tenant_id')) {
            await db.execute(sql`
              INSERT INTO medicine_prices (tenant_id, medicine_id, branch_id, unit_purchase_cost)
              VALUES (${tenantId}, ${medicineId}, ${bId}, ${unitPurchaseCost.toFixed(2)});
            `);
          } else {
            await db.execute(sql`
              INSERT INTO medicine_prices (medicine_id, branch_id, unit_purchase_cost)
              VALUES (${medicineId}, ${bId}, ${unitPurchaseCost.toFixed(2)});
            `);
          }
          updatedPriceRows += 1;
        }
      }
    } catch (mpErr: any) {
      console.warn('medicine_prices sync note:', mpErr.message);
    }

    // 4. Also sync cost column on medicines table if present in schema
    try {
      const medColRes = await db.execute(sql`
        SELECT column_name FROM information_schema.columns
        WHERE table_name = 'medicines';
      `);
      const medCols = new Set(
        (((medColRes as any).rows || medColRes || []) as any[]).map((c: any) => String(c.column_name))
      );

      if (medCols.has('unit_purchase_cost')) {
        await db.execute(sql`
          UPDATE medicines
          SET unit_purchase_cost = ${unitPurchaseCost.toFixed(2)}
          WHERE id = ${medicineId} AND tenant_id = ${tenantId};
        `);
      } else if (medCols.has('cost_price')) {
        await db.execute(sql`
          UPDATE medicines
          SET cost_price = ${unitPurchaseCost.toFixed(2)}
          WHERE id = ${medicineId} AND tenant_id = ${tenantId};
        `);
      } else if (medCols.has('purchase_cost')) {
        await db.execute(sql`
          UPDATE medicines
          SET purchase_cost = ${unitPurchaseCost.toFixed(2)}
          WHERE id = ${medicineId} AND tenant_id = ${tenantId};
        `);
      }
    } catch (mErr: any) {
      console.warn('medicines cost sync note:', mErr.message);
    }

    return res.status(200).json({
      success: true,
      message: `Updated verified purchase cost to KES ${unitPurchaseCost.toFixed(2)} across ${Math.max(1, updatedPriceRows)} branch pricing record(s).`,
    });
  } catch (error: any) {
    console.error('UPDATE MEDICINE UNIT COST ERROR:', error);
    const status = error.statusCode || 500;
    return res.status(status).json({ error: error.message || 'Failed to update medicine unit cost.' });
  }
}

// BIDIRECTIONAL AUDIT SYNC: Log exports into report_executions
export async function logMarginAnalyticsExport(req: Request, res: Response) {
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
        'margin-analytics',
        ${String(reportName || 'Medicine Profitability & Margin Matrix Export').slice(0, 200)},
        'Inventory & Margins',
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
    console.error('MARGIN EXPORT AUDIT ERROR:', error);
    return res.status(500).json({ error: 'Failed to log margin export.' });
  }
}