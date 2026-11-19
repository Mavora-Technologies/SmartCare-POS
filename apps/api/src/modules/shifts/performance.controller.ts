import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';

let performanceTablesReady = false;

async function ensurePerformanceTables() {
  if (performanceTablesReady) return;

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
    ALTER TABLE staff_appraisals
    ADD COLUMN IF NOT EXISTS review_cycle VARCHAR(60) DEFAULT 'Monthly Review';
  `);

  await db.execute(sql`
    ALTER TABLE staff_appraisals
    ADD COLUMN IF NOT EXISTS target_sales NUMERIC(14, 2) DEFAULT 0;
  `);

  await db.execute(sql`
    ALTER TABLE staff_appraisals
    ADD COLUMN IF NOT EXISTS achieved_sales NUMERIC(14, 2) DEFAULT 0;
  `);

  await db.execute(sql`
    ALTER TABLE staff_appraisals
    ADD COLUMN IF NOT EXISTS avg_basket NUMERIC(14, 2) DEFAULT 0;
  `);

  await db.execute(sql`
    ALTER TABLE staff_appraisals
    ADD COLUMN IF NOT EXISTS bonus_allocation NUMERIC(14, 2) DEFAULT 0;
  `);

  await db.execute(sql`
    ALTER TABLE staff_appraisals
    ADD COLUMN IF NOT EXISTS competencies JSONB;
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_staff_appraisals_tenant_user
    ON staff_appraisals (tenant_id, staff_user_id, created_at DESC);
  `);

  performanceTablesReady = true;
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

export async function getStaffPerformanceTower(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensurePerformanceTables();

    const search = String(req.query.q || '').trim().toLowerCase();

    // 1. Load active tenant staff with branch assignment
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
        COALESCE(
          NULLIF(TRIM(to_jsonb(b)->>'branch_name'), ''),
          NULLIF(TRIM(to_jsonb(b)->>'name'), ''),
          'Main Dispensary'
        ) AS "branchName"
      FROM users u
      LEFT JOIN branches b
        ON NULLIF(to_jsonb(u)->>'branch_id', '')::int = b.id
        AND b.tenant_id = ${tenantId}
      WHERE u.tenant_id = ${tenantId}
        AND LOWER(COALESCE(to_jsonb(u)->>'is_active', 'true')) NOT IN ('false', '0', 'f')
      ORDER BY u.id ASC;
    `);
    const staffRows: any[] = ((staffRes as any).rows || staffRes || []) as any[];

    // 2. Sales & checks per staff member (strictly tenant-scoped)
    const salesByStaff: { [userId: number]: { grossSales: number; checksFulfilled: number } } = {};
    try {
      const sRes = await db.execute(sql`
        SELECT
          s.cashier_id AS "cashierId",
          COUNT(*)::int AS "checksFulfilled",
          COALESCE(SUM(
            COALESCE((to_jsonb(s)->>'total')::numeric, (to_jsonb(s)->>'total_amount')::numeric, (to_jsonb(s)->>'grand_total')::numeric, 0)
          ), 0) AS "grossSales"
        FROM sales s
        WHERE s.tenant_id = ${tenantId}
          AND s.cashier_id IS NOT NULL
          AND LOWER(COALESCE(to_jsonb(s)->>'status', 'completed')) NOT IN ('void', 'voided', 'cancelled', 'draft')
        GROUP BY s.cashier_id;
      `);
      for (const r of (((sRes as any).rows || sRes || []) as any[])) {
        salesByStaff[Number(r.cashierId)] = {
          grossSales: Number(r.grossSales || 0),
          checksFulfilled: Number(r.checksFulfilled || 0),
        };
      }
    } catch {
      // Optional
    }

    // 3. Attendance / shift compliance from cash_register_shifts
    const shiftsByStaff: { [userId: number]: { totalShifts: number; compliantShifts: number } } = {};
    try {
      const shRes = await db.execute(sql`
        SELECT
          crs.cashier_user_id AS "userId",
          COUNT(*)::int AS "totalShifts",
          COUNT(*) FILTER (
            WHERE crs.status IN ('BALANCED', 'DISCREPANCY_APPROVED')
              AND ABS(COALESCE(crs.cash_variance, 0)) < 0.01
          )::int AS "compliantShifts"
        FROM cash_register_shifts crs
        WHERE crs.tenant_id = ${tenantId}
          AND crs.cashier_user_id IS NOT NULL
        GROUP BY crs.cashier_user_id;
      `);
      for (const r of (((shRes as any).rows || shRes || []) as any[])) {
        shiftsByStaff[Number(r.userId)] = {
          totalShifts: Number(r.totalShifts || 0),
          compliantShifts: Number(r.compliantShifts || 0),
        };
      }
    } catch {
      // Optional
    }

    // 4. Fetch formal appraisal records for this tenant
    const appRes = await db.execute(sql`
      SELECT
        a.id,
        a.staff_user_id AS "staffUserId",
        COALESCE(
          NULLIF(TRIM(to_jsonb(u)->>'full_name'), ''),
          NULLIF(TRIM(to_jsonb(u)->>'name'), ''),
          'Staff #' || a.staff_user_id::text
        ) AS "staffName",
        UPPER(COALESCE(NULLIF(TRIM(to_jsonb(u)->>'role'), ''), 'STAFF')) AS "staffRole",
        a.rating,
        COALESCE(a.review_cycle, 'Monthly Review') AS "reviewCycle",
        COALESCE(a.target_sales, 0) AS "targetSales",
        COALESCE(a.achieved_sales, 0) AS "achievedSales",
        COALESCE(a.avg_basket, 0) AS "avgBasket",
        COALESCE(a.bonus_allocation, 0) AS "bonusAllocation",
        a.competencies,
        a.review_notes AS "reviewNotes",
        a.reviewer_name AS "reviewerName",
        a.created_at AS "createdAt"
      FROM staff_appraisals a
      LEFT JOIN users u ON a.staff_user_id = u.id AND u.tenant_id = ${tenantId}
      WHERE a.tenant_id = ${tenantId}
      ORDER BY a.created_at DESC, a.id DESC
      LIMIT 200;
    `);

    const appraisals = (((appRes as any).rows || appRes || []) as any[]).map((a: any) => ({
      id: Number(a.id),
      staffUserId: Number(a.staffUserId),
      staffName: String(a.staffName),
      staffRole: String(a.staffRole),
      rating: Number(a.rating || 0),
      reviewCycle: String(a.reviewCycle || 'Monthly Review'),
      targetSales: Number(a.targetSales || 0),
      achievedSales: Number(a.achievedSales || 0),
      avgBasket: Number(a.avgBasket || 0),
      bonusAllocation: Number(a.bonusAllocation || 0),
      competencies: a.competencies || null,
      reviewNotes: a.reviewNotes || null,
      reviewerName: a.reviewerName || null,
      createdAt: a.createdAt,
    }));

    const latestAppraisalByStaff: { [uid: number]: any } = {};
    for (const app of appraisals) {
      if (!latestAppraisalByStaff[app.staffUserId]) {
        latestAppraisalByStaff[app.staffUserId] = app;
      }
    }

    // 5. Build Leaderboard Rows
    const combinedRows = staffRows.map((u: any) => {
      const uid = Number(u.id);
      const s = salesByStaff[uid] || { grossSales: 0, checksFulfilled: 0 };
      const sh = shiftsByStaff[uid] || { totalShifts: 0, compliantShifts: 0 };
      const latestApp = latestAppraisalByStaff[uid] || null;

      const avgCheckValue =
        s.checksFulfilled > 0 ? Number((s.grossSales / s.checksFulfilled).toFixed(2)) : 0;
      const attendanceReliabilityPct =
        sh.totalShifts > 0 ? Math.round((sh.compliantShifts / sh.totalShifts) * 100) : null;

      return {
        userId: uid,
        fullName: String(u.fullName),
        email: u.email || null,
        role: String(u.role),
        branchName: String(u.branchName),
        grossSales: Number(s.grossSales.toFixed(2)),
        checksFulfilled: s.checksFulfilled,
        avgCheckValue,
        attendanceReliabilityPct,
        latestRating: latestApp ? latestApp.rating : null,
        latestCycle: latestApp ? latestApp.reviewCycle : null,
        latestNotes: latestApp ? latestApp.reviewNotes : null,
      };
    });

    combinedRows.sort(
      (a: any, b: any) => b.grossSales - a.grossSales || b.checksFulfilled - a.checksFulfilled
    );

    const rankedLeaderboard = combinedRows.map((row: any, idx: number) => ({
      ...row,
      rank: idx + 1,
    }));

    const filteredLeaderboard = search
      ? rankedLeaderboard.filter(
          (r: any) =>
            r.fullName.toLowerCase().includes(search) ||
            r.role.toLowerCase().includes(search) ||
            r.branchName.toLowerCase().includes(search)
        )
      : rankedLeaderboard;

    // 6. Compute Top KPIs strictly from persisted records
    const teamScoreRating =
      appraisals.length > 0
        ? Number(
            (
              appraisals.reduce((sum: number, a: any) => sum + Number(a.rating || 0), 0) /
              appraisals.length
            ).toFixed(1)
          )
        : null;

    const associateSalesTotal = Number(
      rankedLeaderboard.reduce((sum: number, r: any) => sum + Number(r.grossSales || 0), 0).toFixed(2)
    );

    const trackedAttendance = rankedLeaderboard.filter(
      (r: any) => r.attendanceReliabilityPct !== null
    );
    const attendanceIndexPct =
      trackedAttendance.length > 0
        ? Math.round(
            trackedAttendance.reduce(
              (sum: number, r: any) => sum + Number(r.attendanceReliabilityPct),
              0
            ) / trackedAttendance.length
          )
        : null;

    return res.status(200).json({
      kpis: {
        teamScoreRating,
        appraisalsCount: appraisals.length,
        associateSalesTotal,
        attendanceIndexPct,
        formalAppraisalsCount: appraisals.length,
      },
      leaderboard: filteredLeaderboard,
      allStaffOptions: rankedLeaderboard.map((r: any) => ({
        userId: r.userId,
        fullName: r.fullName,
        role: r.role,
        grossSales: r.grossSales,
        avgCheckValue: r.avgCheckValue,
      })),
      appraisals,
    });
  } catch (error: any) {
    console.error('STAFF PERFORMANCE TOWER ERROR:', error);
    return res.status(500).json({ error: 'Failed to load workforce performance & appraisal tower.' });
  }
}

