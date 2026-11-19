import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';

let tillTablesReady = false;

async function ensureTillTables() {
  if (tillTablesReady) return;

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS pos_terminals (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      branch_id INTEGER,
      terminal_code VARCHAR(64) NOT NULL,
      register_name VARCHAR(140) NOT NULL,
      station_zone VARCHAR(120) DEFAULT 'Dispensing Counter',
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_pos_terminals_tenant
    ON pos_terminals (tenant_id, id ASC);
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS cash_register_shifts (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      branch_id INTEGER,
      terminal_id INTEGER,
      shift_number VARCHAR(64) NOT NULL,
      register_name VARCHAR(140) NOT NULL,
      operational_date DATE NOT NULL DEFAULT CURRENT_DATE,
      cashier_user_id INTEGER,
      cashier_name VARCHAR(255),
      cashier_role VARCHAR(100),
      cashier_email VARCHAR(255),
      opening_float NUMERIC(14, 2) NOT NULL DEFAULT 0,
      cash_sales_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
      cash_refunds_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
      safe_drops_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
      expected_cash NUMERIC(14, 2) NOT NULL DEFAULT 0,
      physical_count NUMERIC(14, 2),
      cash_variance NUMERIC(14, 2),
      status VARCHAR(40) NOT NULL DEFAULT 'OPEN',
      variance_notes TEXT,
      opened_at TIMESTAMP DEFAULT NOW(),
      closed_at TIMESTAMP,
      closed_by INTEGER,
      closed_by_name VARCHAR(255),
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    ALTER TABLE cash_register_shifts ADD COLUMN IF NOT EXISTS terminal_id INTEGER;
    ALTER TABLE cash_register_shifts ADD COLUMN IF NOT EXISTS cashier_role VARCHAR(100);
    ALTER TABLE cash_register_shifts ADD COLUMN IF NOT EXISTS cashier_email VARCHAR(255);
    ALTER TABLE cash_register_shifts ADD COLUMN IF NOT EXISTS safe_drops_total NUMERIC(14, 2) NOT NULL DEFAULT 0;
    ALTER TABLE cash_register_shifts ADD COLUMN IF NOT EXISTS closed_by_name VARCHAR(255);
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS till_safe_drops (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      branch_id INTEGER,
      shift_id INTEGER NOT NULL,
      terminal_id INTEGER,
      amount NUMERIC(14, 2) NOT NULL,
      drop_type VARCHAR(32) NOT NULL DEFAULT 'SAFE_DROP',
      reference_note TEXT,
      recorded_by INTEGER,
      recorded_by_name VARCHAR(255),
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_till_safe_drops_tenant_shift
    ON till_safe_drops (tenant_id, shift_id);
  `);

  tillTablesReady = true;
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

async function resolveBranches(tenantId: number) {
  try {
    const res = await db.execute(sql`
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
    return (((res as any).rows || res || []) as any[]).map((b: any) => ({
      id: Number(b.id),
      name: String(b.name),
    }));
  } catch {
    return [];
  }
}

async function resolveStaff(tenantId: number) {
  try {
    const res = await db.execute(sql`
      SELECT
        u.id,
        COALESCE(
          NULLIF(TRIM(to_jsonb(u)->>'full_name'), ''),
          NULLIF(TRIM(to_jsonb(u)->>'name'), ''),
          NULLIF(TRIM(CONCAT(COALESCE(to_jsonb(u)->>'first_name', ''), ' ', COALESCE(to_jsonb(u)->>'last_name', ''))), ''),
          NULLIF(TRIM(to_jsonb(u)->>'email'), ''),
          'Staff #' || u.id::text
        ) AS "fullName",
        UPPER(COALESCE(NULLIF(TRIM(to_jsonb(u)->>'role'), ''), NULLIF(TRIM(to_jsonb(u)->>'user_role'), ''), 'STAFF')) AS "role",
        COALESCE(to_jsonb(u)->>'email', '') AS "email"
      FROM users u
      WHERE u.tenant_id = ${tenantId}
        AND LOWER(COALESCE(to_jsonb(u)->>'is_active', 'true')) NOT IN ('false', '0', 'f')
      ORDER BY u.id ASC;
    `);
    return (((res as any).rows || res || []) as any[]).map((u: any) => ({
      id: Number(u.id),
      fullName: String(u.fullName),
      role: String(u.role || 'STAFF'),
      email: String(u.email || ''),
    }));
  } catch {
    return [];
  }
}

async function computeShiftCashSales(
  tenantId: number,
  cashierUserId: number | null,
  openedAt: string | null,
  closedAt: string | null
): Promise<number> {
  if (!openedAt) return 0;
  try {
    const endBound = closedAt || new Date().toISOString();
    const res = await db.execute(sql`
      SELECT COALESCE(SUM(
        COALESCE(
          (to_jsonb(p)->>'amount')::numeric,
          (to_jsonb(s)->>'total')::numeric,
          (to_jsonb(s)->>'total_amount')::numeric,
          0
        )
      ), 0) AS "cashTotal"
      FROM sales s
      LEFT JOIN payments p ON p.sale_id = s.id
      WHERE s.tenant_id = ${tenantId}
        AND s.created_at >= ${openedAt}::timestamp
        AND s.created_at <= ${endBound}::timestamp
        AND LOWER(COALESCE(to_jsonb(s)->>'status', 'completed')) NOT IN ('void', 'voided', 'cancelled', 'draft')
        AND (
          LOWER(COALESCE(to_jsonb(p)->>'payment_method', to_jsonb(s)->>'payment_method', '')) IN ('cash', 'physical_cash')
          OR (
            to_jsonb(p)->>'payment_method' IS NULL
            AND LOWER(COALESCE(to_jsonb(s)->>'payment_method', '')) = 'cash'
          )
        )
        AND (${cashierUserId}::int IS NULL OR s.cashier_id = ${cashierUserId}::int);
    `);
    return Number((((res as any).rows || res || []) as any[])[0]?.cashTotal || 0);
  } catch {
    return 0;
  }
}

async function buildSnapshotForTenant(tenantId: number, currentUserId: number | null) {
  const [branches, staff, termRes, shiftRes, dropRes] = await Promise.all([
    resolveBranches(tenantId),
    resolveStaff(tenantId),
    db.execute(sql`
      SELECT
        t.id,
        t.branch_id AS "branchId",
        t.terminal_code AS "terminalCode",
        t.register_name AS "registerName",
        t.station_zone AS "stationZone",
        t.is_active AS "isActive"
      FROM pos_terminals t
      WHERE t.tenant_id = ${tenantId} AND t.is_active = TRUE
      ORDER BY t.id ASC;
    `),
    db.execute(sql`
      SELECT *
      FROM cash_register_shifts
      WHERE tenant_id = ${tenantId}
      ORDER BY opened_at DESC, id DESC
      LIMIT 200;
    `),
    db.execute(sql`
      SELECT
        shift_id AS "shiftId",
        COALESCE(SUM(amount), 0) AS "droppedTotal"
      FROM till_safe_drops
      WHERE tenant_id = ${tenantId}
      GROUP BY shift_id;
    `),
  ]);

  const branchNameById: { [id: number]: string } = {};
  for (const b of branches) branchNameById[b.id] = b.name;

  const dropsByShift: { [shiftId: number]: number } = {};
  for (const d of (((dropRes as any).rows || dropRes || []) as any[])) {
    dropsByShift[Number(d.shiftId)] = Number(d.droppedTotal || 0);
  }

  const rawShifts = (((shiftRes as any).rows || shiftRes || []) as any[]);
  const enrichedShifts: any[] = [];

  for (const s of rawShifts) {
    const sid = Number(s.id);
    const isOpen = String(s.status || '').toUpperCase() === 'OPEN';
    const openingFloat = Number(s.opening_float || 0);
    const safeDrops = Math.max(
      Number(s.safe_drops_total || 0),
      Number(dropsByShift[sid] || 0)
    );

    const liveCashSales = isOpen
      ? await computeShiftCashSales(
          tenantId,
          s.cashier_user_id ? Number(s.cashier_user_id) : null,
          s.opened_at ? String(s.opened_at) : null,
          null
        )
      : Number(s.cash_sales_total || 0);

    const cashSalesTotal = liveCashSales > 0 ? liveCashSales : Number(s.cash_sales_total || 0);
    const cashRefunds = Number(s.cash_refunds_total || 0);
    const expectedCash = Number((openingFloat + cashSalesTotal - cashRefunds - safeDrops).toFixed(2));
    const physicalCount =
      s.physical_count !== null && s.physical_count !== undefined ? Number(s.physical_count) : null;
    const cashVariance =
      physicalCount !== null
        ? Number((physicalCount - expectedCash).toFixed(2))
        : s.cash_variance !== null && s.cash_variance !== undefined
          ? Number(s.cash_variance)
          : null;

    enrichedShifts.push({
      id: sid,
      branchId: s.branch_id ? Number(s.branch_id) : null,
      branchName:
        s.branch_id && branchNameById[Number(s.branch_id)]
          ? branchNameById[Number(s.branch_id)]
          : 'Main Dispensary',
      terminalId: s.terminal_id ? Number(s.terminal_id) : null,
      shiftNumber: String(s.shift_number),
      registerName: String(s.register_name),
      operationalDate: String(s.operational_date || s.opened_at || '').slice(0, 10),
      cashierUserId: s.cashier_user_id ? Number(s.cashier_user_id) : null,
      cashierName: String(s.cashier_name || 'Dispenser'),
      cashierRole: String(s.cashier_role || 'STAFF'),
      cashierEmail: String(s.cashier_email || ''),
      openingFloat,
      cashSalesTotal,
      cashRefunds,
      safeDropsTotal: safeDrops,
      expectedCash,
      physicalCount,
      cashVariance,
      status: String(s.status || 'OPEN').toUpperCase(),
      openedAt: s.opened_at,
      closedAt: s.closed_at || null,
      closedByName: s.closed_by_name || null,
    });
  }

  const openShiftByTerminalId: { [termId: number]: any } = {};
  for (const sh of enrichedShifts) {
    if (sh.status === 'OPEN' && sh.terminalId && !openShiftByTerminalId[sh.terminalId]) {
      openShiftByTerminalId[sh.terminalId] = sh;
    }
  }

  const terminals = (((termRes as any).rows || termRes || []) as any[]).map((t: any) => {
    const tid = Number(t.id);
    const activeShift = openShiftByTerminalId[tid] || null;
    return {
      id: tid,
      branchId: t.branch_id ? Number(t.branch_id) : null,
      branchName:
        t.branch_id && branchNameById[Number(t.branch_id)]
          ? branchNameById[Number(t.branch_id)]
          : 'Main Dispensary',
      terminalCode: String(t.terminalCode),
      registerName: String(t.registerName),
      stationZone: String(t.stationZone || 'Dispensing Counter'),
      activeShift,
    };
  });

  const openShifts = enrichedShifts.filter((s) => s.status === 'OPEN');
  const closedShifts = enrichedShifts.filter((s) => s.status !== 'OPEN');

  const livePosCashSales = openShifts.reduce((sum, s) => sum + s.cashSalesTotal, 0);
  const totalDrawerLiquidity = openShifts.reduce((sum, s) => sum + s.expectedCash, 0);

  const reconciledCash = closedShifts.reduce(
    (sum, s) => sum + Number(s.physicalCount ?? s.expectedCash ?? 0),
    0
  );
  const netDriftVariance = closedShifts.reduce(
    (sum, s) => sum + Number(s.cashVariance || 0),
    0
  );
  const auditedBreachesCount = closedShifts.filter(
    (s) => Math.abs(Number(s.cashVariance || 0)) > 50 || s.status === 'DISCREPANCY'
  ).length;

  const myActiveSession =
    openShifts.find((s) => currentUserId && s.cashierUserId === currentUserId) ||
    openShifts[0] ||
    null;

  return {
    branches,
    staff,
    terminals,
    shifts: enrichedShifts,
    myActiveSession,
    registerKpis: {
      totalTerminalsCount: terminals.length,
      activeSessionsCount: openShifts.length,
      livePosCashSales: Number(livePosCashSales.toFixed(2)),
      totalDrawerLiquidity: Number(totalDrawerLiquidity.toFixed(2)),
    },
    shiftKpis: {
      activeSessionsCount: openShifts.length,
      reconciledCash: Number(reconciledCash.toFixed(2)),
      netDriftVariance: Number(netDriftVariance.toFixed(2)),
      auditedBreachesCount,
      totalRecordedShifts: enrichedShifts.length,
    },
  };
}

export async function getRegistersSnapshot(req: Request, res: Response) {
  try {
    const { tenantId, userId } = resolveAuthContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized: Enterprise context missing.' });
    await ensureTillTables();

    const snap = await buildSnapshotForTenant(tenantId, userId);
    return res.status(200).json(snap);
  } catch (error: any) {
    console.error('REGISTERS SNAPSHOT ERROR:', error);
    return res.status(500).json({ error: 'Failed to load POS cash drawer registers.' });
  }
}

export async function registerPosTerminal(req: Request, res: Response) {
  try {
    const { tenantId, branchId: defaultBranchId } = resolveAuthContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized: Enterprise context missing.' });
    await ensureTillTables();

    const registerName = String(req.body?.registerName || '').trim().slice(0, 140);
    const terminalCode = String(req.body?.terminalCode || '').trim().toUpperCase().slice(0, 64);
    const stationZone = String(req.body?.stationZone || 'Dispensing Counter').trim().slice(0, 120);
    const chosenBranchId = req.body?.branchId ? Number(req.body.branchId) : defaultBranchId;

    if (!registerName) {
      return res.status(400).json({ error: 'Register / Till name is required.' });
    }

    const code = terminalCode || `PH-TERM-${Math.floor(100 + Math.random() * 900)}`;

    const ins = await db.execute(sql`
      INSERT INTO pos_terminals (tenant_id, branch_id, terminal_code, register_name, station_zone, is_active)
      VALUES (${tenantId}, ${chosenBranchId}, ${code}, ${registerName}, ${stationZone}, TRUE)
      RETURNING id, terminal_code AS "terminalCode", register_name AS "registerName";
    `);

    return res.status(201).json({
      success: true,
      message: `Registered pharmacy POS terminal ${registerName} (${code}).`,
      terminal: (((ins as any).rows || ins || []) as any[])[0],
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to register POS terminal.' });
  }
}

export async function openTillShiftSession(req: Request, res: Response) {
  try {
    const { tenantId, branchId: defaultBranchId, userId, tokenName } = resolveAuthContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized: Enterprise context missing.' });
    await ensureTillTables();

    const terminalId = req.body?.terminalId ? Number(req.body.terminalId) : null;
    const openingFloat = Number(req.body?.openingFloat ?? 0);
    const cashierUserId = req.body?.cashierUserId ? Number(req.body.cashierUserId) : userId;

    if (isNaN(openingFloat) || openingFloat < 0) {
      return res.status(400).json({ error: 'Starting cash float must be 0 or greater.' });
    }

    let registerName = String(req.body?.registerName || '').trim();
    let targetBranchId = req.body?.branchId ? Number(req.body.branchId) : defaultBranchId;

    if (terminalId) {
      const tRes = await db.execute(sql`
        SELECT id, branch_id, register_name FROM pos_terminals
        WHERE id = ${terminalId} AND tenant_id = ${tenantId} AND is_active = TRUE
        LIMIT 1;
      `);
      const term = (((tRes as any).rows || tRes || []) as any[])[0];
      if (!term) {
        return res.status(404).json({ error: 'POS terminal not found for this pharmacy tenant.' });
      }
      registerName = registerName || String(term.register_name);
      targetBranchId = term.branch_id ? Number(term.branch_id) : targetBranchId;

      const existingOpen = await db.execute(sql`
        SELECT id FROM cash_register_shifts
        WHERE tenant_id = ${tenantId} AND terminal_id = ${terminalId} AND status = 'OPEN'
        LIMIT 1;
      `);
      if ((((existingOpen as any).rows || existingOpen || []) as any[]).length > 0) {
        return res.status(409).json({ error: 'This terminal already has an active open shift.' });
      }
    }

    if (!registerName) {
      return res.status(400).json({ error: 'Select or enter a cash register / till.' });
    }

    const staffList = await resolveStaff(tenantId);
    const chosenStaff = staffList.find((s) => s.id === cashierUserId) || null;
    const cashierName = chosenStaff ? chosenStaff.fullName : tokenName || 'Dispenser';
    const cashierRole = chosenStaff ? chosenStaff.role : 'STAFF';
    const cashierEmail = chosenStaff ? chosenStaff.email : '';

    const todayStr = new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);
    const shiftNumber = `${Math.floor(10 + Math.random() * 89)}`;

    const ins = await db.execute(sql`
      INSERT INTO cash_register_shifts (
        tenant_id, branch_id, terminal_id, shift_number, register_name, operational_date,
        cashier_user_id, cashier_name, cashier_role, cashier_email,
        opening_float, cash_sales_total, cash_refunds_total, safe_drops_total,
        expected_cash, status
      )
      VALUES (
        ${tenantId},
        ${targetBranchId},
        ${terminalId},
        ${shiftNumber},
        ${registerName},
        ${todayStr}::date,
        ${chosenStaff ? chosenStaff.id : userId},
        ${cashierName},
        ${cashierRole},
        ${cashierEmail},
        ${openingFloat.toFixed(2)},
        0,
        0,
        0,
        ${openingFloat.toFixed(2)},
        'OPEN'
      )
      RETURNING id, shift_number AS "shiftNumber";
    `);

    const created = (((ins as any).rows || ins || []) as any[])[0];
    return res.status(201).json({
      success: true,
      message: `Opened Shift #${created.shiftNumber} on ${registerName} with float KES ${openingFloat.toFixed(2)}.`,
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to open shift float.' });
  }
}

export async function recordSafeDropAction(req: Request, res: Response) {
  try {
    const { tenantId, branchId, userId, tokenName } = resolveAuthContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized: Enterprise context missing.' });
    await ensureTillTables();

    const shiftId = Number(req.body?.shiftId);
    const amount = Number(req.body?.amount);
    const dropType = String(req.body?.dropType || 'SAFE_DROP').toUpperCase();
    const note = req.body?.note ? String(req.body.note).trim().slice(0, 250) : null;

    if (isNaN(shiftId) || shiftId <= 0 || isNaN(amount) || amount <= 0) {
      return res.status(400).json({ error: 'Valid open shift and positive drop amount are required.' });
    }

    const shRes = await db.execute(sql`
      SELECT * FROM cash_register_shifts
      WHERE id = ${shiftId} AND tenant_id = ${tenantId} AND status = 'OPEN'
      LIMIT 1;
    `);
    const shift = (((shRes as any).rows || shRes || []) as any[])[0];
    if (!shift) {
      return res.status(404).json({ error: 'Open shift not found for this pharmacy tenant.' });
    }

    await db.execute(sql`
      INSERT INTO till_safe_drops (
        tenant_id, branch_id, shift_id, terminal_id, amount, drop_type,
        reference_note, recorded_by, recorded_by_name
      )
      VALUES (
        ${tenantId},
        ${shift.branch_id || branchId},
        ${shiftId},
        ${shift.terminal_id || null},
        ${amount.toFixed(2)},
        ${dropType},
        ${note},
        ${userId},
        ${tokenName || null}
      );
    `);

    await db.execute(sql`
      UPDATE cash_register_shifts
      SET
        safe_drops_total = COALESCE(safe_drops_total, 0) + ${amount.toFixed(2)},
        expected_cash = GREATEST(0, COALESCE(expected_cash, 0) - ${amount.toFixed(2)}),
        updated_at = NOW()
      WHERE id = ${shiftId} AND tenant_id = ${tenantId};
    `);

    return res.status(200).json({
      success: true,
      message: `Recorded KES ${amount.toFixed(2)} safe drop/payout on Shift #${shift.shift_number}.`,
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to record safe drop.' });
  }
}

export async function reconcileAndCloseShift(req: Request, res: Response) {
  try {
    const { tenantId, userId, tokenName } = resolveAuthContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized: Enterprise context missing.' });
    await ensureTillTables();

    const shiftId = Number(req.body?.shiftId);
    const physicalCount = Number(req.body?.physicalCount);
    const notes = req.body?.notes ? String(req.body.notes).trim().slice(0, 300) : null;

    if (isNaN(shiftId) || shiftId <= 0 || isNaN(physicalCount) || physicalCount < 0) {
      return res.status(400).json({ error: 'Valid shift ID and counted physical cash are required.' });
    }

    const shRes = await db.execute(sql`
      SELECT * FROM cash_register_shifts
      WHERE id = ${shiftId} AND tenant_id = ${tenantId} AND status = 'OPEN'
      LIMIT 1;
    `);
    const shift = (((shRes as any).rows || shRes || []) as any[])[0];
    if (!shift) {
      return res.status(404).json({ error: 'Open shift not found.' });
    }

    const liveCashSales = await computeShiftCashSales(
      tenantId,
      shift.cashier_user_id ? Number(shift.cashier_user_id) : null,
      shift.opened_at ? String(shift.opened_at) : null,
      null
    );
    const cashSalesTotal = liveCashSales > 0 ? liveCashSales : Number(shift.cash_sales_total || 0);
    const openingFloat = Number(shift.opening_float || 0);
    const safeDrops = Number(shift.safe_drops_total || 0);
    const refunds = Number(shift.cash_refunds_total || 0);
    const expectedCash = Number((openingFloat + cashSalesTotal - refunds - safeDrops).toFixed(2));
    const variance = Number((physicalCount - expectedCash).toFixed(2));
    const nextStatus = Math.abs(variance) <= 50 ? 'BALANCED' : 'DISCREPANCY';

    await db.execute(sql`
      UPDATE cash_register_shifts
      SET
        cash_sales_total = ${cashSalesTotal.toFixed(2)},
        expected_cash = ${expectedCash.toFixed(2)},
        physical_count = ${physicalCount.toFixed(2)},
        cash_variance = ${variance.toFixed(2)},
        status = ${nextStatus},
        variance_notes = COALESCE(${notes}, variance_notes),
        closed_at = NOW(),
        closed_by = ${userId},
        closed_by_name = ${tokenName || null},
        updated_at = NOW()
      WHERE id = ${shiftId} AND tenant_id = ${tenantId};
    `);

    return res.status(200).json({
      success: true,
      message: `Shift #${shift.shift_number} reconciled & closed (Variance: KES ${variance.toFixed(2)}).`,
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to close shift.' });
  }
}