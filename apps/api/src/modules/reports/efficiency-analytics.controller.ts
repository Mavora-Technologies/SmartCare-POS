import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';

let efficiencyTablesReady = false;

async function ensureEfficiencyTables() {
  if (efficiencyTablesReady) return;

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS staff_appraisals (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      staff_user_id INTEGER NOT NULL,
      rating NUMERIC(3, 1) NOT NULL,
      review_notes TEXT,
      reviewed_by INTEGER,
      reviewer_name VARCHAR(255),
      period_start DATE,
      period_end DATE,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_staff_appraisals_tenant_user
    ON staff_appraisals (tenant_id, staff_user_id, created_at DESC);
  `);

  efficiencyTablesReady = true;
}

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

export async function getStaffEfficiencyAnalytics(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureEfficiencyTables();

    const { start, end } = normalizeDateRange(req.query.startDate, req.query.endDate);
    const branchId = await validateTenantBranch(tenantId, req.query.branchId);
    const tierFilter = String(req.query.tier || 'ALL').toUpperCase();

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

    // 2. Load active tenant staff from users table (strictly tenant-scoped)
    const staffRes = await db.execute(sql`
      SELECT
        u.id,
        COALESCE(
          NULLIF(TRIM(to_jsonb(u)->>'full_name'), ''),
          NULLIF(TRIM(to_jsonb(u)->>'name'), ''),
          NULLIF(TRIM(CONCAT(COALESCE(to_jsonb(u)->>'first_name', ''), ' ', COALESCE(to_jsonb(u)->>'last_name', ''))), ''),
          NULLIF(TRIM(to_jsonb(u)->>'email'), ''),
          'Staff #' || u.id::text
        ) AS "fullName",
        NULLIF(TRIM(to_jsonb(u)->>'email'), '') AS "email",
        UPPER(COALESCE(
          NULLIF(TRIM(to_jsonb(u)->>'role'), ''),
          NULLIF(TRIM(to_jsonb(u)->>'user_role'), ''),
          'STAFF'
        )) AS "role",
        NULLIF(to_jsonb(u)->>'branch_id', '')::int AS "branchId",
        COALESCE(
          NULLIF(TRIM(to_jsonb(b)->>'branch_name'), ''),
          NULLIF(TRIM(to_jsonb(b)->>'name'), ''),
          'Main Branch'
        ) AS "branchName"
      FROM users u
      LEFT JOIN branches b
        ON NULLIF(to_jsonb(u)->>'branch_id', '')::int = b.id
        AND b.tenant_id = ${tenantId}
      WHERE u.tenant_id = ${tenantId}
        AND LOWER(COALESCE(to_jsonb(u)->>'is_active', 'true')) NOT IN ('false', '0', 'f')
        AND (${branchId}::int IS NULL OR NULLIF(to_jsonb(u)->>'branch_id', '')::int = ${branchId}::int)
      ORDER BY u.id ASC;
    `);
    const staffRows: any[] = ((staffRes as any).rows || staffRes || []) as any[];

    // 3. Aggregate POS sales per cashier in date range
    const salesByStaff: { [userId: number]: { salesProduced: number; ordersCount: number; voidedCount: number } } = {};
    try {
      const salesRes = await db.execute(sql`
        SELECT
          s.cashier_id AS "cashierId",
          COUNT(*) FILTER (
            WHERE LOWER(COALESCE(to_jsonb(s)->>'status', 'completed')) NOT IN ('void', 'voided', 'cancelled', 'draft')
          )::int AS "ordersCount",
          COUNT(*) FILTER (
            WHERE LOWER(COALESCE(to_jsonb(s)->>'status', 'completed')) IN ('void', 'voided', 'cancelled')
          )::int AS "voidedCount",
          COALESCE(SUM(
            CASE
              WHEN LOWER(COALESCE(to_jsonb(s)->>'status', 'completed')) NOT IN ('void', 'voided', 'cancelled', 'draft')
              THEN COALESCE((to_jsonb(s)->>'total')::numeric, (to_jsonb(s)->>'total_amount')::numeric, (to_jsonb(s)->>'grand_total')::numeric, 0)
              ELSE 0
            END
          ), 0) AS "salesProduced"
        FROM sales s
        WHERE s.tenant_id = ${tenantId}
          AND s.cashier_id IS NOT NULL
          AND s.created_at >= ${start}::date
          AND s.created_at < (${end}::date + INTERVAL '1 day')
          AND (${branchId}::int IS NULL OR s.branch_id = ${branchId}::int)
        GROUP BY s.cashier_id;
      `);
      for (const row of (((salesRes as any).rows || salesRes || []) as any[])) {
        const cid = Number(row.cashierId);
        salesByStaff[cid] = {
          salesProduced: Number(row.salesProduced || 0),
          ordersCount: Number(row.ordersCount || 0),
          voidedCount: Number(row.voidedCount || 0),
        };
      }
    } catch (err: any) {
      console.warn('Staff sales aggregation warning:', err.message);
    }

    // 4. Aggregate clocked shift hours & shift compliance from cash_register_shifts (Z-Report module)
    const shiftsByStaff: {
      [userId: number]: { hoursClocked: number; totalShifts: number; compliantShifts: number };
    } = {};
    try {
      const shiftRes = await db.execute(sql`
        SELECT
          crs.cashier_user_id AS "userId",
          COUNT(*)::int AS "totalShifts",
          COUNT(*) FILTER (
            WHERE crs.status IN ('BALANCED', 'DISCREPANCY_APPROVED')
              AND ABS(COALESCE(crs.cash_variance, 0)) < 0.01
          )::int AS "compliantShifts",
          COALESCE(SUM(
            GREATEST(
              0,
              EXTRACT(EPOCH FROM (COALESCE(crs.closed_at, NOW()) - crs.opened_at)) / 3600.0
            )
          ), 0) AS "hoursClocked"
        FROM cash_register_shifts crs
        WHERE crs.tenant_id = ${tenantId}
          AND crs.cashier_user_id IS NOT NULL
          AND crs.operational_date >= ${start}::date
          AND crs.operational_date <= ${end}::date
          AND (${branchId}::int IS NULL OR crs.branch_id = ${branchId}::int)
        GROUP BY crs.cashier_user_id;
      `);
      for (const row of (((shiftRes as any).rows || shiftRes || []) as any[])) {
        const uid = Number(row.userId);
        shiftsByStaff[uid] = {
          hoursClocked: Number(Number(row.hoursClocked || 0).toFixed(1)),
          totalShifts: Number(row.totalShifts || 0),
          compliantShifts: Number(row.compliantShifts || 0),
        };
      }
    } catch {
      // cash_register_shifts may not be initialized yet
    }

    // 5. Fetch latest persisted appraisal rating per staff member
    const appraisalByStaff: {
      [userId: number]: { rating: number; reviewNotes: string | null; reviewerName: string | null; reviewedAt: string };
    } = {};
    try {
      const appRes = await db.execute(sql`
        SELECT DISTINCT ON (staff_user_id)
          staff_user_id AS "userId",
          rating,
          review_notes AS "reviewNotes",
          reviewer_name AS "reviewerName",
          created_at AS "reviewedAt"
        FROM staff_appraisals
        WHERE tenant_id = ${tenantId}
        ORDER BY staff_user_id, created_at DESC;
      `);
      for (const row of (((appRes as any).rows || appRes || []) as any[])) {
        appraisalByStaff[Number(row.userId)] = {
          rating: Number(row.rating),
          reviewNotes: row.reviewNotes || null,
          reviewerName: row.reviewerName || null,
          reviewedAt: row.reviewedAt,
        };
      }
    } catch {
      // Optional
    }

    // 6. Assemble Staff League Rows
    const allStaffMetrics = staffRows.map((u: any) => {
      const uid = Number(u.id);
      const sales = salesByStaff[uid] || { salesProduced: 0, ordersCount: 0, voidedCount: 0 };
      const shifts = shiftsByStaff[uid] || { hoursClocked: 0, totalShifts: 0, compliantShifts: 0 };
      const appraisal = appraisalByStaff[uid] || null;

      const avgTicket =
        sales.ordersCount > 0 ? Number((sales.salesProduced / sales.ordersCount).toFixed(2)) : 0;
      const revenuePerHour =
        shifts.hoursClocked > 0
          ? Number((sales.salesProduced / shifts.hoursClocked).toFixed(2))
          : 0;
      const shiftCompliancePct =
        shifts.totalShifts > 0
          ? Math.round((shifts.compliantShifts / shifts.totalShifts) * 100)
          : null;

      let talentTier: 'TOP_PERFORMER' | 'MEETING_TARGET' | 'NEEDS_COACHING' | 'UNRATED' = 'UNRATED';
      if (appraisal !== null) {
        if (appraisal.rating >= 4.5) talentTier = 'TOP_PERFORMER';
        else if (appraisal.rating >= 3.5) talentTier = 'MEETING_TARGET';
        else talentTier = 'NEEDS_COACHING';
      } else if (sales.ordersCount > 0) {
        talentTier = 'MEETING_TARGET';
      }

      return {
        userId: uid,
        fullName: String(u.fullName),
        email: u.email || null,
        role: String(u.role),
        branchId: u.branchId ? Number(u.branchId) : null,
        branchName: String(u.branchName),
        salesProduced: Number(sales.salesProduced.toFixed(2)),
        ordersCount: sales.ordersCount,
        voidedCount: sales.voidedCount,
        avgTicket,
        hoursClocked: shifts.hoursClocked,
        totalShifts: shifts.totalShifts,
        revenuePerHour,
        shiftCompliancePct,
        rating: appraisal ? appraisal.rating : null,
        reviewNotes: appraisal ? appraisal.reviewNotes : null,
        reviewerName: appraisal ? appraisal.reviewerName : null,
        talentTier,
      };
    });

    const filteredLeague =
      tierFilter === 'ALL'
        ? allStaffMetrics
        : allStaffMetrics.filter((s: any) => s.talentTier === tierFilter);

    // 7. Compute Top-Level KPIs strictly from persisted records
    const totalSalesProduced = filteredLeague.reduce((sum: number, s: any) => sum + s.salesProduced, 0);
    const totalHoursLogged = Number(
      filteredLeague.reduce((sum: number, s: any) => sum + s.hoursClocked, 0).toFixed(1)
    );
    const laborEfficiencyPerHour =
      totalHoursLogged > 0 ? Number((totalSalesProduced / totalHoursLogged).toFixed(2)) : 0;

    const shiftTrackedStaff = filteredLeague.filter((s: any) => s.shiftCompliancePct !== null);
    const avgShiftCompliancePct =
      shiftTrackedStaff.length > 0
        ? Math.round(
            shiftTrackedStaff.reduce((sum: number, s: any) => sum + Number(s.shiftCompliancePct), 0) /
              shiftTrackedStaff.length
          )
        : null;

    const ratedStaff = filteredLeague.filter((s: any) => s.rating !== null);
    const avgAppraisalRating =
      ratedStaff.length > 0
        ? Number(
            (
              ratedStaff.reduce((sum: number, s: any) => sum + Number(s.rating), 0) /
              ratedStaff.length
            ).toFixed(1)
          )
        : null;

    // 8. Top Sales Producer (leading operator by closed sales revenue)
    const sortedByRevenue = [...filteredLeague].sort(
      (a: any, b: any) => b.salesProduced - a.salesProduced || b.ordersCount - a.ordersCount
    );
    const topProducer =
      sortedByRevenue.length > 0 && sortedByRevenue[0].salesProduced > 0
        ? sortedByRevenue[0]
        : null;

    // 9. Role Group Productivity Benchmarks
    const roleMap: {
      [role: string]: {
        role: string;
        staffCount: number;
        totalRevenue: number;
        totalHours: number;
        ratingSum: number;
        ratedCount: number;
      };
    } = {};

    for (const member of filteredLeague) {
      if (!roleMap[member.role]) {
        roleMap[member.role] = {
          role: member.role,
          staffCount: 0,
          totalRevenue: 0,
          totalHours: 0,
          ratingSum: 0,
          ratedCount: 0,
        };
      }
      roleMap[member.role].staffCount += 1;
      roleMap[member.role].totalRevenue += member.salesProduced;
      roleMap[member.role].totalHours += member.hoursClocked;
      if (member.rating !== null) {
        roleMap[member.role].ratingSum += member.rating;
        roleMap[member.role].ratedCount += 1;
      }
    }

    const roleBenchmarks = Object.values(roleMap)
      .map((r: any) => ({
        role: r.role,
        staffCount: r.staffCount,
        totalRevenue: Number(r.totalRevenue.toFixed(2)),
        revenuePerHour:
          r.totalHours > 0 ? Number((r.totalRevenue / r.totalHours).toFixed(2)) : 0,
        avgRating: r.ratedCount > 0 ? Number((r.ratingSum / r.ratedCount).toFixed(1)) : null,
      }))
      .sort((a: any, b: any) => b.totalRevenue - a.totalRevenue);

    return res.status(200).json({
      range: { startDate: start, endDate: end, branchId, tier: tierFilter },
      branches,
      kpis: {
        laborSalesProduced: Number(totalSalesProduced.toFixed(2)),
        activeStaffCount: filteredLeague.length,
        totalHoursLogged,
        laborEfficiencyPerHour,
        shiftCompliancePct: avgShiftCompliancePct,
        avgAppraisalRating,
        ratedStaffCount: ratedStaff.length,
      },
      topProducer,
      roleBenchmarks,
      league: sortedByRevenue,
    });
  } catch (error: any) {
    console.error('STAFF EFFICIENCY ANALYTICS ERROR:', error);
    const status = error.statusCode || 500;
    return res.status(status).json({
      error: error.message || 'Failed to compute pharmacy staff efficiency analytics.',
    });
  }
}

// BIDIRECTIONAL WRITE SYNC: Save a supervisor appraisal rating for a tenant staff member
export async function saveStaffAppraisal(req: Request, res: Response) {
  try {
    const { tenantId, userId, tokenName } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureEfficiencyTables();

    const staffUserId = Number(req.body?.staffUserId);
    const rating = Number(req.body?.rating);
    const reviewNotes = req.body?.reviewNotes ? String(req.body.reviewNotes).trim() : null;
    const { start, end } = normalizeDateRange(req.body?.startDate, req.body?.endDate);

    if (isNaN(staffUserId) || staffUserId <= 0) {
      return res.status(400).json({ error: 'Valid staffUserId is required.' });
    }
    if (isNaN(rating) || rating < 1.0 || rating > 5.0) {
      return res.status(400).json({ error: 'Appraisal rating must be between 1.0 and 5.0.' });
    }

    // Verify strict tenant ownership of target staff member
    const userCheck = await db.execute(sql`
      SELECT id FROM users
      WHERE id = ${staffUserId} AND tenant_id = ${tenantId}
      LIMIT 1;
    `);
    if ((((userCheck as any).rows || userCheck || []) as any[]).length === 0) {
      return res.status(404).json({ error: 'Staff member not found for this pharmacy tenant.' });
    }

    const reviewerName = await resolveOperatorName(tenantId, userId, tokenName);

    await db.execute(sql`
      INSERT INTO staff_appraisals (
        tenant_id,
        staff_user_id,
        rating,
        review_notes,
        reviewed_by,
        reviewer_name,
        period_start,
        period_end
      )
      VALUES (
        ${tenantId},
        ${staffUserId},
        ${rating.toFixed(1)},
        ${reviewNotes},
        ${userId},
        ${reviewerName},
        ${start}::date,
        ${end}::date
      );
    `);

    return res.status(201).json({
      success: true,
      message: `Recorded appraisal rating (${rating.toFixed(1)} / 5.0) and synced productivity benchmarks.`,
    });
  } catch (error: any) {
    console.error('SAVE STAFF APPRAISAL ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to save staff appraisal.' });
  }
}

// BIDIRECTIONAL AUDIT SYNC: Log exports into report_executions
export async function logEfficiencyAnalyticsExport(req: Request, res: Response) {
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
        'staff-efficiency-analytics',
        ${String(reportName || 'Pharmacy Staff Productivity & Efficiency Export').slice(0, 200)},
        'Workforce & Efficiency',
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
    console.error('EFFICIENCY EXPORT AUDIT ERROR:', error);
    return res.status(500).json({ error: 'Failed to log efficiency export.' });
  }
}