export async function createFormalAppraisal(req: Request, res: Response) {
  try {
    const { tenantId, branchId, userId, tokenName } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensurePerformanceTables();

    const staffUserId = Number(req.body?.staffUserId);
    const reviewCycle = String(req.body?.reviewCycle || 'Monthly Review').trim().slice(0, 60);
    const rating = Number(req.body?.rating);
    const targetSales = Number(req.body?.targetSales ?? 0);
    const achievedSales = Number(req.body?.achievedSales ?? 0);
    const avgBasket = Number(req.body?.avgBasket ?? 0);
    const bonusAllocation = Number(req.body?.bonusAllocation ?? 0);
    const competencies = req.body?.competencies || null;
    const reviewNotes = String(req.body?.reviewNotes || '').trim();

    if (isNaN(staffUserId) || staffUserId <= 0) {
      return res.status(400).json({ error: 'Select a valid pharmacy staff member.' });
    }
    if (isNaN(rating) || rating < 1.0 || rating > 5.0) {
      return res.status(400).json({ error: 'Overall rating must be between 1.0 and 5.0.' });
    }
    if (reviewNotes.length < 5) {
      return res.status(400).json({
        error: 'Provide appraisal feedback and coaching notes (minimum 5 characters).',
      });
    }

    // Verify strict tenant ownership of staff member
    const uCheck = await db.execute(sql`
      SELECT id FROM users WHERE id = ${staffUserId} AND tenant_id = ${tenantId} LIMIT 1;
    `);
    if ((((uCheck as any).rows || uCheck || []) as any[]).length === 0) {
      return res.status(404).json({ error: 'Staff member not found for this pharmacy tenant.' });
    }

    const reviewerName = await resolveOperatorName(tenantId, userId, tokenName);
    const todayStr = new Date(Date.now() + 3 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const insRes = await db.execute(sql`
      INSERT INTO staff_appraisals (
        tenant_id,
        staff_user_id,
        rating,
        review_cycle,
        target_sales,
        achieved_sales,
        avg_basket,
        bonus_allocation,
        competencies,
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
        ${reviewCycle},
        ${isNaN(targetSales) ? '0.00' : targetSales.toFixed(2)},
        ${isNaN(achievedSales) ? '0.00' : achievedSales.toFixed(2)},
        ${isNaN(avgBasket) ? '0.00' : avgBasket.toFixed(2)},
        ${isNaN(bonusAllocation) ? '0.00' : bonusAllocation.toFixed(2)},
        ${competencies ? JSON.stringify(competencies) : null}::jsonb,
        ${reviewNotes},
        ${userId},
        ${reviewerName},
        ${todayStr}::date,
        ${todayStr}::date
      )
      RETURNING id;
    `);

    const createdId = Number((((insRes as any).rows || insRes || []) as any[])[0]?.id || 0);

    // Bidirectional sync -> log appraisal in report_executions if present
    try {
      const execId = `APR-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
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
          'staff-performance-appraisal',
          ${`Staff Appraisal (${reviewCycle}) — Score ${rating.toFixed(1)}/5.0`},
          'Workforce & Efficiency',
          ${userId},
          ${reviewerName},
          ${branchId},
          ${todayStr}::date,
          ${todayStr}::date,
          'JSON',
          1,
          0,
          5,
          'COMPLETED'
        );
      `);
    } catch {
      // Non-blocking audit sync
    }

    return res.status(201).json({
      success: true,
      id: createdId,
      message: `Authorized and recorded ${reviewCycle} appraisal (${rating.toFixed(1)} / 5.0).`,
    });
  } catch (error: any) {
    console.error('CREATE FORMAL APPRAISAL ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to record appraisal.' });
  }
}