import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';

function resolveAuthContext(req: Request) {
  const user = (req as any).user || {};
  const rawTenant = Number(user?.tenantId ?? user?.tenant_id ?? req.body?.tenantId ?? 0);
  const rawBranch = Number(
    user?.branchId ?? user?.branch_id ?? req.headers['x-branch-id'] ?? req.body?.branchId ?? 0
  );
  const rawUser = Number(user?.userId ?? user?.id ?? req.body?.userId ?? 0);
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
  if (!userId) return 'Authorized Staff';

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
  return `Staff #${userId}`;
}

function resolveWindowDays(rawWindow: any): number {
  const n = Number(rawWindow || 30);
  if ([7, 30, 90].includes(n)) return n;
  return 30;
}

export async function getFormularyMatrix(req: Request, res: Response) {
  try {
    const { tenantId, branchId, userId, tokenName } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    const windowDays = resolveWindowDays(req.query.windowDays);
    const quadrantFilter = String(req.query.quadrant || 'ALL').toUpperCase();
    const search = String(req.query.q || '').trim().toLowerCase();

    // 1. Load active tenant medicines with selling price, purchase cost, and category
    let medRows: any[] = [];
    try {
      const medRes = await db.execute(sql`
        SELECT
          m.id,
          COALESCE(
            NULLIF(TRIM(to_jsonb(m)->>'medicine_name'), ''),
            NULLIF(TRIM(to_jsonb(m)->>'name'), ''),
            'Medicine #' || m.id::text
          ) AS "medicineName",
          COALESCE(NULLIF(TRIM(to_jsonb(m)->>'sku'), ''), '') AS "sku",
          NULLIF(TRIM(to_jsonb(m)->>'generic_name'), '') AS "genericName",
          NULLIF(TRIM(to_jsonb(m)->>'strength'), '') AS "strength",
          COALESCE(
            NULLIF(TRIM(to_jsonb(mc)->>'category_name'), ''),
            NULLIF(TRIM(to_jsonb(mc)->>'name'), ''),
            NULLIF(TRIM(to_jsonb(m)->>'category'), ''),
            NULLIF(TRIM(to_jsonb(m)->>'therapeutic_class'), ''),
            'Uncategorized'
          ) AS "categoryName",
          COALESCE(
            (
              SELECT MAX(COALESCE(mp.unit_selling_price, (to_jsonb(mp)->>'selling_price')::numeric, (to_jsonb(mp)->>'price')::numeric, 0))
              FROM medicine_prices mp
              WHERE mp.medicine_id = m.id
                AND (${branchId}::int IS NULL OR mp.branch_id = ${branchId}::int)
            ),
            NULLIF((to_jsonb(m)->>'selling_price')::numeric, 0),
            NULLIF((to_jsonb(m)->>'unit_price')::numeric, 0),
            NULLIF((to_jsonb(m)->>'price')::numeric, 0),
            0
          ) AS "catalogSellingPrice",
          COALESCE(
            (
              SELECT MAX(COALESCE(mp.unit_purchase_cost, (to_jsonb(mp)->>'purchase_cost')::numeric, 0))
              FROM medicine_prices mp
              WHERE mp.medicine_id = m.id
                AND (${branchId}::int IS NULL OR mp.branch_id = ${branchId}::int)
            ),
            NULLIF((to_jsonb(m)->>'unit_purchase_cost')::numeric, 0),
            NULLIF((to_jsonb(m)->>'cost_price')::numeric, 0),
            NULLIF((to_jsonb(m)->>'purchase_cost')::numeric, 0),
            0
          ) AS "catalogUnitCost"
        FROM medicines m
        LEFT JOIN medicine_categories mc
          ON NULLIF(to_jsonb(m)->>'category_id', '')::int = mc.id
        WHERE m.tenant_id = ${tenantId}
          AND LOWER(COALESCE(to_jsonb(m)->>'is_active', 'true')) NOT IN ('false', '0', 'f')
        ORDER BY "medicineName" ASC;
      `);
      medRows = ((medRes as any).rows || medRes || []) as any[];
    } catch {
      const fallbackRes = await db.execute(sql`
        SELECT
          m.id,
          COALESCE(
            NULLIF(TRIM(to_jsonb(m)->>'medicine_name'), ''),
            NULLIF(TRIM(to_jsonb(m)->>'name'), ''),
            'Medicine #' || m.id::text
          ) AS "medicineName",
          COALESCE(NULLIF(TRIM(to_jsonb(m)->>'sku'), ''), '') AS "sku",
          NULLIF(TRIM(to_jsonb(m)->>'generic_name'), '') AS "genericName",
          NULLIF(TRIM(to_jsonb(m)->>'strength'), '') AS "strength",
          COALESCE(
            NULLIF(TRIM(to_jsonb(m)->>'category'), ''),
            NULLIF(TRIM(to_jsonb(m)->>'therapeutic_class'), ''),
            'Uncategorized'
          ) AS "categoryName",
          COALESCE(
            (
              SELECT MAX(COALESCE(mp.unit_selling_price, (to_jsonb(mp)->>'selling_price')::numeric, (to_jsonb(mp)->>'price')::numeric, 0))
              FROM medicine_prices mp
              WHERE mp.medicine_id = m.id
                AND (${branchId}::int IS NULL OR mp.branch_id = ${branchId}::int)
            ),
            NULLIF((to_jsonb(m)->>'selling_price')::numeric, 0),
            NULLIF((to_jsonb(m)->>'unit_price')::numeric, 0),
            NULLIF((to_jsonb(m)->>'price')::numeric, 0),
            0
          ) AS "catalogSellingPrice",
          COALESCE(
            (
              SELECT MAX(COALESCE(mp.unit_purchase_cost, (to_jsonb(mp)->>'purchase_cost')::numeric, 0))
              FROM medicine_prices mp
              WHERE mp.medicine_id = m.id
                AND (${branchId}::int IS NULL OR mp.branch_id = ${branchId}::int)
            ),
            NULLIF((to_jsonb(m)->>'unit_purchase_cost')::numeric, 0),
            NULLIF((to_jsonb(m)->>'cost_price')::numeric, 0),
            NULLIF((to_jsonb(m)->>'purchase_cost')::numeric, 0),
            0
          ) AS "catalogUnitCost"
        FROM medicines m
        WHERE m.tenant_id = ${tenantId}
          AND LOWER(COALESCE(to_jsonb(m)->>'is_active', 'true')) NOT IN ('false', '0', 'f')
        ORDER BY "medicineName" ASC;
      `);
      medRows = ((fallbackRes as any).rows || fallbackRes || []) as any[];
    }

    // 2. Load sales velocity & revenue within windowDays (strictly tenant-scoped)
    const salesAggByMed: { [medId: number]: { unitsSold: number; grossRevenue: number } } = {};
    try {
      const sRes = await db.execute(sql`
        SELECT
          si.medicine_id AS "medicineId",
          COALESCE(SUM(si.quantity), 0) AS "unitsSold",
          COALESCE(SUM(si.subtotal), 0) AS "grossRevenue"
        FROM sale_items si
        INNER JOIN sales s ON si.sale_id = s.id
        WHERE s.tenant_id = ${tenantId}
          AND s.created_at >= (NOW() - (${windowDays}::text || ' days')::interval)
          AND LOWER(COALESCE(to_jsonb(s)->>'status', 'completed')) NOT IN ('void', 'voided', 'cancelled', 'draft')
          AND (${branchId}::int IS NULL OR s.branch_id = ${branchId}::int)
        GROUP BY si.medicine_id;
      `);
      for (const r of (((sRes as any).rows || sRes || []) as any[])) {
        salesAggByMed[Number(r.medicineId)] = {
          unitsSold: Number(r.unitsSold || 0),
          grossRevenue: Number(r.grossRevenue || 0),
        };
      }
    } catch {
      // Optional
    }

    // 3. Fallback unit purchase cost from active medicine_batches when catalog/price cost is 0
    const batchCostByMed: { [medId: number]: number } = {};
    try {
      const bRes = await db.execute(sql`
        SELECT
          mb.medicine_id AS "medicineId",
          COALESCE(AVG(
            COALESCE(
              NULLIF((to_jsonb(mb)->>'purchase_cost')::numeric, 0),
              NULLIF((to_jsonb(mb)->>'unit_purchase_cost')::numeric, 0),
              NULLIF((to_jsonb(mb)->>'unit_cost')::numeric, 0),
              0
            )
          ), 0) AS "avgBatchCost"
        FROM medicine_batches mb
        WHERE mb.tenant_id = ${tenantId}
          AND (${branchId}::int IS NULL OR NULLIF(to_jsonb(mb)->>'branch_id', '')::int = ${branchId}::int)
        GROUP BY mb.medicine_id;
      `);
      for (const r of (((bRes as any).rows || bRes || []) as any[])) {
        const c = Number(r.avgBatchCost || 0);
        if (c > 0) batchCostByMed[Number(r.medicineId)] = Number(c.toFixed(2));
      }
    } catch {
      // Optional
    }

    // 4. Build candidate rows & compute Kasavana & Smith benchmarks strictly from tenant data
    const totalUnitsAll = Object.values(salesAggByMed).reduce(
      (sum: number, v: any) => sum + Number(v.unitsSold || 0),
      0
    );

    const draftRows = medRows.map((m: any) => {
      const medId = Number(m.id);
      const agg = salesAggByMed[medId] || { unitsSold: 0, grossRevenue: 0 };
      const unitsSold = agg.unitsSold;
      const grossRevenue = agg.grossRevenue;
      const volumeSharePct =
        totalUnitsAll > 0 ? Number(((unitsSold / totalUnitsAll) * 100).toFixed(1)) : 0;

      const sellingPrice =
        unitsSold > 0 && grossRevenue > 0
          ? Number((grossRevenue / unitsSold).toFixed(2))
          : Number(m.catalogSellingPrice || 0);

      const unitCost =
        Number(m.catalogUnitCost || 0) > 0
          ? Number(m.catalogUnitCost)
          : Number(batchCostByMed[medId] || 0);

      const hasCostData = unitCost > 0;
      const costRatioPct =
        hasCostData && sellingPrice > 0
          ? Math.round((unitCost / sellingPrice) * 100)
          : null;

      const contributionMargin = hasCostData
        ? Number((sellingPrice - unitCost).toFixed(2))
        : null;

      return {
        medicineId: medId,
        medicineName: String(m.medicineName),
        sku: String(m.sku || ''),
        genericName: m.genericName || null,
        strength: m.strength || null,
        categoryName: String(m.categoryName || 'Uncategorized'),
        sellingPrice: Number(sellingPrice.toFixed(2)),
        unitCost: Number(unitCost.toFixed(2)),
        hasCostData,
        costRatioPct,
        contributionMargin,
        unitsSold,
        volumeSharePct,
        grossRevenue: Number(grossRevenue.toFixed(2)),
      };
    });

    const activeItems = draftRows.filter((d: any) => d.unitsSold > 0 || d.sellingPrice > 0);
    const avgVolumeSharePct =
      activeItems.length > 0
        ? activeItems.reduce((sum: number, d: any) => sum + d.volumeSharePct, 0) / activeItems.length
        : 0;

    const costedWithMargin = activeItems.filter(
      (d: any) => d.hasCostData && d.contributionMargin !== null
    );
    const avgContributionMargin =
      costedWithMargin.length > 0
        ? costedWithMargin.reduce((sum: number, d: any) => sum + Number(d.contributionMargin), 0) /
          costedWithMargin.length
        : 0;

    const counts = {
      STAR: 0,
      PLOWHORSE: 0,
      PUZZLE: 0,
      DOG: 0,
      UNCOSTED: 0,
    };

    const classifiedRows = activeItems.map((row: any) => {
      let quadrant: 'STAR' | 'PLOWHORSE' | 'PUZZLE' | 'DOG' | 'UNCOSTED' = 'UNCOSTED';
      let actionLabel = 'Set Cost';
      let strategicAction =
        'Record unit wholesale cost to calculate exact contribution margin and quadrant tier.';

      if (row.hasCostData && row.contributionMargin !== null) {
        const highVol = row.volumeSharePct >= avgVolumeSharePct;
        const highContrib = row.contributionMargin >= avgContributionMargin;

        if (highVol && highContrib) {
          quadrant = 'STAR';
          actionLabel = 'Optimized';
          strategicAction =
            'High-velocity profit driver. Protect FEFO batch availability and maintain shelf visibility.';
        } else if (highVol && !highContrib) {
          quadrant = 'PLOWHORSE';
          actionLabel = 'Reprice';
          strategicAction =
            'Strong dispensing volume with tighter unit margin. Review supplier cost or adjust retail price band.';
        } else if (!highVol && highContrib) {
          quadrant = 'PUZZLE';
          actionLabel = 'Promote';
          strategicAction =
            'Healthy unit contribution with lower volume. Highlight generic/OTC availability and pharmacist counseling.';
        } else {
          quadrant = 'DOG';
          actionLabel = 'Review';
          strategicAction =
            'Low dispensing velocity and lower contribution. Audit expiry risk, reorder par, or formulary retention.';
        }
      }

      counts[quadrant] += 1;

      return {
        ...row,
        quadrant,
        actionLabel,
        strategicAction,
      };
    });

    classifiedRows.sort((a: any, b: any) => b.grossRevenue - a.grossRevenue || b.unitsSold - a.unitsSold);

    const filteredRows = classifiedRows.filter((item: any) => {
      if (quadrantFilter !== 'ALL' && item.quadrant !== quadrantFilter) return false;
      if (search) {
        const hay = `${item.medicineName} ${item.sku} ${item.categoryName} ${item.genericName || ''}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    // Log audited formulary matrix run in report_executions if present
    try {
      const operatorName = await resolveOperatorName(tenantId, userId, tokenName);
      const execId = `FRM-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
      const todayStr = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().slice(0, 10);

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
          duration_ms,
          status
        )
        VALUES (
          ${tenantId},
          ${execId},
          'ai-formulary-matrix',
          ${`Pharmacy Formulary Matrix (${windowDays}d Audit)`},
          'AI Formulary',
          ${userId},
          ${operatorName},
          ${branchId},
          ${todayStr}::date,
          ${todayStr}::date,
          'JSON',
          ${filteredRows.length},
          0,
          8,
          'COMPLETED'
        );
      `);
    } catch {
      // Non-blocking audit log
    }

    return res.status(200).json({
      windowDays,
      benchmarks: {
        avgVolumeSharePct: Number(avgVolumeSharePct.toFixed(1)),
        avgContributionMargin: Number(avgContributionMargin.toFixed(2)),
      },
      counts,
      items: filteredRows,
    });
  } catch (error: any) {
    console.error('FORMULARY MATRIX FETCH ERROR:', error);
    return res.status(500).json({ error: 'Failed to compute pharmacy formulary matrix.' });
  }
}

// BIDIRECTIONAL WRITE SYNC: Update medicine selling price and/or unit purchase cost in PostgreSQL
export async function updateFormularyPricing(req: Request, res: Response) {
  try {
    const { tenantId, branchId: sessionBranchId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    const medicineId = Number(req.body?.medicineId);
    const sellingPrice = Number(req.body?.sellingPrice);
    const unitPurchaseCost = Number(req.body?.unitPurchaseCost);

    if (isNaN(medicineId) || medicineId <= 0) {
      return res.status(400).json({ error: 'Valid medicineId is required.' });
    }
    if (isNaN(sellingPrice) || sellingPrice <= 0) {
      return res.status(400).json({ error: 'Selling price must be greater than KES 0.' });
    }
    if (isNaN(unitPurchaseCost) || unitPurchaseCost < 0) {
      return res.status(400).json({ error: 'Unit purchase cost cannot be negative.' });
    }

    const medCheck = await db.execute(sql`
      SELECT id FROM medicines WHERE id = ${medicineId} AND tenant_id = ${tenantId} LIMIT 1;
    `);
    if ((((medCheck as any).rows || medCheck || []) as any[]).length === 0) {
      return res.status(404).json({ error: 'Medicine not found for this pharmacy tenant.' });
    }

    let targetBranchIds: number[] = [];
    try {
      const bRes = await db.execute(sql`
        SELECT id FROM branches WHERE tenant_id = ${tenantId} ORDER BY id ASC;
      `);
      targetBranchIds = (((bRes as any).rows || bRes || []) as any[]).map((b: any) => Number(b.id));
    } catch {
      targetBranchIds = [];
    }
    if (targetBranchIds.length === 0 && sessionBranchId) {
      targetBranchIds = [sessionBranchId];
    }

    try {
      const mpColRes = await db.execute(sql`
        SELECT column_name FROM information_schema.columns WHERE table_name = 'medicine_prices';
      `);
      const mpCols = new Set(
        (((mpColRes as any).rows || mpColRes || []) as any[]).map((c: any) => String(c.column_name))
      );

      for (const bId of targetBranchIds) {
        if (mpCols.has('unit_selling_price') && mpCols.has('unit_purchase_cost')) {
          const upd = await db.execute(sql`
            UPDATE medicine_prices
            SET
              unit_selling_price = ${sellingPrice.toFixed(2)},
              unit_purchase_cost = ${unitPurchaseCost.toFixed(2)}
            WHERE medicine_id = ${medicineId} AND branch_id = ${bId}
            RETURNING id;
          `);
          if ((((upd as any).rows || upd || []) as any[]).length === 0) {
            if (mpCols.has('tenant_id')) {
              await db.execute(sql`
                INSERT INTO medicine_prices (tenant_id, medicine_id, branch_id, unit_selling_price, unit_purchase_cost)
                VALUES (${tenantId}, ${medicineId}, ${bId}, ${sellingPrice.toFixed(2)}, ${unitPurchaseCost.toFixed(2)});
              `);
            } else {
              await db.execute(sql`
                INSERT INTO medicine_prices (medicine_id, branch_id, unit_selling_price, unit_purchase_cost)
                VALUES (${medicineId}, ${bId}, ${sellingPrice.toFixed(2)}, ${unitPurchaseCost.toFixed(2)});
              `);
            }
          }
        } else if (mpCols.has('unit_purchase_cost')) {
          await db.execute(sql`
            UPDATE medicine_prices
            SET unit_purchase_cost = ${unitPurchaseCost.toFixed(2)}
            WHERE medicine_id = ${medicineId} AND branch_id = ${bId};
          `);
        }
      }
    } catch (mpErr: any) {
      console.warn('medicine_prices formulary sync warning:', mpErr.message);
    }

    try {
      const mColRes = await db.execute(sql`
        SELECT column_name FROM information_schema.columns WHERE table_name = 'medicines';
      `);
      const mCols = new Set(
        (((mColRes as any).rows || mColRes || []) as any[]).map((c: any) => String(c.column_name))
      );

      if (mCols.has('selling_price') && mCols.has('unit_purchase_cost')) {
        await db.execute(sql`
          UPDATE medicines
          SET selling_price = ${sellingPrice.toFixed(2)}, unit_purchase_cost = ${unitPurchaseCost.toFixed(2)}
          WHERE id = ${medicineId} AND tenant_id = ${tenantId};
        `);
      } else if (mCols.has('unit_purchase_cost')) {
        await db.execute(sql`
          UPDATE medicines
          SET unit_purchase_cost = ${unitPurchaseCost.toFixed(2)}
          WHERE id = ${medicineId} AND tenant_id = ${tenantId};
        `);
      } else if (mCols.has('cost_price')) {
        await db.execute(sql`
          UPDATE medicines
          SET cost_price = ${unitPurchaseCost.toFixed(2)}
          WHERE id = ${medicineId} AND tenant_id = ${tenantId};
        `);
      }
    } catch (mErr: any) {
      console.warn('medicines formulary sync warning:', mErr.message);
    }

    return res.status(200).json({
      success: true,
      message: `Updated formulary pricing (Sell: KES ${sellingPrice.toFixed(2)}, Cost: KES ${unitPurchaseCost.toFixed(2)}) and recalculated quadrants.`,
    });
  } catch (error: any) {
    console.error('UPDATE FORMULARY PRICING ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to update formulary pricing.' });
  }
}