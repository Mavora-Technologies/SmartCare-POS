import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';

let inventoryAuditTablesReady = false;

async function ensureInventoryAuditTables() {
  if (inventoryAuditTablesReady) return;

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS inventory_write_offs (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      branch_id INTEGER,
      medicine_id INTEGER NOT NULL,
      batch_id INTEGER,
      batch_number VARCHAR(120),
      medicine_name VARCHAR(255) NOT NULL,
      action_type VARCHAR(40) NOT NULL,
      quantity NUMERIC(14, 2) NOT NULL DEFAULT 0,
      unit_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
      total_loss NUMERIC(14, 2) NOT NULL DEFAULT 0,
      reason TEXT,
      recorded_by INTEGER,
      recorded_by_name VARCHAR(255),
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_inv_write_offs_tenant_date
    ON inventory_write_offs (tenant_id, created_at DESC);
  `);

  inventoryAuditTablesReady = true;
}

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
    throw Object.assign(new Error('Unauthorized branch warehouse filter for this pharmacy tenant.'), {
      statusCode: 403,
    });
  }
  return Number(row.id);
}

async function fetchTenantMedicinesAndBatches(
  tenantId: number,
  branchId: number | null
) {
  // 1. Fetch tenant medicine catalog with resolved category, unit cost, reorder level, and storage condition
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
        NULLIF(TRIM(to_jsonb(m)->>'sku'), '') AS "sku",
        NULLIF(TRIM(to_jsonb(m)->>'strength'), '') AS "strength",
        COALESCE(
          NULLIF(TRIM(to_jsonb(mc)->>'category_name'), ''),
          NULLIF(TRIM(to_jsonb(mc)->>'name'), ''),
          NULLIF(TRIM(to_jsonb(m)->>'category'), ''),
          NULLIF(TRIM(to_jsonb(m)->>'therapeutic_class'), ''),
          'Uncategorized'
        ) AS "categoryName",
        COALESCE(
          NULLIF(TRIM(to_jsonb(m)->>'unit_of_measure'), ''),
          NULLIF(TRIM(to_jsonb(m)->>'dosage_form'), ''),
          NULLIF(TRIM(to_jsonb(m)->>'unit'), ''),
          'units'
        ) AS "baseUnit",
        COALESCE(
          NULLIF((to_jsonb(m)->>'reorder_level')::numeric, 0),
          NULLIF((to_jsonb(m)->>'min_stock_level')::numeric, 0),
          NULLIF((to_jsonb(m)->>'par_min')::numeric, 0),
          0
        ) AS "reorderLevel",
        COALESCE(
          NULLIF(TRIM(to_jsonb(m)->>'storage_requirements'), ''),
          NULLIF(TRIM(to_jsonb(m)->>'storage_condition'), ''),
          'AMBIENT_PHARMACY'
        ) AS "storageCondition",
        COALESCE(
          (
            SELECT MAX(COALESCE(mp.unit_purchase_cost, 0))
            FROM medicine_prices mp
            WHERE mp.medicine_id = m.id
              AND (${branchId}::int IS NULL OR mp.branch_id = ${branchId}::int)
          ),
          NULLIF((to_jsonb(m)->>'unit_purchase_cost')::numeric, 0),
          NULLIF((to_jsonb(m)->>'cost_price')::numeric, 0),
          NULLIF((to_jsonb(m)->>'purchase_cost')::numeric, 0),
          0
        ) AS "unitCost"
      FROM medicines m
      LEFT JOIN medicine_categories mc
        ON NULLIF(to_jsonb(m)->>'category_id', '')::int = mc.id
      WHERE m.tenant_id = ${tenantId}
        AND LOWER(COALESCE(to_jsonb(m)->>'is_active', 'true')) NOT IN ('false', '0', 'f')
      ORDER BY "medicineName" ASC;
    `);
    medRows = ((medRes as any).rows || medRes || []) as any[];
  } catch {
    const fallbackMedRes = await db.execute(sql`
      SELECT
        m.id,
        COALESCE(
          NULLIF(TRIM(to_jsonb(m)->>'medicine_name'), ''),
          NULLIF(TRIM(to_jsonb(m)->>'name'), ''),
          'Medicine #' || m.id::text
        ) AS "medicineName",
        NULLIF(TRIM(to_jsonb(m)->>'sku'), '') AS "sku",
        NULLIF(TRIM(to_jsonb(m)->>'strength'), '') AS "strength",
        COALESCE(
          NULLIF(TRIM(to_jsonb(m)->>'category'), ''),
          NULLIF(TRIM(to_jsonb(m)->>'therapeutic_class'), ''),
          'Uncategorized'
        ) AS "categoryName",
        COALESCE(
          NULLIF(TRIM(to_jsonb(m)->>'unit_of_measure'), ''),
          NULLIF(TRIM(to_jsonb(m)->>'dosage_form'), ''),
          NULLIF(TRIM(to_jsonb(m)->>'unit'), ''),
          'units'
        ) AS "baseUnit",
        COALESCE(
          NULLIF((to_jsonb(m)->>'reorder_level')::numeric, 0),
          NULLIF((to_jsonb(m)->>'min_stock_level')::numeric, 0),
          NULLIF((to_jsonb(m)->>'par_min')::numeric, 0),
          0
        ) AS "reorderLevel",
        COALESCE(
          NULLIF(TRIM(to_jsonb(m)->>'storage_requirements'), ''),
          NULLIF(TRIM(to_jsonb(m)->>'storage_condition'), ''),
          'AMBIENT_PHARMACY'
        ) AS "storageCondition",
        COALESCE(
          (
            SELECT MAX(COALESCE(mp.unit_purchase_cost, 0))
            FROM medicine_prices mp
            WHERE mp.medicine_id = m.id
              AND (${branchId}::int IS NULL OR mp.branch_id = ${branchId}::int)
          ),
          NULLIF((to_jsonb(m)->>'unit_purchase_cost')::numeric, 0),
          NULLIF((to_jsonb(m)->>'cost_price')::numeric, 0),
          NULLIF((to_jsonb(m)->>'purchase_cost')::numeric, 0),
          0
        ) AS "unitCost"
      FROM medicines m
      WHERE m.tenant_id = ${tenantId}
        AND LOWER(COALESCE(to_jsonb(m)->>'is_active', 'true')) NOT IN ('false', '0', 'f')
      ORDER BY "medicineName" ASC;
    `);
    medRows = ((fallbackMedRes as any).rows || fallbackMedRes || []) as any[];
  }

  // 2. Fetch active tenant batches strictly scoped to tenant_id (and optional branch_id)
  let batchRows: any[] = [];
  try {
    const batchRes = await db.execute(sql`
      SELECT
        mb.id,
        mb.medicine_id AS "medicineId",
        NULLIF(to_jsonb(mb)->>'branch_id', '')::int AS "branchId",
        COALESCE(NULLIF(TRIM(mb.batch_number), ''), 'BATCH-' || mb.id::text) AS "batchNumber",
        COALESCE(mb.current_quantity, 0) AS "currentQuantity",
        mb.expiry_date AS "expiryDate",
        COALESCE(
          NULLIF((to_jsonb(mb)->>'purchase_cost')::numeric, 0),
          NULLIF((to_jsonb(mb)->>'unit_purchase_cost')::numeric, 0),
          NULLIF((to_jsonb(mb)->>'unit_cost')::numeric, 0),
          0
        ) AS "batchUnitCost",
        COALESCE(NULLIF(TRIM(to_jsonb(mb)->>'status'), ''), 'AVAILABLE') AS "batchStatus"
      FROM medicine_batches mb
      WHERE mb.tenant_id = ${tenantId}
        AND COALESCE(mb.current_quantity, 0) > 0
        AND UPPER(COALESCE(NULLIF(TRIM(to_jsonb(mb)->>'status'), ''), 'AVAILABLE')) NOT IN ('WRITTEN_OFF', 'DISPOSED', 'RETURNED')
        AND (${branchId}::int IS NULL OR NULLIF(to_jsonb(mb)->>'branch_id', '')::int = ${branchId}::int)
      ORDER BY mb.expiry_date ASC NULLS LAST;
    `);
    batchRows = ((batchRes as any).rows || batchRes || []) as any[];
  } catch (err: any) {
    console.warn('Inventory batches fetch warning:', err.message);
  }

  return { medRows, batchRows };
}

