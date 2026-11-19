import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';

let zReportTablesInitialized = false;

async function ensureZReportTables() {
  if (zReportTablesInitialized) return;

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS cash_register_shifts (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      branch_id INTEGER,
      shift_number VARCHAR(64) NOT NULL,
      register_name VARCHAR(120) NOT NULL,
      operational_date DATE NOT NULL,
      cashier_user_id INTEGER,
      cashier_name VARCHAR(255),
      opening_float NUMERIC(14, 2) NOT NULL DEFAULT 0,
      cash_sales_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
      cash_refunds_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
      expected_cash NUMERIC(14, 2) NOT NULL DEFAULT 0,
      physical_count NUMERIC(14, 2),
      cash_variance NUMERIC(14, 2),
      status VARCHAR(40) NOT NULL DEFAULT 'OPEN',
      variance_notes TEXT,
      opened_at TIMESTAMP DEFAULT NOW(),
      closed_at TIMESTAMP,
      closed_by INTEGER,
      supervisor_user_id INTEGER,
      supervisor_name VARCHAR(255),
      supervisor_signed_at TIMESTAMP,
      variance_voucher_settlement_id INTEGER,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_cash_shifts_tenant_date
    ON cash_register_shifts (tenant_id, operational_date DESC, opened_at DESC);
  `);

  // Ensure treasury_settlements exists for bidirectional sync
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS treasury_settlements (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      branch_id INTEGER,
      document_number VARCHAR(64) NOT NULL,
      flow_direction VARCHAR(20) NOT NULL,
      payment_method VARCHAR(100) NOT NULL,
      clearing_channel VARCHAR(150) NOT NULL,
      reference_code VARCHAR(150),
      amount NUMERIC(14, 2) NOT NULL,
      supplier_id INTEGER,
      supplier_invoice_id INTEGER,
      origin_payment_id INTEGER,
      counterparty_name VARCHAR(255),
      counterparty_ref VARCHAR(150),
      description TEXT,
      clearing_status VARCHAR(40) DEFAULT 'POSTED_UNRECONCILED',
      reconciled_at TIMESTAMP,
      reconciled_by INTEGER,
      created_by INTEGER,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  zReportTablesInitialized = true;
}

function resolveAuthContext(req: Request) {
  const user = (req as any).user || {};
  const rawTenant = Number(user?.tenantId ?? req.body?.tenantId ?? 0);
  const rawBranch = Number(user?.branchId ?? req.body?.branchId ?? 0);
  const rawUser = Number(user?.userId ?? user?.id ?? req.body?.userId ?? 0);
  const role = String(user?.role || user?.userRole || '').toLowerCase();
  const displayName =
    user?.fullName ||
    user?.name ||
    (user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : '') ||
    user?.email ||
    (rawUser > 0 ? `Staff #${rawUser}` : 'Authorized Staff');

  return {
    tenantId: !isNaN(rawTenant) && rawTenant > 0 ? rawTenant : 0,
    branchId: !isNaN(rawBranch) && rawBranch > 0 ? rawBranch : null,
    userId: !isNaN(rawUser) && rawUser > 0 ? rawUser : null,
    role,
    displayName,
  };
}

function resolveOperationalDate(rawDate: any): string {
  const str = String(rawDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  // Default to current East Africa Time (UTC+3) operational date
  const nowEat = new Date(Date.now() + 3 * 60 * 60 * 1000);
  return nowEat.toISOString().slice(0, 10);
}

function classifyTenderBucket(method: string | null): 'cash' | 'mpesa' | 'card' | 'insurance' | 'bank' {
  const m = String(method || '').toLowerCase();
  if (m.includes('mpesa') || m.includes('m-pesa') || m.includes('mobile')) return 'mpesa';
  if (m.includes('card') || m.includes('pdq') || m.includes('visa') || m.includes('master')) return 'card';
  if (m.includes('insur') || m.includes('sha') || m.includes('nhif') || m.includes('claim')) return 'insurance';
  if (m.includes('bank') || m.includes('eft') || m.includes('rtgs') || m.includes('wire') || m.includes('cheque')) {
    return 'bank';
  }
  return 'cash';
}

async function computeShiftCashMovements(
  tenantId: number,
  operationalDate: string,
  openedAt: Date | string,
  closedAt: Date | string | null
) {
  const windowEnd = closedAt ? new Date(closedAt) : new Date();
  const windowStart = new Date(openedAt);

  let cashSales = 0;
  try {
    const payRes = await db.execute(sql`
      SELECT COALESCE(SUM(p.amount), 0) AS "cashSales"
      FROM payments p
      INNER JOIN sales s ON p.sale_id = s.id
      WHERE s.tenant_id = ${tenantId}
        AND LOWER(COALESCE(p.status, 'completed')) NOT IN ('failed', 'cancelled', 'void')
        AND LOWER(COALESCE(p.payment_method, 'cash')) LIKE '%cash%'
        AND (
          (p.created_at >= ${windowStart.toISOString()}::timestamp AND p.created_at <= ${windowEnd.toISOString()}::timestamp)
          OR DATE(p.created_at) = ${operationalDate}::date
        );
    `);
    const row = (((payRes as any).rows || payRes || []) as any[])[0];
    cashSales = Number(row?.cashSales || 0);
  } catch (err: any) {
    console.warn('Shift cash sales lookup warning:', err.message);
  }

  let cashRefunds = 0;
  try {
    const refRes = await db.execute(sql`
      SELECT COALESCE(SUM(tr.amount), 0) AS "cashRefunds"
      FROM treasury_refunds tr
      WHERE tr.tenant_id = ${tenantId}
        AND tr.refund_flow = 'AR_CUSTOMER_REFUND'
        AND (
          LOWER(COALESCE(tr.disbursement_method, '')) LIKE '%cash%'
          OR LOWER(COALESCE(tr.clearing_channel, '')) LIKE '%cash%'
        )
        AND DATE(tr.created_at) = ${operationalDate}::date;
    `);
    const row = (((refRes as any).rows || refRes || []) as any[])[0];
    cashRefunds = Number(row?.cashRefunds || 0);
  } catch {
    // treasury_refunds table may not be initialized yet
  }

  return { cashSales, cashRefunds };
}

export async function getZReportSummary(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureZReportTables();
    const operationalDate = resolveOperationalDate(req.query.date);

    // 1. Live Gross POS Sales & VAT for this tenant on operationalDate
    let grossPosSales = 0;
    let settledSalesCount = 0;
    let totalVat = 0;
    try {
      const salesRes = await db.execute(sql`
        SELECT
          COUNT(*)::int AS "salesCount",
          COALESCE(SUM(
            COALESCE(
              (to_jsonb(s)->>'total_amount')::numeric,
              (to_jsonb(s)->>'grand_total')::numeric,
              (to_jsonb(s)->>'total')::numeric,
              0
            )
          ), 0) AS "grossSales",
          COALESCE(SUM(
            COALESCE(
              (to_jsonb(s)->>'tax_amount')::numeric,
              (to_jsonb(s)->>'vat_amount')::numeric,
              (to_jsonb(s)->>'tax')::numeric,
              0
            )
          ), 0) AS "vatTotal"
        FROM sales s
        WHERE s.tenant_id = ${tenantId}
          AND DATE(s.created_at) = ${operationalDate}::date
          AND LOWER(COALESCE(to_jsonb(s)->>'status', 'completed')) NOT IN ('cancelled', 'void', 'draft');
      `);
      const sRow = (((salesRes as any).rows || salesRes || []) as any[])[0];
      grossPosSales = Number(sRow?.grossSales || 0);
      settledSalesCount = Number(sRow?.salesCount || 0);
      totalVat = Number(sRow?.vatTotal || 0);
    } catch (salesErr: any) {
      console.warn('Z-Report sales aggregation warning:', salesErr.message);
    }

    // 2. Live Multi-Tender Payment Breakdown (payments INNER JOIN sales on tenant_id)
    const channels = {
      cash: { amount: 0, count: 0 },
      mpesa: { amount: 0, count: 0, verifiedCallbacks: 0 },
      card: { amount: 0, count: 0 },
      insurance: { amount: 0, count: 0 },
      bank: { amount: 0, count: 0 },
    };

    try {
      const payRes = await db.execute(sql`
        SELECT
          p.payment_method AS "paymentMethod",
          COUNT(*)::int AS "txCount",
          COALESCE(SUM(p.amount), 0) AS "totalAmount"
        FROM payments p
        INNER JOIN sales s ON p.sale_id = s.id
        WHERE s.tenant_id = ${tenantId}
          AND DATE(p.created_at) = ${operationalDate}::date
          AND LOWER(COALESCE(p.status, 'completed')) NOT IN ('failed', 'cancelled', 'void')
        GROUP BY p.payment_method;
      `);
      const payRows: any[] = ((payRes as any).rows || payRes || []) as any[];
      for (const row of payRows) {
        const bucket = classifyTenderBucket(row.paymentMethod);
        channels[bucket].amount += Number(row.totalAmount || 0);
        channels[bucket].count += Number(row.txCount || 0);
      }
    } catch (payErr: any) {
      console.warn('Z-Report payments breakdown warning:', payErr.message);
    }

    // Include direct inbound AR receipts from treasury_settlements (e.g., Bank EFT / Insurance remittances not tied to POS origin_payment_id)
    try {
      const tsRes = await db.execute(sql`
        SELECT
          ts.payment_method AS "paymentMethod",
          ts.clearing_channel AS "clearingChannel",
          COUNT(*)::int AS "txCount",
          COALESCE(SUM(ts.amount), 0) AS "totalAmount"
        FROM treasury_settlements ts
        WHERE ts.tenant_id = ${tenantId}
          AND ts.flow_direction = 'INBOUND_AR'
          AND ts.origin_payment_id IS NULL
          AND DATE(ts.created_at) = ${operationalDate}::date
          AND ts.document_number NOT LIKE 'ZVAR-%'
        GROUP BY ts.payment_method, ts.clearing_channel;
      `);
      const tsRows: any[] = ((tsRes as any).rows || tsRes || []) as any[];
      for (const row of tsRows) {
        const bucket = classifyTenderBucket(row.clearingChannel || row.paymentMethod);
        channels[bucket].amount += Number(row.totalAmount || 0);
        channels[bucket].count += Number(row.txCount || 0);
      }
    } catch (tsErr: any) {
      console.warn('Z-Report treasury settlements lookup warning:', tsErr.message);
    }

    // 3. Verified M-Pesa Daraja Callbacks for operationalDate
    try {
      const mpesaRes = await db.execute(sql`
        SELECT COUNT(*)::int AS "verifiedCount"
        FROM mpesa_transactions m
        WHERE m.tenant_id = ${tenantId}
          AND m.direction = 'C2B_INBOUND'
          AND m.gateway_status = 'COMPLETED'
          AND DATE(m.created_at) = ${operationalDate}::date;
      `);
      const mRow = (((mpesaRes as any).rows || mpesaRes || []) as any[])[0];
      channels.mpesa.verifiedCallbacks = Number(mRow?.verifiedCount || 0);
    } catch {
      // mpesa_transactions may not be initialized yet
    }

    // 4. Cash Refunds from treasury_refunds for operationalDate
    let cashRefundsToday = 0;
    try {
      const refRes = await db.execute(sql`
        SELECT COALESCE(SUM(tr.amount), 0) AS "cashRefunds"
        FROM treasury_refunds tr
        WHERE tr.tenant_id = ${tenantId}
          AND tr.refund_flow = 'AR_CUSTOMER_REFUND'
          AND (
            LOWER(COALESCE(tr.disbursement_method, '')) LIKE '%cash%'
            OR LOWER(COALESCE(tr.clearing_channel, '')) LIKE '%cash%'
          )
          AND DATE(tr.created_at) = ${operationalDate}::date;
      `);
      const rRow = (((refRes as any).rows || refRes || []) as any[])[0];
      cashRefundsToday = Number(rRow?.cashRefunds || 0);
    } catch {
      // treasury_refunds may not be initialized yet
    }

    // 5. Fetch Cash Register Shifts for operationalDate
    const shiftsRes = await db.execute(sql`
      SELECT
        id,
        shift_number AS "shiftNumber",
        register_name AS "registerName",
        operational_date AS "operationalDate",
        cashier_user_id AS "cashierUserId",
        cashier_name AS "cashierName",
        opening_float AS "openingFloat",
        cash_sales_total AS "cashSalesTotal",
        cash_refunds_total AS "cashRefundsTotal",
        expected_cash AS "expectedCash",
        physical_count AS "physicalCount",
        cash_variance AS "cashVariance",
        status,
        variance_notes AS "varianceNotes",
        opened_at AS "openedAt",
        closed_at AS "closedAt",
        closed_by AS "closedBy",
        supervisor_user_id AS "supervisorUserId",
        supervisor_name AS "supervisorName",
        supervisor_signed_at AS "supervisorSignedAt",
        variance_voucher_settlement_id AS "varianceVoucherSettlementId"
      FROM cash_register_shifts
      WHERE tenant_id = ${tenantId}
        AND operational_date = ${operationalDate}::date
      ORDER BY opened_at DESC;
    `);

    const rawShifts: any[] = ((shiftsRes as any).rows || shiftsRes || []) as any[];
    const openShiftsCount = rawShifts.filter((s) => s.status === 'OPEN').length;
    const pendingApprovalCount = rawShifts.filter((s) => s.status === 'PENDING_APPROVAL').length;
    const closedShiftsCount = rawShifts.filter(
      (s) => s.status === 'BALANCED' || s.status === 'DISCREPANCY_APPROVED'
    ).length;

    // Enrich OPEN shifts with live real-time cash sales and cash refunds
    const shifts = rawShifts.map((s) => {
      const openingFloat = Number(s.openingFloat || 0);
      const isOpen = s.status === 'OPEN';
      const cashSales = isOpen && openShiftsCount === 1 ? channels.cash.amount : Number(s.cashSalesTotal || 0);
      const cashRefunds = isOpen && openShiftsCount === 1 ? cashRefundsToday : Number(s.cashRefundsTotal || 0);
      const expectedCash = isOpen
        ? Number((openingFloat + cashSales - cashRefunds).toFixed(2))
        : Number(s.expectedCash || 0);

      return {
        ...s,
        openingFloat,
        cashSalesTotal: cashSales,
        cashRefundsTotal: cashRefunds,
        expectedCash,
        physicalCount: s.physicalCount !== null && s.physicalCount !== undefined ? Number(s.physicalCount) : null,
        cashVariance: s.cashVariance !== null && s.cashVariance !== undefined ? Number(s.cashVariance) : null,
      };
    });

    // If grossPosSales wasn't recorded on sales header, fall back to sum of all settled payments
    const totalPaymentsCollected =
      channels.cash.amount +
      channels.mpesa.amount +
      channels.card.amount +
      channels.insurance.amount +
      channels.bank.amount;

    const effectiveGrossSales = grossPosSales > 0 ? grossPosSales : totalPaymentsCollected;

    // Aggregate Drawer & Vault Cash KPIs
    const totalOpeningFloat = shifts.reduce((sum, s) => sum + s.openingFloat, 0);
    const expectedDrawerCash =
      shifts.length > 0
        ? shifts.reduce((sum, s) => sum + s.expectedCash, 0)
        : Number((channels.cash.amount - cashRefundsToday).toFixed(2));

    const reconciledVaultCash = shifts
      .filter((s) => s.physicalCount !== null)
      .reduce((sum, s) => sum + Number(s.physicalCount || 0), 0);

    const netCashDrift = shifts
      .filter((s) => s.cashVariance !== null)
      .reduce((sum, s) => sum + Number(s.cashVariance || 0), 0);

    return res.status(200).json({
      operationalDate,
      summary: {
        grossPosSales: effectiveGrossSales,
        settledSalesCount,
        totalVat,
        expectedDrawerCash,
        cashSalesTotal: channels.cash.amount,
        cashRefundsTotal: cashRefundsToday,
        totalOpeningFloat,
        reconciledVaultCash,
        netCashDrift,
        totalClearedAcrossChannels: totalPaymentsCollected,
        closedShiftsCount,
        openShiftsCount,
        pendingApprovalCount,
        totalShiftsCount: shifts.length,
      },
      channels,
      shifts,
    });
  } catch (error: any) {
    console.error('Z-REPORT FETCH ERROR:', error);
    return res.status(500).json({ error: 'Failed to load End-of-Day Z-Report telemetry.' });
  }
}

export async function openCashShift(req: Request, res: Response) {
  try {
    const { tenantId, branchId, userId, displayName } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureZReportTables();

    const { registerName, openingFloat, operationalDate, cashierName } = req.body;
    const cleanRegister = String(registerName || '').trim();
    const numericFloat = Number(openingFloat ?? 0);
    const opDate = resolveOperationalDate(operationalDate);

    if (!cleanRegister) {
      return res.status(400).json({ error: 'Register / Dispensary Till name is required.' });
    }
    if (isNaN(numericFloat) || numericFloat < 0) {
      return res.status(400).json({ error: 'Opening float must be KES 0 or greater.' });
    }

    // Prevent two simultaneous OPEN shifts on the same register for this tenant
    const dupCheck = await db.execute(sql`
      SELECT id, shift_number AS "shiftNumber"
      FROM cash_register_shifts
      WHERE tenant_id = ${tenantId}
        AND LOWER(register_name) = LOWER(${cleanRegister})
        AND status = 'OPEN'
      LIMIT 1;
    `);
    const existingOpen = (((dupCheck as any).rows || dupCheck || []) as any[])[0];
    if (existingOpen) {
      return res.status(409).json({
        error: `Register "${cleanRegister}" already has an active open shift (${existingOpen.shiftNumber}). Close it before opening a new session.`,
      });
    }

    const shiftNumber = `SHF-${opDate.replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;

    const insertRes = await db.execute(sql`
      INSERT INTO cash_register_shifts (
        tenant_id,
        branch_id,
        shift_number,
        register_name,
        operational_date,
        cashier_user_id,
        cashier_name,
        opening_float,
        expected_cash,
        status
      )
      VALUES (
        ${tenantId},
        ${branchId},
        ${shiftNumber},
        ${cleanRegister},
        ${opDate}::date,
        ${userId},
        ${cashierName ? String(cashierName).trim() : displayName},
        ${numericFloat.toFixed(2)},
        ${numericFloat.toFixed(2)},
        'OPEN'
      )
      RETURNING *;
    `);

    const created = (((insertRes as any).rows || insertRes || []) as any[])[0];
    return res.status(201).json({
      success: true,
      message: `Opened shift ${shiftNumber} on ${cleanRegister}.`,
      shift: created,
    });
  } catch (error: any) {
    console.error('OPEN CASH SHIFT ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to open cash register shift.' });
  }
}

export async function closeCashShift(req: Request, res: Response) {
  try {
    const { tenantId, userId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureZReportTables();

    const shiftId = Number(req.params.id);
    const { physicalCount, varianceNotes } = req.body;
    const numericPhysical = Number(physicalCount);

    if (isNaN(shiftId) || shiftId <= 0) {
      return res.status(400).json({ error: 'Invalid shift ID.' });
    }
    if (isNaN(numericPhysical) || numericPhysical < 0) {
      return res.status(400).json({ error: 'Enter a valid non-negative physical cash count.' });
    }

    const shiftRes = await db.execute(sql`
      SELECT * FROM cash_register_shifts
      WHERE id = ${shiftId} AND tenant_id = ${tenantId}
      LIMIT 1;
    `);
    const shift = (((shiftRes as any).rows || shiftRes || []) as any[])[0];
    if (!shift) {
      return res.status(404).json({ error: 'Cash register shift not found for this pharmacy tenant.' });
    }
    if (shift.status !== 'OPEN') {
      return res.status(409).json({ error: `Shift ${shift.shift_number} is already closed (${shift.status}).` });
    }

    const opDateStr = String(shift.operational_date).slice(0, 10);
    const { cashSales, cashRefunds } = await computeShiftCashMovements(
      tenantId,
      opDateStr,
      shift.opened_at,
      new Date()
    );

    const openingFloat = Number(shift.opening_float || 0);
    const expectedCash = Number((openingFloat + cashSales - cashRefunds).toFixed(2));
    const variance = Number((numericPhysical - expectedCash).toFixed(2));

    if (Math.abs(variance) >= 0.01 && (!varianceNotes || String(varianceNotes).trim().length < 5)) {
      return res.status(400).json({
        error: `Cash variance of KES ${variance.toFixed(2)} detected. Enter an audit explanation (min 5 characters) before closing this till.`,
      });
    }

    const updateRes = await db.execute(sql`
      UPDATE cash_register_shifts
      SET
        cash_sales_total = ${cashSales.toFixed(2)},
        cash_refunds_total = ${cashRefunds.toFixed(2)},
        expected_cash = ${expectedCash.toFixed(2)},
        physical_count = ${numericPhysical.toFixed(2)},
        cash_variance = ${variance.toFixed(2)},
        variance_notes = ${varianceNotes ? String(varianceNotes).trim() : null},
        status = 'PENDING_APPROVAL',
        closed_at = NOW(),
        closed_by = ${userId},
        updated_at = NOW()
      WHERE id = ${shiftId} AND tenant_id = ${tenantId}
      RETURNING *;
    `);

    const updated = (((updateRes as any).rows || updateRes || []) as any[])[0];
    return res.status(200).json({
      success: true,
      message: `Shift ${shift.shift_number} counted and submitted for supervisor dual-custody sign-off.`,
      shift: updated,
    });
  } catch (error: any) {
    console.error('CLOSE CASH SHIFT ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to close cash shift.' });
  }
}

export async function approveCashShift(req: Request, res: Response) {
  try {
    const { tenantId, branchId, userId, role, displayName } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureZReportTables();

    const shiftId = Number(req.params.id);
    if (isNaN(shiftId) || shiftId <= 0) {
      return res.status(400).json({ error: 'Invalid shift ID.' });
    }

    const { supervisorNotes } = req.body;

    const shiftRes = await db.execute(sql`
      SELECT * FROM cash_register_shifts
      WHERE id = ${shiftId} AND tenant_id = ${tenantId}
      LIMIT 1;
    `);
    const shift = (((shiftRes as any).rows || shiftRes || []) as any[])[0];
    if (!shift) {
      return res.status(404).json({ error: 'Cash register shift not found for this pharmacy tenant.' });
    }
    if (shift.status !== 'PENDING_APPROVAL') {
      return res.status(409).json({
        error: `Shift ${shift.shift_number} cannot be signed off from status "${shift.status}".`,
      });
    }

    const variance = Number(shift.cash_variance || 0);
    const hasVariance = Math.abs(variance) >= 0.01;
    const isSelfSignOff = userId !== null && (shift.closed_by === userId || shift.cashier_user_id === userId);
    const isElevatedRole = ['admin', 'owner', 'pharmacy_owner', 'super_admin', 'manager', 'branch_manager', 'superintendent_pharmacist', 'accountant'].includes(role);

    // SMARTCARE BLUEPRINT SEC 17: Segregation of duties for restricted variance approvals
    if (hasVariance && isSelfSignOff && !isElevatedRole) {
      return res.status(403).json({
        error: 'Segregation of Duties Violation: A cashier cannot approve their own cash variance. A supervisor, branch manager, or pharmacist-in-charge must sign off.',
      });
    }

    const finalStatus = hasVariance ? 'DISCREPANCY_APPROVED' : 'BALANCED';
    const opDateStr = String(shift.operational_date).slice(0, 10);

    // 1. BIDIRECTIONAL SYNC -> Auto-reconcile POS cash payments for this date into treasury_settlements (deduped via origin_payment_id)
    let reconciledPosCashCount = 0;
    try {
      const cashPosRes = await db.execute(sql`
        SELECT
          p.id,
          p.sale_id AS "saleId",
          p.payment_method AS "paymentMethod",
          p.amount,
          COALESCE(
            NULLIF(TRIM(to_jsonb(p)->>'receipt_number'), ''),
            NULLIF(TRIM(to_jsonb(s)->>'receipt_number'), '')
          ) AS "referenceCode",
          COALESCE(
            NULLIF(TRIM(to_jsonb(s)->>'customer_name'), ''),
            NULLIF(TRIM(to_jsonb(s)->>'patient_name'), '')
          ) AS "customerName",
          p.created_at AS "createdAt"
        FROM payments p
        INNER JOIN sales s ON p.sale_id = s.id
        WHERE s.tenant_id = ${tenantId}
          AND DATE(p.created_at) = ${opDateStr}::date
          AND LOWER(COALESCE(p.payment_method, 'cash')) LIKE '%cash%'
          AND LOWER(COALESCE(p.status, 'completed')) NOT IN ('failed', 'cancelled', 'void');
      `);

      const cashRows: any[] = ((cashPosRes as any).rows || cashPosRes || []) as any[];
      for (const p of cashRows) {
        const existsRes = await db.execute(sql`
          SELECT id FROM treasury_settlements
          WHERE tenant_id = ${tenantId} AND origin_payment_id = ${p.id}
          LIMIT 1;
        `);
        const existsRow = (((existsRes as any).rows || existsRes || []) as any[])[0];

        if (existsRow) {
          await db.execute(sql`
            UPDATE treasury_settlements
            SET clearing_status = 'RECONCILED', reconciled_at = NOW(), reconciled_by = ${userId}
            WHERE id = ${existsRow.id} AND tenant_id = ${tenantId};
          `);
        } else {
          await db.execute(sql`
            INSERT INTO treasury_settlements (
              tenant_id,
              branch_id,
              document_number,
              flow_direction,
              payment_method,
              clearing_channel,
              reference_code,
              amount,
              origin_payment_id,
              counterparty_name,
              counterparty_ref,
              description,
              clearing_status,
              reconciled_at,
              reconciled_by,
              created_by,
              created_at
            )
            VALUES (
              ${tenantId},
              ${branchId},
              ${`PMT-${String(p.id).padStart(6, '0')}`},
              'INBOUND_AR',
              ${p.paymentMethod || 'Cash'},
              'POS Cash Drawer Register',
              ${p.referenceCode || null},
              ${Number(p.amount || 0).toFixed(2)},
              ${p.id},
              ${p.customerName || null},
              ${p.saleId ? `POS Sale #${p.saleId}` : `Payment #${p.id}`},
              ${`Cleared via Z-Report Shift Sign-Off (${shift.shift_number})`},
              'RECONCILED',
              NOW(),
              ${userId},
              ${userId},
              ${p.createdAt}
            );
          `);
        }
        reconciledPosCashCount += 1;
      }
    } catch (syncErr: any) {
      console.warn('Z-Report POS cash reconciliation sync warning:', syncErr.message);
    }

    // 2. BIDIRECTIONAL SYNC -> If cash variance exists, post a GL variance voucher into treasury_settlements
    let varianceVoucherId: number | null = null;
    if (hasVariance) {
      const isOverage = variance > 0;
      const voucherNum = `ZVAR-${opDateStr.replace(/-/g, '')}-${shift.id}`;
      const voucherRes = await db.execute(sql`
        INSERT INTO treasury_settlements (
          tenant_id,
          branch_id,
          document_number,
          flow_direction,
          payment_method,
          clearing_channel,
          reference_code,
          amount,
          counterparty_name,
          counterparty_ref,
          description,
          clearing_status,
          reconciled_at,
          reconciled_by,
          created_by
        )
        VALUES (
          ${tenantId},
          ${branchId},
          ${voucherNum},
          ${isOverage ? 'INBOUND_AR' : 'OUTBOUND_AP'},
          'Z-Report Cash Variance Voucher',
          'POS Cash Drawer Register',
          ${shift.shift_number},
          ${Math.abs(variance).toFixed(2)},
          ${isOverage ? 'Till Cash Overage Adjustment' : 'Till Cash Shortage Write-Off'},
          ${shift.shift_number},
          ${`${shift.register_name} Z-Report Variance (${isOverage ? 'Over' : 'Short'}): ${supervisorNotes?.trim() || shift.variance_notes || 'Supervisor approved'}`},
          'RECONCILED',
          NOW(),
          ${userId},
          ${userId}
        )
        RETURNING id;
      `);
      varianceVoucherId = (((voucherRes as any).rows || voucherRes || []) as any[])[0]?.id || null;
    }

    // 3. Finalize shift with supervisor audit signature
    const mergedNotes = [
      shift.variance_notes,
      supervisorNotes ? `[Supervisor Sign-Off]: ${String(supervisorNotes).trim()}` : null,
      isSelfSignOff ? '[Admin Solo Sign-Off Audited]' : null,
    ]
      .filter(Boolean)
      .join(' | ');

    const finalRes = await db.execute(sql`
      UPDATE cash_register_shifts
      SET
        status = ${finalStatus},
        supervisor_user_id = ${userId},
        supervisor_name = ${displayName},
        supervisor_signed_at = NOW(),
        variance_notes = ${mergedNotes || null},
        variance_voucher_settlement_id = ${varianceVoucherId},
        updated_at = NOW()
      WHERE id = ${shiftId} AND tenant_id = ${tenantId}
      RETURNING *;
    `);

    const signedShift = (((finalRes as any).rows || finalRes || []) as any[])[0];

    return res.status(200).json({
      success: true,
      message: `Shift ${shift.shift_number} signed off (${finalStatus.replace('_', ' ')}). Cleared ${reconciledPosCashCount} cash POS receipt(s) in Treasury Settlements.`,
      shift: signedShift,
      reconciledPosCashCount,
      varianceVoucherId,
    });
  } catch (error: any) {
    console.error('APPROVE CASH SHIFT ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to sign off cash shift.' });
  }
}