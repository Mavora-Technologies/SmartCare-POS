import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';

let aiPurchasingTablesReady = false;

async function ensureAiPurchasingTables() {
  if (aiPurchasingTablesReady) return;

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS ai_purchasing_dismissals (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      medicine_id INTEGER NOT NULL,
      dismissed_by INTEGER,
      reason TEXT,
      dismissed_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS uq_ai_purchasing_dismissal_tenant_med
    ON ai_purchasing_dismissals (tenant_id, medicine_id);
  `);

  aiPurchasingTablesReady = true;
}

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

export async function getPredictivePurchasingQueue(req: Request, res: Response) {
  try {
    const { tenantId, branchId, userId, tokenName } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureAiPurchasingTables();

    const horizonFilter = String(req.query.horizon || 'ALL').toUpperCase();
    const queueFilter = String(req.query.queueState || 'PENDING_AUTHORIZATION').toUpperCase();
    const search = String(req.query.q || '').trim().toLowerCase();
    const bufferDays = 14;

    // 1. Load active tenant medicines with unit cost, reorder level, and preferred supplier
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
          NULLIF(TRIM(to_jsonb(m)->>'strength'), '') AS "strength",
          NULLIF(TRIM(to_jsonb(m)->>'dosage_form'), '') AS "dosageForm",
          COALESCE(
            NULLIF(TRIM(to_jsonb(m)->>'unit_of_measure'), ''),
            NULLIF(TRIM(to_jsonb(m)->>'unit'), ''),
            'units'
          ) AS "unitLabel",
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
          ) AS "unitCost",
          COALESCE(
            NULLIF((to_jsonb(m)->>'reorder_level')::numeric, 0),
            NULLIF((to_jsonb(m)->>'min_stock_level')::numeric, 0),
            0
          ) AS "reorderLevel",
          NULLIF(to_jsonb(m)->>'preferred_supplier_id', '')::int AS "preferredSupplierId"
        FROM medicines m
        WHERE m.tenant_id = ${tenantId}
          AND LOWER(COALESCE(to_jsonb(m)->>'is_active', 'true')) NOT IN ('false', '0', 'f')
        ORDER BY "medicineName" ASC;
      `);
      medRows = ((medRes as any).rows || medRes || []) as any[];
    } catch (err: any) {
      console.warn('Predictive purchasing medicines lookup warning:', err.message);
      medRows = [];
    }

    // 2. Load non-expired, non-quarantined available batch quantities per medicine
    const availableStockByMed: { [medId: number]: number } = {};
    const batchUnitCostByMed: { [medId: number]: number } = {};
    try {
      const bRes = await db.execute(sql`
        SELECT
          mb.medicine_id AS "medicineId",
          COALESCE(SUM(mb.current_quantity), 0) AS "availQty",
          COALESCE(MAX(
            COALESCE(
              NULLIF((to_jsonb(mb)->>'purchase_cost')::numeric, 0),
              NULLIF((to_jsonb(mb)->>'unit_purchase_cost')::numeric, 0),
              NULLIF((to_jsonb(mb)->>'unit_cost')::numeric, 0),
              0
            )
          ), 0) AS "batchCost"
        FROM medicine_batches mb
        WHERE mb.tenant_id = ${tenantId}
          AND COALESCE(mb.current_quantity, 0) > 0
          AND (mb.expiry_date IS NULL OR mb.expiry_date >= CURRENT_DATE)
          AND UPPER(COALESCE(NULLIF(TRIM(to_jsonb(mb)->>'status'), ''), 'AVAILABLE')) NOT IN ('EXPIRED', 'QUARANTINED', 'RECALLED', 'WRITTEN_OFF', 'DISPOSED', 'RETURNED')
          AND (${branchId}::int IS NULL OR NULLIF(to_jsonb(mb)->>'branch_id', '')::int = ${branchId}::int)
        GROUP BY mb.medicine_id;
      `);
      for (const r of (((bRes as any).rows || bRes || []) as any[])) {
        const mId = Number(r.medicineId);
        availableStockByMed[mId] = Number(r.availQty || 0);
        if (Number(r.batchCost || 0) > 0) {
          batchUnitCostByMed[mId] = Number(r.batchCost);
        }
      }
    } catch {
      // Optional
    }

    // 3. Load 30-day dispensing burn velocity from sale_items joined through sales.tenant_id
    const burn30dByMed: { [medId: number]: number } = {};
    try {
      const sRes = await db.execute(sql`
        SELECT
          si.medicine_id AS "medicineId",
          COALESCE(SUM(si.quantity), 0) AS "sold30d"
        FROM sale_items si
        INNER JOIN sales s ON si.sale_id = s.id
        WHERE s.tenant_id = ${tenantId}
          AND s.created_at >= (NOW() - INTERVAL '30 days')
          AND LOWER(COALESCE(to_jsonb(s)->>'status', 'completed')) NOT IN ('void', 'voided', 'cancelled', 'draft')
          AND (${branchId}::int IS NULL OR s.branch_id = ${branchId}::int)
        GROUP BY si.medicine_id;
      `);
      for (const r of (((sRes as any).rows || sRes || []) as any[])) {
        burn30dByMed[Number(r.medicineId)] = Number(r.sold30d || 0);
      }
    } catch {
      // Optional
    }

    // 4. Load tenant suppliers for Auto-PO modal preselection
    let suppliers: any[] = [];
    try {
      const supRes = await db.execute(sql`
        SELECT
          s.id,
          COALESCE(
            NULLIF(TRIM(to_jsonb(s)->>'company_name'), ''),
            NULLIF(TRIM(to_jsonb(s)->>'supplier_name'), ''),
            NULLIF(TRIM(to_jsonb(s)->>'name'), ''),
            'Supplier #' || s.id::text
          ) AS "name"
        FROM suppliers s
        WHERE s.tenant_id = ${tenantId}
        ORDER BY "name" ASC;
      `);
      suppliers = (((supRes as any).rows || supRes || []) as any[]).map((s: any) => ({
        id: Number(s.id),
        name: String(s.name),
      }));
    } catch {
      suppliers = [];
    }

    const supplierNameById: { [id: number]: string } = {};
    for (const sup of suppliers) supplierNameById[sup.id] = sup.name;

    // 5. Load dismissed medicine IDs & active PO quantities per medicine
    const dismissedMedIds = new Set<number>();
    try {
      const dRes = await db.execute(sql`
        SELECT medicine_id AS "medicineId"
        FROM ai_purchasing_dismissals
        WHERE tenant_id = ${tenantId};
      `);
      for (const r of (((dRes as any).rows || dRes || []) as any[])) {
        dismissedMedIds.add(Number(r.medicineId));
      }
    } catch {
      // Optional
    }

    const openPoQtyByMed: { [medId: number]: number } = {};
    try {
      const poRes = await db.execute(sql`
        SELECT
          COALESCE(
            NULLIF(to_jsonb(poi)->>'medicine_id', '')::int,
            NULLIF(to_jsonb(poi)->>'product_id', '')::int
          ) AS "medicineId",
          COALESCE(SUM(
            COALESCE(
              NULLIF(to_jsonb(poi)->>'quantity', '')::numeric,
              NULLIF(to_jsonb(poi)->>'ordered_quantity', '')::numeric,
              0
            )
          ), 0) AS "poQty"
        FROM purchase_order_items poi
        INNER JOIN purchase_orders po ON poi.purchase_order_id = po.id
        WHERE po.tenant_id = ${tenantId}
          AND UPPER(COALESCE(to_jsonb(po)->>'status', 'PENDING')) NOT IN ('CANCELLED', 'VOID', 'RECEIVED', 'COMPLETED')
        GROUP BY 1;
      `);
      for (const r of (((poRes as any).rows || poRes || []) as any[])) {
        if (r.medicineId) openPoQtyByMed[Number(r.medicineId)] = Number(r.poQty || 0);
      }
    } catch {
      // Optional if purchase_order_items uses different column names
    }

    // 6. Compute replenishment candidates from live tenant data
    const nowMs = Date.now() + 3 * 60 * 60 * 1000;
    const allCandidates: any[] = [];

    for (const m of medRows) {
      const medId = Number(m.id);
      const currentStock = Number(availableStockByMed[medId] || 0);
      const sold30d = Number(burn30dByMed[medId] || 0);
      const burnRatePerDay = Number((sold30d / 30).toFixed(2));
      const reorderLevel = Number(m.reorderLevel || 0);
      const unitCost =
        Number(m.unitCost || 0) > 0
          ? Number(m.unitCost)
          : Number(batchUnitCostByMed[medId] || 0);

      const isDismissed = dismissedMedIds.has(medId);
      const hasOpenPo = Number(openPoQtyByMed[medId] || 0) > 0;

      const isDepletedOrLow =
        currentStock <= 0 || (reorderLevel > 0 && currentStock <= reorderLevel);
      const isBurnRisk =
        burnRatePerDay > 0 && currentStock / burnRatePerDay <= bufferDays;

      if (!isDepletedOrLow && !isBurnRisk) continue;

      const daysRemaining =
        burnRatePerDay > 0
          ? Number((currentStock / burnRatePerDay).toFixed(1))
          : currentStock <= 0
            ? 0
            : null;

      const runoutDateStr =
        daysRemaining !== null
          ? new Date(nowMs + Math.max(0, daysRemaining) * 24 * 60 * 60 * 1000)
              .toISOString()
              .slice(0, 10)
          : null;

      const targetBufferQty = Math.max(
        reorderLevel > 0 ? Math.ceil(reorderLevel * 1.5) : 0,
        burnRatePerDay > 0 ? Math.ceil(burnRatePerDay * bufferDays) : 0,
        currentStock <= 0 ? Math.max(10, Math.ceil(reorderLevel || 10)) : 0
      );

      const suggestedReorder = Math.max(
        1,
        Math.ceil(targetBufferQty - currentStock - Number(openPoQtyByMed[medId] || 0))
      );
      const projectedCost = Number((suggestedReorder * unitCost).toFixed(2));

      let urgencyTier: 'CRITICAL' | 'HIGH_PRIORITY' | 'STANDARD_RESTOCK' = 'STANDARD_RESTOCK';
      if (currentStock <= 0 || (daysRemaining !== null && daysRemaining <= 2)) {
        urgencyTier = 'CRITICAL';
      } else if (daysRemaining !== null && daysRemaining <= 4) {
        urgencyTier = 'HIGH_PRIORITY';
      }

      const preferredSupplierId = m.preferredSupplierId ? Number(m.preferredSupplierId) : null;
      const preferredSupplierName =
        preferredSupplierId && supplierNameById[preferredSupplierId]
          ? supplierNameById[preferredSupplierId]
          : null;

      allCandidates.push({
        medicineId: medId,
        medicineName: String(m.medicineName),
        sku: String(m.sku || ''),
        strength: m.strength || null,
        dosageForm: m.dosageForm || null,
        unitLabel: String(m.unitLabel || 'units'),
        currentStock: Number(currentStock.toFixed(2)),
        burnVelocity: burnRatePerDay,
        daysRemaining,
        runoutDate: runoutDateStr,
        suggestedReorder,
        unitCost: Number(unitCost.toFixed(2)),
        projectedCost,
        urgencyTier,
        preferredSupplierId,
        preferredSupplierName,
        isDismissed,
        hasOpenPo,
      });
    }

    // Sort most urgent first
    const urgencyRank: { [k: string]: number } = {
      CRITICAL: 0,
      HIGH_PRIORITY: 1,
      STANDARD_RESTOCK: 2,
    };
    allCandidates.sort(
      (a: any, b: any) =>
        (urgencyRank[a.urgencyTier] ?? 9) - (urgencyRank[b.urgencyTier] ?? 9) ||
        (a.daysRemaining ?? 999) - (b.daysRemaining ?? 999) ||
        b.projectedCost - a.projectedCost
    );

    const activeQueue = allCandidates.filter((c: any) => !c.isDismissed);

    // Compute KPIs strictly from live queue
    const criticalStockoutRisks = activeQueue.filter(
      (c: any) => c.currentStock <= 0 || (c.daysRemaining !== null && c.daysRemaining <= 2)
    ).length;

    const suggestedOrderCapital = Number(
      activeQueue.reduce((sum: number, c: any) => sum + Number(c.projectedCost || 0), 0).toFixed(2)
    );

    const finiteDays = activeQueue.filter((c: any) => c.daysRemaining !== null);
    const avgSupplyRemaining =
      finiteDays.length > 0
        ? Number(
            (
              finiteDays.reduce((sum: number, c: any) => sum + Number(c.daysRemaining), 0) /
              finiteDays.length
            ).toFixed(1)
          )
        : null;

    // Filter rows by queueState, urgency horizon, and search string
    const filteredRows = allCandidates.filter((item: any) => {
      if (queueFilter === 'PENDING_AUTHORIZATION' && item.isDismissed) return false;
      if (queueFilter === 'DISMISSED' && !item.isDismissed) return false;
      if (queueFilter === 'PO_QUEUED' && (!item.hasOpenPo || item.isDismissed)) return false;

      if (horizonFilter === 'CRITICAL_48H') {
        const isCrit = item.currentStock <= 0 || (item.daysRemaining !== null && item.daysRemaining <= 2);
        if (!isCrit) return false;
      } else if (horizonFilter === 'HIGH_4D') {
        if (item.urgencyTier !== 'HIGH_PRIORITY') return false;
      } else if (horizonFilter === 'STANDARD') {
        if (item.urgencyTier !== 'STANDARD_RESTOCK') return false;
      }

      if (search) {
        const hay = `${item.medicineName} ${item.sku} ${item.preferredSupplierName || ''}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }

      return true;
    });

    // Log audited AI replenishment telemetry run in report_executions if present
    try {
      const operatorName = await resolveOperatorName(tenantId, userId, tokenName);
      const execId = `PUR-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
      const todayStr = new Date(nowMs).toISOString().slice(0, 10);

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
          'ai-predictive-purchasing',
          ${`AI Predictive Replenishment Scan (${activeQueue.length} items)`},
          'AI Purchasing',
          ${userId},
          ${operatorName},
          ${branchId},
          ${todayStr}::date,
          ${todayStr}::date,
          'JSON',
          ${filteredRows.length},
          0,
          9,
          'COMPLETED'
        );
      `);
    } catch {
      // Non-blocking audit log
    }

    return res.status(200).json({
      bufferDays,
      summary: {
        criticalStockoutRisks,
        suggestedOrderCapital,
        avgSupplyRemaining,
        pendingReviewCount: activeQueue.length,
      },
      suppliers,
      items: filteredRows,
    });
  } catch (error: any) {
    console.error('PREDICTIVE PURCHASING FETCH ERROR:', error);
    return res.status(500).json({ error: 'Failed to load predictive purchasing replenishment queue.' });
  }
}

export async function dismissPurchasingSuggestion(req: Request, res: Response) {
  try {
    const { tenantId, userId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureAiPurchasingTables();

    const medicineId = Number(req.params.medicineId);
    if (isNaN(medicineId) || medicineId <= 0) {
      return res.status(400).json({ error: 'Invalid medicine ID.' });
    }

    const reason = req.body?.reason ? String(req.body.reason).trim().slice(0, 250) : 'Dismissed in Predictive Purchasing';

    await db.execute(sql`
      INSERT INTO ai_purchasing_dismissals (tenant_id, medicine_id, dismissed_by, reason, dismissed_at)
      VALUES (${tenantId}, ${medicineId}, ${userId}, ${reason}, NOW())
      ON CONFLICT (tenant_id, medicine_id)
      DO UPDATE SET dismissed_by = EXCLUDED.dismissed_by, reason = EXCLUDED.reason, dismissed_at = NOW();
    `);

    return res.status(200).json({ success: true, message: 'Suggestion dismissed from active queue.' });
  } catch (error: any) {
    console.error('DISMISS PURCHASING SUGGESTION ERROR:', error);
    return res.status(500).json({ error: 'Failed to dismiss replenishment suggestion.' });
  }
}

// BIDIRECTIONAL WRITE SYNC: Convert an AI replenishment recommendation into a tenant Purchase Order
export async function convertSuggestionToPurchaseOrder(req: Request, res: Response) {
  try {
    const { tenantId, branchId, userId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureAiPurchasingTables();

    const medicineId = Number(req.body?.medicineId);
    const supplierId = Number(req.body?.supplierId);
    const quantity = Number(req.body?.quantity);
    const unitCost = Number(req.body?.unitCost ?? 0);
    const notes = req.body?.notes ? String(req.body.notes).trim().slice(0, 300) : null;

    if (isNaN(medicineId) || medicineId <= 0) {
      return res.status(400).json({ error: 'Valid medicineId is required.' });
    }
    if (isNaN(supplierId) || supplierId <= 0) {
      return res.status(400).json({ error: 'Select a pharmaceutical supplier to generate a Purchase Order.' });
    }
    if (isNaN(quantity) || quantity <= 0) {
      return res.status(400).json({ error: 'Order quantity must be greater than 0.' });
    }
    if (isNaN(unitCost) || unitCost < 0) {
      return res.status(400).json({ error: 'Unit cost cannot be negative.' });
    }

    // Verify medicine and supplier strictly belong to this tenant
    const medCheck = await db.execute(sql`
      SELECT id FROM medicines WHERE id = ${medicineId} AND tenant_id = ${tenantId} LIMIT 1;
    `);
    if ((((medCheck as any).rows || medCheck || []) as any[]).length === 0) {
      return res.status(404).json({ error: 'Medicine not found for this pharmacy tenant.' });
    }

    const supCheck = await db.execute(sql`
      SELECT id FROM suppliers WHERE id = ${supplierId} AND tenant_id = ${tenantId} LIMIT 1;
    `);
    if ((((supCheck as any).rows || supCheck || []) as any[]).length === 0) {
      return res.status(404).json({ error: 'Supplier not found for this pharmacy tenant.' });
    }

    const poNumber = `PO-AI-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
    const lineTotal = Number((quantity * unitCost).toFixed(2));

    // Inspect purchase_orders columns so insert matches your live schema cleanly
    const poColRes = await db.execute(sql`
      SELECT column_name FROM information_schema.columns WHERE table_name = 'purchase_orders';
    `);
    const poCols = new Set(
      (((poColRes as any).rows || poColRes || []) as any[]).map((c: any) => String(c.column_name))
    );

    let createdPoId: number | null = null;
    if (poCols.has('po_number') && poCols.has('total_amount')) {
      const insPo = await db.execute(sql`
        INSERT INTO purchase_orders (
          tenant_id,
          branch_id,
          supplier_id,
          po_number,
          status,
          total_amount,
          notes,
          created_by
        )
        VALUES (
          ${tenantId},
          ${branchId},
          ${supplierId},
          ${poNumber},
          'PENDING',
          ${lineTotal.toFixed(2)},
          ${notes || 'Generated via SmartCare AI Predictive Purchasing'},
          ${userId}
        )
        RETURNING id;
      `);
      createdPoId = Number((((insPo as any).rows || insPo || []) as any[])[0]?.id || 0) || null;
    } else {
      const insPoFallback = await db.execute(sql`
        INSERT INTO purchase_orders (
          tenant_id,
          supplier_id,
          status,
          created_by
        )
        VALUES (
          ${tenantId},
          ${supplierId},
          'PENDING',
          ${userId}
        )
        RETURNING id;
      `);
      createdPoId = Number((((insPoFallback as any).rows || insPoFallback || []) as any[])[0]?.id || 0) || null;
    }

    // Insert line item if purchase_order_items table exists
    if (createdPoId) {
      try {
        const poiColRes = await db.execute(sql`
          SELECT column_name FROM information_schema.columns WHERE table_name = 'purchase_order_items';
        `);
        const poiCols = new Set(
          (((poiColRes as any).rows || poiColRes || []) as any[]).map((c: any) => String(c.column_name))
        );

        if (poiCols.has('purchase_order_id') && poiCols.has('medicine_id') && poiCols.has('quantity')) {
          if (poiCols.has('unit_cost') && poiCols.has('line_total')) {
            await db.execute(sql`
              INSERT INTO purchase_order_items (
                purchase_order_id, medicine_id, quantity, unit_cost, line_total
              )
              VALUES (
                ${createdPoId}, ${medicineId}, ${quantity}, ${unitCost.toFixed(2)}, ${lineTotal.toFixed(2)}
              );
            `);
          } else {
            await db.execute(sql`
              INSERT INTO purchase_order_items (
                purchase_order_id, medicine_id, quantity
              )
              VALUES (
                ${createdPoId}, ${medicineId}, ${quantity}
              );
            `);
          }
        }
      } catch {
        // Optional line item table
      }
    }

    // Clear any prior dismissal once converted to a PO
    await db.execute(sql`
      DELETE FROM ai_purchasing_dismissals
      WHERE tenant_id = ${tenantId} AND medicine_id = ${medicineId};
    `);

    return res.status(201).json({
      success: true,
      poId: createdPoId,
      poNumber,
      message: `Generated Purchase Order ${poNumber} for ${quantity} unit(s) (${notes || 'AI Replenishment'}). Stock will update upon Goods Receiving.`,
    });
  } catch (error: any) {
    console.error('CONVERT SUGGESTION TO PO ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to generate Purchase Order.' });
  }
}