export async function getInventoryAnalytics(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureInventoryAuditTables();

    const { start, end } = normalizeDateRange(req.query.startDate, req.query.endDate);
    const branchId = await validateTenantBranch(tenantId, req.query.branchId);
    const categoryFilter = String(req.query.category || 'ALL').trim();

    // 1. Load real tenant branches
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

    // 2. Load tenant medicines and active batches
    const { medRows, batchRows } = await fetchTenantMedicinesAndBatches(tenantId, branchId);

    const allCategoriesSet = new Set<string>();
    const medById: { [id: number]: any } = {};
    for (const m of medRows) {
      const cat = String(m.categoryName || 'Uncategorized');
      allCategoriesSet.add(cat);
      medById[Number(m.id)] = {
        id: Number(m.id),
        medicineName: String(m.medicineName),
        sku: m.sku || null,
        strength: m.strength || null,
        categoryName: cat,
        baseUnit: String(m.baseUnit || 'units'),
        reorderLevel: Number(m.reorderLevel || 0),
        storageCondition: String(m.storageCondition || 'AMBIENT_PHARMACY'),
        unitCost: Number(m.unitCost || 0),
      };
    }

    // Group batches by medicineId
    const batchesByMed: { [medId: number]: any[] } = {};
    for (const b of batchRows) {
      const mId = Number(b.medicineId);
      if (!batchesByMed[mId]) batchesByMed[mId] = [];
      batchesByMed[mId].push({
        id: Number(b.id),
        medicineId: mId,
        branchId: b.branchId ? Number(b.branchId) : null,
        batchNumber: String(b.batchNumber),
        currentQuantity: Number(b.currentQuantity || 0),
        expiryDate: b.expiryDate ? String(b.expiryDate).slice(0, 10) : null,
        batchUnitCost: Number(b.batchUnitCost || 0),
        batchStatus: String(b.batchStatus || 'AVAILABLE').toUpperCase(),
      });
    }

    // 3. Build Stock-on-Hand Ledger (respecting categoryFilter)
    const filteredMeds = medRows.filter((m: any) =>
      categoryFilter === 'ALL' ? true : String(m.categoryName || 'Uncategorized') === categoryFilter
    );

    let totalAssetValuation = 0;
    let stockDepletionsCount = 0;
    let reorderWarningsCount = 0;
    let adequateInventoryCount = 0;

    const categoryCapMap: {
      [cat: string]: { categoryName: string; skuCount: number; totalUnits: number; valuation: number };
    } = {};

    const stockLedger = filteredMeds.map((rawMed: any) => {
      const med = medById[Number(rawMed.id)];
      const medBatches = batchesByMed[med.id] || [];

      let physicalStock = 0;
      let bookValue = 0;
      for (const b of medBatches) {
        const effectiveCost = b.batchUnitCost > 0 ? b.batchUnitCost : med.unitCost;
        physicalStock += b.currentQuantity;
        bookValue += b.currentQuantity * effectiveCost;
      }

      const avgUnitCost =
        physicalStock > 0 && bookValue > 0
          ? Number((bookValue / physicalStock).toFixed(2))
          : med.unitCost;

      let stockStatus: 'DEPLETED' | 'REORDER_URGENTLY' | 'ADEQUATE' = 'ADEQUATE';
      if (physicalStock <= 0) {
        stockStatus = 'DEPLETED';
        stockDepletionsCount += 1;
      } else if (med.reorderLevel > 0 && physicalStock <= med.reorderLevel) {
        stockStatus = 'REORDER_URGENTLY';
        reorderWarningsCount += 1;
      } else {
        stockStatus = 'ADEQUATE';
        adequateInventoryCount += 1;
      }

      totalAssetValuation += bookValue;

      if (!categoryCapMap[med.categoryName]) {
        categoryCapMap[med.categoryName] = {
          categoryName: med.categoryName,
          skuCount: 0,
          totalUnits: 0,
          valuation: 0,
        };
      }
      categoryCapMap[med.categoryName].skuCount += 1;
      categoryCapMap[med.categoryName].totalUnits += physicalStock;
      categoryCapMap[med.categoryName].valuation += bookValue;

      return {
        medicineId: med.id,
        medicineName: med.medicineName,
        sku: med.sku,
        strength: med.strength,
        categoryName: med.categoryName,
        physicalStock: Number(physicalStock.toFixed(2)),
        baseUnit: med.baseUnit,
        unitCost: avgUnitCost,
        bookValue: Number(bookValue.toFixed(2)),
        reorderLevel: med.reorderLevel,
        stockStatus,
        storageCondition: med.storageCondition,
        activeBatchCount: medBatches.length,
      };
    });

    // Sort Stock Ledger by Book Value descending
    stockLedger.sort((a: any, b: any) => b.bookValue - a.bookValue || b.physicalStock - a.physicalStock);

    // 4. Critical Batch Expiry Radar (expired or expiring within 90 days)
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const msPerDay = 24 * 60 * 60 * 1000;

    const expiryRadar: any[] = [];
    for (const b of batchRows) {
      const med = medById[Number(b.medicineId)];
      if (!med) continue;
      if (categoryFilter !== 'ALL' && med.categoryName !== categoryFilter) continue;
      if (!b.expiryDate) continue;

      const expDate = new Date(String(b.expiryDate).slice(0, 10) + 'T00:00:00');
      const daysRemaining = Math.ceil((expDate.getTime() - todayStart.getTime()) / msPerDay);
      if (daysRemaining > 90) continue;

      const qty = Number(b.currentQuantity || 0);
      const unitCost = Number(b.batchUnitCost || 0) > 0 ? Number(b.batchUnitCost) : med.unitCost;
      const valueAtRisk = Number((qty * unitCost).toFixed(2));

      expiryRadar.push({
        batchId: Number(b.id),
        medicineId: med.id,
        medicineName: med.medicineName,
        batchNumber: String(b.batchNumber),
        categoryName: med.categoryName,
        quantity: qty,
        unitCost,
        valueAtRisk,
        expiryDate: String(b.expiryDate).slice(0, 10),
        daysRemaining,
        batchStatus: String(b.batchStatus || 'AVAILABLE').toUpperCase(),
      });
    }

    expiryRadar.sort((a: any, b: any) => a.daysRemaining - b.daysRemaining);

    // 5. Capitalization by Category
    const capitalizationByCategory = Object.values(categoryCapMap)
      .map((c: any) => ({
        ...c,
        totalUnits: Number(c.totalUnits.toFixed(2)),
        valuation: Number(c.valuation.toFixed(2)),
      }))
      .sort((a: any, b: any) => b.valuation - a.valuation);

    // 6. Expiry & Write-Off Loss in selected date range (from inventory_write_offs)
    let writeOffRecords: any[] = [];
    try {
      const woRes = await db.execute(sql`
        SELECT
          id,
          medicine_id AS "medicineId",
          batch_id AS "batchId",
          batch_number AS "batchNumber",
          medicine_name AS "medicineName",
          action_type AS "actionType",
          quantity,
          unit_cost AS "unitCost",
          total_loss AS "totalLoss",
          reason,
          recorded_by_name AS "recordedByName",
          created_at AS "createdAt"
        FROM inventory_write_offs
        WHERE tenant_id = ${tenantId}
          AND created_at >= ${start}::date
          AND created_at < (${end}::date + INTERVAL '1 day')
          AND (${branchId}::int IS NULL OR branch_id = ${branchId}::int)
        ORDER BY created_at DESC
        LIMIT 200;
      `);
      writeOffRecords = (((woRes as any).rows || woRes || []) as any[]).map((w: any) => ({
        ...w,
        id: Number(w.id),
        quantity: Number(w.quantity || 0),
        unitCost: Number(w.unitCost || 0),
        totalLoss: Number(w.totalLoss || 0),
      }));
    } catch {
      writeOffRecords = [];
    }

    const totalWriteOffLoss = writeOffRecords.reduce((sum: number, w: any) => sum + w.totalLoss, 0);

    return res.status(200).json({
      range: { startDate: start, endDate: end, branchId, category: categoryFilter },
      branches,
      categories: Array.from(allCategoriesSet).sort(),
      kpis: {
        totalAssetValuation: Number(totalAssetValuation.toFixed(2)),
        catalogSkusCount: stockLedger.length,
        stockDepletionsCount,
        reorderWarningsCount,
        adequateInventoryCount,
        writeOffLossAmount: Number(totalWriteOffLoss.toFixed(2)),
        writeOffEventsCount: writeOffRecords.length,
      },
      expiryRadar,
      capitalizationByCategory,
      stockLedger,
      writeOffRecords,
    });
  } catch (error: any) {
    console.error('INVENTORY ANALYTICS ERROR:', error);
    const status = error.statusCode || 500;
    return res.status(status).json({
      error: error.message || 'Failed to compute pharmacy inventory valuation analytics.',
    });
  }
}

// BIDIRECTIONAL WRITE SYNC: Quarantine or Write Off an expired/at-risk batch
export async function recordBatchDisposition(req: Request, res: Response) {
  try {
    const { tenantId, branchId: sessionBranchId, userId, tokenName } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureInventoryAuditTables();

    const batchId = Number(req.params.batchId);
    const { actionType, reason } = req.body;
    const cleanAction = String(actionType || '').toUpperCase();

    if (isNaN(batchId) || batchId <= 0) {
      return res.status(400).json({ error: 'Invalid batch ID.' });
    }
    if (!['QUARANTINE', 'WRITE_OFF'].includes(cleanAction)) {
      return res.status(400).json({ error: 'Action type must be QUARANTINE or WRITE_OFF.' });
    }
    if (!reason || String(reason).trim().length < 5) {
      return res.status(400).json({ error: 'Provide an audit reason (min 5 characters).' });
    }

    // Verify strict tenant ownership of batch
    const batchRes = await db.execute(sql`
      SELECT
        mb.id,
        mb.medicine_id AS "medicineId",
        NULLIF(to_jsonb(mb)->>'branch_id', '')::int AS "branchId",
        mb.batch_number AS "batchNumber",
        COALESCE(mb.current_quantity, 0) AS "currentQuantity",
        COALESCE(
          NULLIF((to_jsonb(mb)->>'purchase_cost')::numeric, 0),
          NULLIF((to_jsonb(mb)->>'unit_purchase_cost')::numeric, 0),
          NULLIF((to_jsonb(mb)->>'unit_cost')::numeric, 0),
          NULLIF((to_jsonb(m)->>'unit_purchase_cost')::numeric, 0),
          NULLIF((to_jsonb(m)->>'cost_price')::numeric, 0),
          0
        ) AS "unitCost",
        COALESCE(
          NULLIF(TRIM(to_jsonb(m)->>'medicine_name'), ''),
          NULLIF(TRIM(to_jsonb(m)->>'name'), ''),
          'Medicine #' || mb.medicine_id::text
        ) AS "medicineName"
      FROM medicine_batches mb
      INNER JOIN medicines m ON mb.medicine_id = m.id AND m.tenant_id = ${tenantId}
      WHERE mb.id = ${batchId} AND mb.tenant_id = ${tenantId}
      LIMIT 1;
    `);
    const batch = (((batchRes as any).rows || batchRes || []) as any[])[0];
    if (!batch) {
      return res.status(404).json({ error: 'Medicine batch not found for this pharmacy tenant.' });
    }

    const qty = Number(batch.currentQuantity || 0);
    const unitCost = Number(batch.unitCost || 0);
    const totalLoss = Number((qty * unitCost).toFixed(2));
    const operatorName = await resolveOperatorName(tenantId, userId, tokenName);

    // Check if medicine_batches has a status column
    const colRes = await db.execute(sql`
      SELECT column_name FROM information_schema.columns WHERE table_name = 'medicine_batches';
    `);
    const batchCols = new Set(
      (((colRes as any).rows || colRes || []) as any[]).map((c: any) => String(c.column_name))
    );

    if (cleanAction === 'WRITE_OFF') {
      if (batchCols.has('status')) {
        await db.execute(sql`
          UPDATE medicine_batches
          SET current_quantity = 0, status = 'WRITTEN_OFF'
          WHERE id = ${batchId} AND tenant_id = ${tenantId};
        `);
      } else {
        await db.execute(sql`
          UPDATE medicine_batches
          SET current_quantity = 0
          WHERE id = ${batchId} AND tenant_id = ${tenantId};
        `);
      }
    } else if (batchCols.has('status')) {
      await db.execute(sql`
        UPDATE medicine_batches
        SET status = 'QUARANTINED'
        WHERE id = ${batchId} AND tenant_id = ${tenantId};
      `);
    }

    // Persist immutable write-off / quarantine audit record
    await db.execute(sql`
      INSERT INTO inventory_write_offs (
        tenant_id,
        branch_id,
        medicine_id,
        batch_id,
        batch_number,
        medicine_name,
        action_type,
        quantity,
        unit_cost,
        total_loss,
        reason,
        recorded_by,
        recorded_by_name
      )
      VALUES (
        ${tenantId},
        ${batch.branchId || sessionBranchId},
        ${Number(batch.medicineId)},
        ${batchId},
        ${batch.batchNumber || null},
        ${String(batch.medicineName)},
        ${cleanAction},
        ${qty.toFixed(2)},
        ${unitCost.toFixed(2)},
        ${cleanAction === 'WRITE_OFF' ? totalLoss.toFixed(2) : '0.00'},
        ${String(reason).trim()},
        ${userId},
        ${operatorName}
      );
    `);

    return res.status(200).json({
      success: true,
      message:
        cleanAction === 'WRITE_OFF'
          ? `Wrote off ${qty} units of ${batch.medicineName} (Batch ${batch.batchNumber}) and recorded KES ${totalLoss.toFixed(2)} loss.`
          : `Moved ${batch.medicineName} (Batch ${batch.batchNumber}) to Quarantine.`,
    });
  } catch (error: any) {
    console.error('BATCH DISPOSITION ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to update batch disposition.' });
  }
}

// BIDIRECTIONAL WRITE SYNC: Update a medicine's reorder level (Par Min)
export async function updateMedicineReorderLevel(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    const medicineId = Number(req.body?.medicineId);
    const reorderLevel = Number(req.body?.reorderLevel);

    if (isNaN(medicineId) || medicineId <= 0) {
      return res.status(400).json({ error: 'Valid medicineId is required.' });
    }
    if (isNaN(reorderLevel) || reorderLevel < 0) {
      return res.status(400).json({ error: 'Reorder level must be 0 or greater.' });
    }

    const colRes = await db.execute(sql`
      SELECT column_name FROM information_schema.columns WHERE table_name = 'medicines';
    `);
    const medCols = new Set(
      (((colRes as any).rows || colRes || []) as any[]).map((c: any) => String(c.column_name))
    );

    let updated: any[] = [];
    if (medCols.has('reorder_level')) {
      const r = await db.execute(sql`
        UPDATE medicines SET reorder_level = ${reorderLevel}
        WHERE id = ${medicineId} AND tenant_id = ${tenantId}
        RETURNING id;
      `);
      updated = ((r as any).rows || r || []) as any[];
    } else if (medCols.has('min_stock_level')) {
      const r = await db.execute(sql`
        UPDATE medicines SET min_stock_level = ${reorderLevel}
        WHERE id = ${medicineId} AND tenant_id = ${tenantId}
        RETURNING id;
      `);
      updated = ((r as any).rows || r || []) as any[];
    } else {
      await db.execute(sql`
        ALTER TABLE medicines ADD COLUMN IF NOT EXISTS reorder_level INTEGER DEFAULT 0;
      `);
      const r = await db.execute(sql`
        UPDATE medicines SET reorder_level = ${reorderLevel}
        WHERE id = ${medicineId} AND tenant_id = ${tenantId}
        RETURNING id;
      `);
      updated = ((r as any).rows || r || []) as any[];
    }

    if (updated.length === 0) {
      return res.status(404).json({ error: 'Medicine not found for this pharmacy tenant.' });
    }

    return res.status(200).json({
      success: true,
      message: `Updated reorder level (Par Min) to ${reorderLevel} units.`,
    });
  } catch (error: any) {
    console.error('UPDATE REORDER LEVEL ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to update reorder level.' });
  }
}

// BIDIRECTIONAL AUDIT SYNC: Log CSV exports into report_executions
export async function logInventoryAnalyticsExport(req: Request, res: Response) {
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
        'inventory-valuation-analytics',
        ${String(reportName || 'Inventory Valuation & Depletion Export').slice(0, 200)},
        'Inventory & Expiry',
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
    console.error('INVENTORY EXPORT AUDIT ERROR:', error);
    return res.status(500).json({ error: 'Failed to log inventory export.' });
  }
}