import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';
import bcrypt from 'bcryptjs';

let workforceTablesReady = false;

async function ensureWorkforceTables() {
  if (workforceTablesReady) return;

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS enterprise_roles (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      role_name VARCHAR(120) NOT NULL,
      description TEXT,
      permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_by INTEGER,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  try {
    await db.execute(sql`
      CREATE UNIQUE INDEX IF NOT EXISTS uq_enterprise_roles_tenant_name
      ON enterprise_roles (tenant_id, LOWER(role_name));
    `);
  } catch {
    // Non-blocking index creation
  }

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS staff_shifts (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      branch_id INTEGER,
      staff_user_id INTEGER NOT NULL,
      staff_name VARCHAR(255) NOT NULL,
      staff_role VARCHAR(100),
      branch_name VARCHAR(200),
      shift_date DATE NOT NULL,
      start_time VARCHAR(16) NOT NULL,
      end_time VARCHAR(16) NOT NULL,
      scheduled_hours NUMERIC(6, 2) NOT NULL DEFAULT 8,
      station_zone VARCHAR(120) DEFAULT 'Dispensing Counter',
      status VARCHAR(32) NOT NULL DEFAULT 'DRAFT',
      clock_in_at TIMESTAMP,
      clock_out_at TIMESTAMP,
      break_minutes INTEGER NOT NULL DEFAULT 0,
      attendance_flag VARCHAR(32) DEFAULT 'PENDING',
      notes TEXT,
      created_by INTEGER,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );
  `);

  try {
    await db.execute(sql`
      ALTER TABLE staff_shifts ADD COLUMN IF NOT EXISTS break_minutes INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE staff_shifts ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT NOW();
      ALTER TABLE staff_shifts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT NOW();
    `);
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS idx_staff_shifts_tenant_date
      ON staff_shifts (tenant_id, shift_date DESC);
    `);
  } catch {
    // Non-blocking
  }

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS shift_handovers (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      branch_id INTEGER,
      branch_name VARCHAR(200),
      shift_type VARCHAR(40) DEFAULT 'Morning Shift',
      handover_date DATE DEFAULT CURRENT_DATE,
      outgoing_user_id INTEGER,
      outgoing_name VARCHAR(255) NOT NULL,
      incoming_user_id INTEGER,
      incoming_name VARCHAR(255),
      opening_float NUMERIC(14, 2) NOT NULL DEFAULT 0,
      till_cash_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
      cash_variance NUMERIC(14, 2) NOT NULL DEFAULT 0,
      pending_items_summary TEXT,
      stock_alerts_note TEXT,
      facility_health_note TEXT,
      handover_notes TEXT NOT NULL,
      checklist JSONB,
      status VARCHAR(32) NOT NULL DEFAULT 'PENDING_REVIEW',
      acknowledged_at TIMESTAMP,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  try {
    await db.execute(sql`
      ALTER TABLE shift_handovers ADD COLUMN IF NOT EXISTS branch_name VARCHAR(200);
      ALTER TABLE shift_handovers ADD COLUMN IF NOT EXISTS shift_type VARCHAR(40) DEFAULT 'Morning Shift';
      ALTER TABLE shift_handovers ADD COLUMN IF NOT EXISTS handover_date DATE DEFAULT CURRENT_DATE;
      ALTER TABLE shift_handovers ADD COLUMN IF NOT EXISTS outgoing_user_id INTEGER;
      ALTER TABLE shift_handovers ADD COLUMN IF NOT EXISTS outgoing_name VARCHAR(255);
      ALTER TABLE shift_handovers ADD COLUMN IF NOT EXISTS incoming_user_id INTEGER;
      ALTER TABLE shift_handovers ADD COLUMN IF NOT EXISTS incoming_name VARCHAR(255);
      ALTER TABLE shift_handovers ADD COLUMN IF NOT EXISTS opening_float NUMERIC(14, 2) NOT NULL DEFAULT 0;
      ALTER TABLE shift_handovers ADD COLUMN IF NOT EXISTS till_cash_amount NUMERIC(14, 2) NOT NULL DEFAULT 0;
      ALTER TABLE shift_handovers ADD COLUMN IF NOT EXISTS cash_variance NUMERIC(14, 2) NOT NULL DEFAULT 0;
      ALTER TABLE shift_handovers ADD COLUMN IF NOT EXISTS pending_items_summary TEXT;
      ALTER TABLE shift_handovers ADD COLUMN IF NOT EXISTS stock_alerts_note TEXT;
      ALTER TABLE shift_handovers ADD COLUMN IF NOT EXISTS facility_health_note TEXT;
      ALTER TABLE shift_handovers ADD COLUMN IF NOT EXISTS handover_notes TEXT;
      ALTER TABLE shift_handovers ADD COLUMN IF NOT EXISTS checklist JSONB;
      ALTER TABLE shift_handovers ADD COLUMN IF NOT EXISTS status VARCHAR(32) NOT NULL DEFAULT 'PENDING_REVIEW';
      ALTER TABLE shift_handovers ADD COLUMN IF NOT EXISTS acknowledged_at TIMESTAMP;
      ALTER TABLE shift_handovers ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT NOW();
    `);
    await db.execute(sql`
      CREATE INDEX IF NOT EXISTS idx_shift_handovers_tenant
      ON shift_handovers (tenant_id, created_at DESC);
    `);
  } catch {
    // Non-blocking
  }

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
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );
  `);

  try {
    await db.execute(sql`
      ALTER TABLE cash_register_shifts ADD COLUMN IF NOT EXISTS shift_type VARCHAR(40) DEFAULT 'Morning Shift';
      ALTER TABLE cash_register_shifts ADD COLUMN IF NOT EXISTS max_till_limit NUMERIC(14, 2) DEFAULT 0;
      ALTER TABLE cash_register_shifts ADD COLUMN IF NOT EXISTS allow_open_till BOOLEAN DEFAULT TRUE;
      ALTER TABLE cash_register_shifts ADD COLUMN IF NOT EXISTS allow_refunds BOOLEAN DEFAULT FALSE;
      ALTER TABLE cash_register_shifts ADD COLUMN IF NOT EXISTS allow_discounts BOOLEAN DEFAULT FALSE;
      ALTER TABLE cash_register_shifts ADD COLUMN IF NOT EXISTS supervisor_notes TEXT;
    `);
  } catch {
    // Non-blocking
  }

  try {
    await db.execute(sql`
      ALTER TABLE users ADD COLUMN IF NOT EXISTS pos_pin VARCHAR(16);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(40);
      ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMP;
    `);
  } catch {
    // Skip if managed externally
  }

  workforceTablesReady = true;
}

const PHARMACY_AUTHORITY_CATALOG = [
  {
    group: 'Dispensing & Pharmacy POS',
    items: [
      { key: 'pos.access', label: 'Access Dispensary POS Terminal', description: 'Sign into active pharmacy registers and checkout stations.', highAuthority: false },
      { key: 'pos.dispense', label: 'Dispense Medicines & Process Checkouts', description: 'Tender cash, M-Pesa, card, or insurance/corporate bills.', highAuthority: false },
      { key: 'rx.verify', label: 'Verify Prescriptions & Controlled Items', description: 'Validate prescription details and controlled/Rx dispensing rules.', highAuthority: true },
      { key: 'pos.void', label: 'Void Dispensed Sale Lines', description: 'Void active or completed sale lines with audit reason.', highAuthority: true },
      { key: 'pos.discount', label: 'Apply Custom Discounts', description: 'Apply discretionary or senior/patient discounts at checkout.', highAuthority: true },
      { key: 'pos.refund', label: 'Process Customer Refunds', description: 'Authorize and issue returns or cash/tender refunds.', highAuthority: true },
    ],
  },
  {
    group: 'Inventory, FEFO & Procurement',
    items: [
      { key: 'inventory.view', label: 'View Stock & Batch Expiry Ledger', description: 'Inspect physical stock levels, batch numbers, and FEFO dates.', highAuthority: false },
      { key: 'batches.quarantine', label: 'Quarantine or Write Off Batches', description: 'Block expired/damaged batches from sale and record loss.', highAuthority: true },
      { key: 'procurement.po.create', label: 'Create & Approve Purchase Orders', description: 'Raise supplier purchase orders and receive goods.', highAuthority: true },
    ],
  },
  {
    group: 'Cash Drawers, Shifts & Treasury',
    items: [
      { key: 'tills.custody', label: 'Manage Till Floats & Custody', description: 'Open register floats, release custodians, and close tills.', highAuthority: true },
      { key: 'shifts.manage', label: 'Schedule Shifts & Attendance Overrides', description: 'Assign weekly shift rosters and authorize attendance overrides.', highAuthority: false },
      { key: 'treasury.reconcile', label: 'Reconcile Settlements & Z-Reports', description: 'Sign off end-of-day Z-reports and bank/M-Pesa settlements.', highAuthority: true },
    ],
  },
];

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

async function resolveBranchesForTenant(tenantId: number) {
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

async function resolveUsersForTenant(tenantId: number) {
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
        COALESCE(to_jsonb(u)->>'email', '') AS "email",
        COALESCE(to_jsonb(u)->>'phone', to_jsonb(u)->>'phone_number', '') AS "phone",
        UPPER(COALESCE(NULLIF(TRIM(to_jsonb(u)->>'role'), ''), NULLIF(TRIM(to_jsonb(u)->>'user_role'), ''), 'STAFF')) AS "role",
        NULLIF(to_jsonb(u)->>'branch_id', '')::int AS "branchId",
        CASE
          WHEN LOWER(COALESCE(to_jsonb(u)->>'is_active', 'true')) IN ('false', '0', 'f') THEN FALSE
          ELSE TRUE
        END AS "isActive",
        CASE
          WHEN COALESCE(NULLIF(TRIM(to_jsonb(u)->>'pos_pin'), ''), NULLIF(TRIM(to_jsonb(u)->>'pin'), ''), '') != '' THEN TRUE
          ELSE FALSE
        END AS "hasPin",
        COALESCE(to_jsonb(u)->>'last_login_at', to_jsonb(u)->>'updated_at', '') AS "lastAccess"
      FROM users u
      WHERE u.tenant_id = ${tenantId}
      ORDER BY u.id ASC;
    `);
    return (((res as any).rows || res || []) as any[]).map((u: any) => ({
      id: Number(u.id),
      fullName: String(u.fullName),
      email: String(u.email || ''),
      phone: String(u.phone || ''),
      role: String(u.role || 'STAFF'),
      branchId: u.branchId ? Number(u.branchId) : null,
      isActive: Boolean(u.isActive),
      hasPin: Boolean(u.hasPin),
      lastAccess: u.lastAccess || null,
    }));
  } catch {
    return [];
  }
}

// =========================================================================
// 1. EMPLOYEE DIRECTORY
// =========================================================================

export async function getWorkforceDirectory(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized: Enterprise context missing.' });
    await ensureWorkforceTables();

    const [branches, users] = await Promise.all([
      resolveBranchesForTenant(tenantId),
      resolveUsersForTenant(tenantId),
    ]);

    const branchNameById: { [id: number]: string } = {};
    for (const b of branches) branchNameById[b.id] = b.name;

    const activeDutyUserIds = new Set<number>();
    try {
      const dutyRes = await db.execute(sql`
        SELECT DISTINCT staff_user_id AS "userId"
        FROM staff_shifts
        WHERE tenant_id = ${tenantId} AND clock_in_at IS NOT NULL AND clock_out_at IS NULL;
      `);
      for (const r of (((dutyRes as any).rows || dutyRes || []) as any[])) {
        if (r.userId) activeDutyUserIds.add(Number(r.userId));
      }
    } catch {
      // Optional
    }

    const employees = users.map((u) => ({
      ...u,
      branchName: u.branchId && branchNameById[u.branchId] ? branchNameById[u.branchId] : 'All Branches',
      onDuty: activeDutyUserIds.has(u.id),
    }));

    const roleSet = new Set<string>(employees.map((e) => e.role).filter(Boolean));
    try {
      const rRes = await db.execute(sql`
        SELECT role_name AS "name" FROM enterprise_roles WHERE tenant_id = ${tenantId} AND is_active = TRUE;
      `);
      for (const r of (((rRes as any).rows || rRes || []) as any[])) {
        if (r.name) roleSet.add(String(r.name).toUpperCase());
      }
    } catch {
      // Optional
    }

    return res.status(200).json({
      kpis: {
        totalWorkforce: employees.length,
        activeDutyCount: activeDutyUserIds.size,
        pinEnrolledCount: employees.filter((e) => e.hasPin).length,
        operatingOutletsCount: branches.length,
        deactivatedCount: employees.filter((e) => !e.isActive).length,
      },
      branches,
      roles: Array.from(roleSet).sort(),
      employees,
    });
  } catch (error: any) {
    console.error('WORKFORCE DIRECTORY ERROR:', error);
    return res.status(500).json({ error: 'Failed to load workforce directory.' });
  }
}

export async function provisionEmployee(req: Request, res: Response) {
  try {
    const { tenantId, branchId: defaultBranchId } = resolveAuthContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized: Enterprise context missing.' });
    await ensureWorkforceTables();

    const fullName = String(req.body?.fullName || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '').trim();
    const phone = String(req.body?.phone || '').trim();
    const role = String(req.body?.role || '').trim().toUpperCase();
    const posPin = String(req.body?.posPin || '').trim();
    const targetBranchId = req.body?.branchId ? Number(req.body.branchId) : defaultBranchId;

    if (!fullName || !email || !role) {
      return res.status(400).json({ error: 'Full name, email, and role are required.' });
    }
    if (!password || password.length < 6) {
      return res.status(400).json({ error: 'Login password is required (minimum 6 characters).' });
    }
    if (posPin && !/^\d{4,8}$/.test(posPin)) {
      return res.status(400).json({ error: 'POS fast-login PIN must be 4 to 8 digits.' });
    }

    const nameParts = fullName.split(/\s+/);
    const firstName = nameParts[0];
    const lastName = nameParts.slice(1).join(' ') || nameParts[0];

    const colRes = await db.execute(sql`
      SELECT column_name FROM information_schema.columns WHERE table_name = 'users';
    `);
    const cols = new Set(
      (((colRes as any).rows || colRes || []) as any[]).map((c: any) => String(c.column_name))
    );

    const dupRes = await db.execute(sql`
      SELECT id FROM users WHERE tenant_id = ${tenantId} AND LOWER(email) = ${email} LIMIT 1;
    `);
    if ((((dupRes as any).rows || dupRes || []) as any[]).length > 0) {
      return res.status(409).json({ error: 'An employee with this email already exists in your pharmacy.' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    if (cols.has('full_name') && cols.has('password_hash')) {
      await db.execute(sql`
        INSERT INTO users (tenant_id, branch_id, full_name, first_name, last_name, email, phone, role, pos_pin, password_hash, is_active)
        VALUES (${tenantId}, ${targetBranchId}, ${fullName}, ${firstName}, ${lastName}, ${email}, ${phone || null}, ${role}, ${posPin || null}, ${hashedPassword}, TRUE);
      `);
    } else if (cols.has('full_name') && cols.has('password')) {
      await db.execute(sql`
        INSERT INTO users (tenant_id, branch_id, full_name, email, phone, role, pos_pin, password, is_active)
        VALUES (${tenantId}, ${targetBranchId}, ${fullName}, ${email}, ${phone || null}, ${role}, ${posPin || null}, ${hashedPassword}, TRUE);
      `);
    } else if (cols.has('first_name') && cols.has('password_hash')) {
      await db.execute(sql`
        INSERT INTO users (tenant_id, branch_id, first_name, last_name, email, phone, role, pos_pin, password_hash, is_active)
        VALUES (${tenantId}, ${targetBranchId}, ${firstName}, ${lastName}, ${email}, ${phone || null}, ${role}, ${posPin || null}, ${hashedPassword}, TRUE);
      `);
    } else {
      return res.status(400).json({ error: 'Users table schema requires manual provisioning.' });
    }

    return res.status(201).json({
      success: true,
      message: `Provisioned ${fullName} (${role}). They can now sign in with their email and password.`,
    });
  } catch (error: any) {
    console.error('PROVISION EMPLOYEE ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to provision employee.' });
  }
}

export async function resetEmployeePassword(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized: Enterprise context missing.' });

    const empId = Number(req.params.id);
    const password = String(req.body?.password || '').trim();
    if (isNaN(empId) || empId <= 0 || password.length < 6) {
      return res.status(400).json({ error: 'Valid employee ID and password (min 6 characters) are required.' });
    }

    const colRes = await db.execute(sql`
      SELECT column_name FROM information_schema.columns WHERE table_name = 'users';
    `);
    const cols = new Set(
      (((colRes as any).rows || colRes || []) as any[]).map((c: any) => String(c.column_name))
    );

    const hashedPassword = await bcrypt.hash(password, 10);

    let upd: any;
    if (cols.has('password_hash')) {
      upd = await db.execute(sql`
        UPDATE users SET password_hash = ${hashedPassword}
        WHERE id = ${empId} AND tenant_id = ${tenantId}
        RETURNING id;
      `);
    } else if (cols.has('password')) {
      upd = await db.execute(sql`
        UPDATE users SET password = ${hashedPassword}
        WHERE id = ${empId} AND tenant_id = ${tenantId}
        RETURNING id;
      `);
    } else {
      return res.status(400).json({ error: 'Password column not found on users table.' });
    }

    if ((((upd as any).rows || upd || []) as any[]).length === 0) {
      return res.status(404).json({ error: 'Employee not found for this pharmacy tenant.' });
    }

    return res.status(200).json({ success: true, message: 'Password updated. Staff member can now sign in.' });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to reset employee password.' });
  }
}

export async function updateEmployeePin(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized: Enterprise context missing.' });
    await ensureWorkforceTables();

    const empId = Number(req.params.id);
    const posPin = String(req.body?.posPin || '').trim();
    if (isNaN(empId) || empId <= 0 || !/^\d{4,8}$/.test(posPin)) {
      return res.status(400).json({ error: 'Valid employee ID and 4–8 digit POS PIN are required.' });
    }

    const upd = await db.execute(sql`
      UPDATE users SET pos_pin = ${posPin} WHERE id = ${empId} AND tenant_id = ${tenantId} RETURNING id;
    `);
    if ((((upd as any).rows || upd || []) as any[]).length === 0) {
      return res.status(404).json({ error: 'Employee not found.' });
    }

    return res.status(200).json({ success: true, message: 'Updated POS fast-login PIN.' });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to update POS PIN.' });
  }
}

export async function toggleEmployeeStatus(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized: Enterprise context missing.' });
    const empId = Number(req.params.id);
    if (isNaN(empId) || empId <= 0) return res.status(400).json({ error: 'Invalid employee ID.' });

    const upd = await db.execute(sql`
      UPDATE users
      SET is_active = NOT COALESCE(is_active, TRUE)
      WHERE id = ${empId} AND tenant_id = ${tenantId}
      RETURNING id, is_active AS "isActive";
    `);
    const row = (((upd as any).rows || upd || []) as any[])[0];
    if (!row) return res.status(404).json({ error: 'Employee not found for this tenant.' });

    return res.status(200).json({ success: true, isActive: Boolean(row.isActive) });
  } catch (error: any) {
    return res.status(500).json({ error: 'Failed to update employee status.' });
  }
}

// =========================================================================
// 2. ROLE CLEARANCES & ACCESS AUTHORITY MATRIX
// =========================================================================

export async function getEnterpriseRoles(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized: Enterprise context missing.' });
    await ensureWorkforceTables();

    const [users, rRes] = await Promise.all([
      resolveUsersForTenant(tenantId),
      db.execute(sql`
        SELECT
          id,
          role_name AS "roleName",
          description,
          permissions,
          is_active AS "isActive",
          created_at AS "createdAt"
        FROM enterprise_roles
        WHERE tenant_id = ${tenantId} AND is_active = TRUE
        ORDER BY id ASC;
      `),
    ]);

    const countByRole: { [role: string]: number } = {};
    for (const u of users) {
      if (u.isActive && u.role) {
        countByRole[u.role] = (countByRole[u.role] || 0) + 1;
      }
    }

    const customRoles = (((rRes as any).rows || rRes || []) as any[]).map((r: any) => ({
      id: Number(r.id),
      roleName: String(r.roleName),
      description: r.description || null,
      permissions: Array.isArray(r.permissions) ? r.permissions : [],
      staffCount: countByRole[String(r.roleName).toUpperCase()] || 0,
      isCustom: true,
    }));

    const knownNames = new Set(customRoles.map((c: any) => c.roleName.toUpperCase()));
    const derivedRoles = Object.keys(countByRole)
      .filter((rn) => !knownNames.has(rn.toUpperCase()))
      .map((rn, idx) => ({
        id: -(idx + 1),
        roleName: rn,
        description: `Active role assigned to ${countByRole[rn]} pharmacy staff member(s).`,
        permissions: [] as string[],
        staffCount: countByRole[rn],
        isCustom: false,
      }));

    return res.status(200).json({
      authorityCatalog: PHARMACY_AUTHORITY_CATALOG,
      roles: [...customRoles, ...derivedRoles],
      employees: users,
    });
  } catch (error: any) {
    console.error('GET ENTERPRISE ROLES ERROR:', error);
    return res.status(500).json({ error: 'Failed to load enterprise roles.' });
  }
}

export async function createEnterpriseRole(req: Request, res: Response) {
  try {
    const { tenantId, userId } = resolveAuthContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized: Enterprise context missing.' });
    await ensureWorkforceTables();

    const roleName = String(req.body?.roleName || '').trim().toUpperCase().slice(0, 120);
    const description = req.body?.description ? String(req.body.description).trim().slice(0, 300) : null;
    const permissions = Array.isArray(req.body?.permissions)
      ? req.body.permissions.map((p: any) => String(p).trim()).filter(Boolean)
      : [];

    if (!roleName || roleName.length < 2) {
      return res.status(400).json({ error: 'Role name is required.' });
    }

    const ins = await db.execute(sql`
      INSERT INTO enterprise_roles (tenant_id, role_name, description, permissions, is_active, created_by)
      VALUES (${tenantId}, ${roleName}, ${description}, ${JSON.stringify(permissions)}::jsonb, TRUE, ${userId})
      ON CONFLICT (tenant_id, LOWER(role_name))
      DO UPDATE SET description = EXCLUDED.description, permissions = EXCLUDED.permissions, is_active = TRUE
      RETURNING id, role_name AS "roleName", permissions;
    `);
    const saved = (((ins as any).rows || ins || []) as any[])[0];

    return res.status(201).json({
      success: true,
      message: `Saved role "${saved.roleName}" with ${permissions.length} authority boundary(ies).`,
      role: saved,
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to save enterprise role.' });
  }
}

// =========================================================================
// 3. WEEKLY SHIFT PLANNER & ATTENDANCE
// =========================================================================

export async function getShiftsAndAttendance(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized: Enterprise context missing.' });
    await ensureWorkforceTables();

    const search = String(req.query.q || '').trim().toLowerCase();

    const [users, branches, sRes] = await Promise.all([
      resolveUsersForTenant(tenantId),
      resolveBranchesForTenant(tenantId),
      db.execute(sql`
        SELECT
          id,
          branch_id AS "branchId",
          staff_user_id AS "staffUserId",
          staff_name AS "staffName",
          staff_role AS "staffRole",
          branch_name AS "branchName",
          shift_date::text AS "shiftDate",
          start_time AS "startTime",
          end_time AS "endTime",
          scheduled_hours AS "scheduledHours",
          station_zone AS "stationZone",
          status,
          clock_in_at AS "clockInAt",
          clock_out_at AS "clockOutAt",
          COALESCE(break_minutes, 0) AS "breakMinutes",
          attendance_flag AS "attendanceFlag",
          notes
        FROM staff_shifts
        WHERE tenant_id = ${tenantId}
        ORDER BY shift_date DESC, id DESC
        LIMIT 300;
      `),
    ]);

    let rows = (((sRes as any).rows || sRes || []) as any[]).map((r: any) => ({
      id: Number(r.id),
      branchId: r.branchId ? Number(r.branchId) : null,
      staffUserId: Number(r.staffUserId),
      staffName: String(r.staffName),
      staffRole: r.staffRole || null,
      branchName: r.branchName || null,
      shiftDate: String(r.shiftDate || '').slice(0, 10),
      startTime: String(r.startTime || ''),
      endTime: String(r.endTime || ''),
      scheduledHours: Number(r.scheduledHours || 0),
      stationZone: String(r.stationZone || 'Dispensing Counter'),
      status: String(r.status || 'DRAFT'),
      clockInAt: r.clockInAt || null,
      clockOutAt: r.clockOutAt || null,
      breakMinutes: Number(r.breakMinutes || 0),
      attendanceFlag: String(r.attendanceFlag || 'PENDING'),
      notes: r.notes || null,
    }));

    if (search) {
      rows = rows.filter(
        (r) =>
          r.staffName.toLowerCase().includes(search) ||
          r.shiftDate.toLowerCase().includes(search) ||
          (r.branchName || '').toLowerCase().includes(search) ||
          r.stationZone.toLowerCase().includes(search)
      );
    }

    return res.status(200).json({
      staff: users.filter((u) => u.isActive),
      branches,
      shifts: rows,
    });
  } catch (error: any) {
    console.error('SHIFTS & ATTENDANCE FETCH ERROR:', error);
    return res.status(500).json({ error: 'Failed to load shift schedule and attendance.' });
  }
}

export async function scheduleStaffShift(req: Request, res: Response) {
  try {
    const { tenantId, branchId: defaultBranchId, userId: actorId } = resolveAuthContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized: Enterprise context missing.' });
    await ensureWorkforceTables();

    const staffUserId = Number(req.body?.staffUserId);
    const shiftDate = String(req.body?.shiftDate || '').trim();
    const startTime = String(req.body?.startTime || '08:00').trim();
    const endTime = String(req.body?.endTime || '17:00').trim();
    const scheduledHours = Number(req.body?.scheduledHours ?? 8);
    const stationZone = String(req.body?.stationZone || 'Dispensing Counter').trim().slice(0, 120);
    const status = String(req.body?.status || 'DRAFT').toUpperCase() === 'PUBLISHED' ? 'PUBLISHED' : 'DRAFT';
    const notes = req.body?.notes ? String(req.body.notes).trim().slice(0, 300) : null;
    const chosenBranchId = req.body?.branchId ? Number(req.body.branchId) : defaultBranchId;

    if (isNaN(staffUserId) || staffUserId <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(shiftDate)) {
      return res.status(400).json({ error: 'Select a valid employee and shift date.' });
    }

    const users = await resolveUsersForTenant(tenantId);
    const member = users.find((u) => u.id === staffUserId);
    if (!member) return res.status(404).json({ error: 'Employee not found for this pharmacy tenant.' });

    const branches = await resolveBranchesForTenant(tenantId);
    const matchedBranch = branches.find((b) => b.id === chosenBranchId) || branches[0] || null;

    const ins = await db.execute(sql`
      INSERT INTO staff_shifts (
        tenant_id, branch_id, staff_user_id, staff_name, staff_role, branch_name,
        shift_date, start_time, end_time, scheduled_hours, station_zone, status, notes, created_by
      )
      VALUES (
        ${tenantId},
        ${matchedBranch ? matchedBranch.id : chosenBranchId},
        ${member.id},
        ${member.fullName},
        ${member.role},
        ${matchedBranch ? matchedBranch.name : null},
        ${shiftDate}::date,
        ${startTime},
        ${endTime},
        ${isNaN(scheduledHours) || scheduledHours <= 0 ? '8.00' : scheduledHours.toFixed(2)},
        ${stationZone},
        ${status},
        ${notes},
        ${actorId}
      )
      RETURNING id;
    `);

    return res.status(201).json({
      success: true,
      id: Number((((ins as any).rows || ins || []) as any[])[0]?.id || 0),
      message: `Added ${status.toLowerCase()} shift for ${member.fullName} on ${shiftDate}.`,
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to schedule shift.' });
  }
}

export async function publishWeekShifts(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized: Enterprise context missing.' });
    await ensureWorkforceTables();

    const weekStart = String(req.body?.weekStart || '').trim();
    const weekEnd = String(req.body?.weekEnd || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart) || !/^\d{4}-\d{2}-\d{2}$/.test(weekEnd)) {
      return res.status(400).json({ error: 'Valid weekStart and weekEnd dates required.' });
    }

    const upd = await db.execute(sql`
      UPDATE staff_shifts
      SET status = 'PUBLISHED', updated_at = NOW()
      WHERE tenant_id = ${tenantId}
        AND shift_date >= ${weekStart}::date
        AND shift_date <= ${weekEnd}::date
        AND status = 'DRAFT'
      RETURNING id;
    `);
    const count = (((upd as any).rows || upd || []) as any[]).length;
    return res.status(200).json({ success: true, publishedCount: count });
  } catch (error: any) {
    return res.status(500).json({ error: 'Failed to publish draft shifts.' });
  }
}

export async function copyPriorWeekShifts(req: Request, res: Response) {
  try {
    const { tenantId, userId } = resolveAuthContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized: Enterprise context missing.' });
    await ensureWorkforceTables();

    const weekStart = String(req.body?.weekStart || '').trim();
    const weekEnd = String(req.body?.weekEnd || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart) || !/^\d{4}-\d{2}-\d{2}$/.test(weekEnd)) {
      return res.status(400).json({ error: 'Valid weekStart and weekEnd dates required.' });
    }

    const priorRes = await db.execute(sql`
      SELECT *
      FROM staff_shifts
      WHERE tenant_id = ${tenantId}
        AND shift_date >= (${weekStart}::date - INTERVAL '7 days')
        AND shift_date <= (${weekEnd}::date - INTERVAL '7 days');
    `);
    const priorShifts = (((priorRes as any).rows || priorRes || []) as any[]);
    let copied = 0;

    for (const ps of priorShifts) {
      const targetDateStr = new Date(new Date(String(ps.shift_date).slice(0, 10) + 'T00:00:00Z').getTime() + 7 * 86400000)
        .toISOString()
        .slice(0, 10);
      await db.execute(sql`
        INSERT INTO staff_shifts (
          tenant_id, branch_id, staff_user_id, staff_name, staff_role, branch_name,
          shift_date, start_time, end_time, scheduled_hours, station_zone, status, notes, created_by
        )
        VALUES (
          ${tenantId}, ${ps.branch_id}, ${ps.staff_user_id}, ${ps.staff_name}, ${ps.staff_role},
          ${ps.branch_name}, ${targetDateStr}::date, ${ps.start_time}, ${ps.end_time},
          ${ps.scheduled_hours}, ${ps.station_zone || 'Dispensing Counter'}, 'DRAFT', ${ps.notes}, ${userId}
        );
      `);
      copied += 1;
    }

    return res.status(200).json({ success: true, copiedCount: copied });
  } catch (error: any) {
    return res.status(500).json({ error: 'Failed to copy prior week shifts.' });
  }
}

export async function clockAttendanceAction(req: Request, res: Response) {
  try {
    const { tenantId, tokenName, userId } = resolveAuthContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized: Enterprise context missing.' });
    await ensureWorkforceTables();

    const shiftId = Number(req.params.id);
    const action = String(req.body?.action || '').toUpperCase();
    const isManualOverride = Boolean(req.body?.isManualOverride);

    if (isNaN(shiftId) || shiftId <= 0 || !['CLOCK_IN', 'CLOCK_OUT'].includes(action)) {
      return res.status(400).json({ error: 'Valid shift ID and CLOCK_IN or CLOCK_OUT action required.' });
    }

    const sRes = await db.execute(sql`
      SELECT * FROM staff_shifts WHERE id = ${shiftId} AND tenant_id = ${tenantId} LIMIT 1;
    `);
    const shift = (((sRes as any).rows || sRes || []) as any[])[0];
    if (!shift) return res.status(404).json({ error: 'Shift record not found for this tenant.' });

    const flagLabel = isManualOverride ? 'MANUAL_OVERRIDE' : 'VERIFIED';

    if (action === 'CLOCK_IN') {
      await db.execute(sql`
        UPDATE staff_shifts
        SET clock_in_at = COALESCE(clock_in_at, NOW()), status = 'IN_PROGRESS', attendance_flag = ${flagLabel}, updated_at = NOW()
        WHERE id = ${shiftId} AND tenant_id = ${tenantId};
      `);
      return res.status(200).json({ success: true, message: `Clocked in ${shift.staff_name}.` });
    }

    await db.execute(sql`
      UPDATE staff_shifts
      SET
        clock_in_at = COALESCE(clock_in_at, NOW() - INTERVAL '8 hours'),
        clock_out_at = NOW(),
        status = 'COMPLETED',
        attendance_flag = CASE WHEN ${isManualOverride} THEN 'MANUAL_OVERRIDE' ELSE COALESCE(attendance_flag, 'VERIFIED') END,
        updated_at = NOW()
      WHERE id = ${shiftId} AND tenant_id = ${tenantId};
    `);

    return res.status(200).json({
      success: true,
      message: `Clocked out ${shift.staff_name} (${tokenName || `User #${userId}`}).`,
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to update attendance clock.' });
  }
}

// =========================================================================
// 4. SHIFT HANDOVER NOTES
// =========================================================================

export async function getShiftHandovers(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized: Enterprise context missing.' });
    await ensureWorkforceTables();

    const [users, branches, hRes, tRes] = await Promise.all([
      resolveUsersForTenant(tenantId),
      resolveBranchesForTenant(tenantId),
      db.execute(sql`
        SELECT *
        FROM shift_handovers
        WHERE tenant_id = ${tenantId}
        ORDER BY id DESC
        LIMIT 100;
      `),
      db.execute(sql`
        SELECT status, COALESCE(cash_variance, 0) AS "variance"
        FROM cash_register_shifts
        WHERE tenant_id = ${tenantId};
      `),
    ]);

    const handovers = (((hRes as any).rows || hRes || []) as any[]).map((h: any) => ({
      id: Number(h.id),
      branchId: h.branch_id ? Number(h.branch_id) : null,
      branchName: String(h.branch_name || 'Main Dispensary'),
      shiftType: String(h.shift_type || 'Morning Shift'),
      handoverDate: String(h.handover_date || h.created_at || '').slice(0, 10),
      outgoingName: String(h.outgoing_name || '—'),
      incomingName: h.incoming_name || '—',
      openingFloat: Number(h.opening_float || 0),
      tillCashAmount: Number(h.till_cash_amount || 0),
      cashVariance: Number(h.cash_variance || 0),
      pendingItemsSummary: h.pending_items_summary || null,
      stockAlertsNote: h.stock_alerts_note || null,
      facilityHealthNote: h.facility_health_note || null,
      handoverNotes: String(h.handover_notes || ''),
      checklist: h.checklist || null,
      status: String(h.status || 'PENDING_REVIEW'),
      createdAt: h.created_at || null,
    }));

    const tillRows = (((tRes as any).rows || tRes || []) as any[]);
    const balancedTills = tillRows.filter(
      (t: any) => String(t.status).toUpperCase() === 'BALANCED' && Math.abs(Number(t.variance || 0)) < 0.01
    ).length;
    const cashDiscrepancies = tillRows.filter(
      (t: any) => Math.abs(Number(t.variance || 0)) >= 0.01
    ).length;
    const pendingSignOff = handovers.filter((h) => h.status !== 'SIGNED_OFF').length;

    return res.status(200).json({
      kpis: {
        totalShiftLogs: handovers.length,
        pendingSignOff,
        balancedTills,
        cashDiscrepancies,
      },
      staff: users.filter((u) => u.isActive),
      branches,
      handovers,
    });
  } catch (error: any) {
    console.error('GET HANDOVERS ERROR:', error);
    return res.status(500).json({ error: 'Failed to load shift handover notes.' });
  }
}

export async function createShiftHandover(req: Request, res: Response) {
  try {
    const { tenantId, branchId: defaultBranchId, userId, tokenName } = resolveAuthContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized: Enterprise context missing.' });
    await ensureWorkforceTables();

    const outgoingName = String(req.body?.outgoingName || tokenName || '').trim();
    const incomingName = req.body?.incomingName ? String(req.body.incomingName).trim() : null;
    const shiftType = String(req.body?.shiftType || 'Morning Shift').trim().slice(0, 40);
    const handoverDate = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.handoverDate || ''))
      ? String(req.body.handoverDate)
      : new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);
    const openingFloat = Number(req.body?.openingFloat ?? 0);
    const tillCashAmount = Number(req.body?.tillCashAmount ?? 0);
    const cashVariance = Number((tillCashAmount - openingFloat).toFixed(2));
    const pendingItemsSummary = req.body?.pendingItemsSummary ? String(req.body.pendingItemsSummary).trim().slice(0, 300) : null;
    const stockAlertsNote = req.body?.stockAlertsNote ? String(req.body.stockAlertsNote).trim().slice(0, 300) : null;
    const facilityHealthNote = req.body?.facilityHealthNote ? String(req.body.facilityHealthNote).trim().slice(0, 300) : null;
    const handoverNotes = String(req.body?.handoverNotes || '').trim();
    const checklist = req.body?.checklist || null;
    const chosenBranchId = req.body?.branchId ? Number(req.body.branchId) : defaultBranchId;

    if (!outgoingName || handoverNotes.length < 3) {
      return res.status(400).json({ error: 'Outgoing staff name and handover notes are required.' });
    }

    const branches = await resolveBranchesForTenant(tenantId);
    const matchedBranch = branches.find((b) => b.id === chosenBranchId) || branches[0] || null;

    const ins = await db.execute(sql`
      INSERT INTO shift_handovers (
        tenant_id, branch_id, branch_name, shift_type, handover_date,
        outgoing_user_id, outgoing_name, incoming_name,
        opening_float, till_cash_amount, cash_variance,
        pending_items_summary, stock_alerts_note, facility_health_note,
        handover_notes, checklist, status
      )
      VALUES (
        ${tenantId},
        ${matchedBranch ? matchedBranch.id : chosenBranchId},
        ${matchedBranch ? matchedBranch.name : 'Main Dispensary'},
        ${shiftType},
        ${handoverDate}::date,
        ${userId},
        ${outgoingName},
        ${incomingName},
        ${isNaN(openingFloat) ? '0.00' : openingFloat.toFixed(2)},
        ${isNaN(tillCashAmount) ? '0.00' : tillCashAmount.toFixed(2)},
        ${isNaN(cashVariance) ? '0.00' : cashVariance.toFixed(2)},
        ${pendingItemsSummary},
        ${stockAlertsNote},
        ${facilityHealthNote},
        ${handoverNotes},
        ${checklist ? JSON.stringify(checklist) : null}::jsonb,
        'PENDING_REVIEW'
      )
      RETURNING id;
    `);

    return res.status(201).json({
      success: true,
      id: Number((((ins as any).rows || ins || []) as any[])[0]?.id || 0),
      message: 'Signed and submitted shift handover log.',
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to record handover.' });
  }
}

export async function acknowledgeShiftHandover(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized: Enterprise context missing.' });
    await ensureWorkforceTables();

    const id = Number(req.params.id);
    if (isNaN(id) || id <= 0) return res.status(400).json({ error: 'Invalid handover ID.' });

    const upd = await db.execute(sql`
      UPDATE shift_handovers
      SET status = 'SIGNED_OFF', acknowledged_at = NOW()
      WHERE id = ${id} AND tenant_id = ${tenantId}
      RETURNING id;
    `);
    if ((((upd as any).rows || upd || []) as any[]).length === 0) {
      return res.status(404).json({ error: 'Handover log not found.' });
    }
    return res.status(200).json({ success: true, message: 'Handover signed off.' });
  } catch (error: any) {
    return res.status(500).json({ error: 'Failed to sign off handover.' });
  }
}

// =========================================================================
// 5. CASH DRAWER CUSTODIANS & TERMINAL ALLOCATIONS
// =========================================================================

export async function getCashDrawers(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized: Enterprise context missing.' });
    await ensureWorkforceTables();

    const [users, branches, dRes] = await Promise.all([
      resolveUsersForTenant(tenantId),
      resolveBranchesForTenant(tenantId),
      db.execute(sql`
        SELECT
          d.*,
          COALESCE(
            NULLIF(TRIM(to_jsonb(b)->>'branch_name'), ''),
            NULLIF(TRIM(to_jsonb(b)->>'name'), ''),
            'Main Dispensary'
          ) AS "branchName"
        FROM cash_register_shifts d
        LEFT JOIN branches b ON d.branch_id = b.id AND b.tenant_id = ${tenantId}
        WHERE d.tenant_id = ${tenantId}
        ORDER BY d.opened_at DESC, d.id DESC
        LIMIT 150;
      `),
    ]);

    const drawers = (((dRes as any).rows || dRes || []) as any[]).map((d: any) => ({
      id: Number(d.id),
      branchId: d.branch_id ? Number(d.branch_id) : null,
      branchName: String(d.branchName || 'Main Dispensary'),
      shiftNumber: String(d.shift_number),
      registerName: String(d.register_name),
      shiftType: String(d.shift_type || 'Morning Shift'),
      operationalDate: String(d.operational_date || '').slice(0, 10),
      cashierName: d.cashier_name || '—',
      supervisorName: d.supervisor_name || '—',
      openingFloat: Number(d.opening_float || 0),
      maxTillLimit: Number(d.max_till_limit || 0),
      expectedCash: Number(d.expected_cash || 0),
      physicalCount: d.physical_count !== null && d.physical_count !== undefined ? Number(d.physical_count) : null,
      cashVariance: d.cash_variance !== null && d.cash_variance !== undefined ? Number(d.cash_variance) : null,
      allowOpenTill: Boolean(d.allow_open_till),
      allowRefunds: Boolean(d.allow_refunds),
      allowDiscounts: Boolean(d.allow_discounts),
      supervisorNotes: d.supervisor_notes || null,
      status: String(d.status || 'OPEN'),
      openedAt: d.opened_at,
      closedAt: d.closed_at || null,
    }));

    const activeOpenDrawers = drawers.filter((d) => d.status === 'OPEN');
    const entrustedFloat = activeOpenDrawers.reduce((sum, d) => sum + d.openingFloat, 0);
    const refundAuthorizedCount = activeOpenDrawers.filter((d) => d.allowRefunds).length;

    return res.status(200).json({
      kpis: {
        activeCustodiansOpen: activeOpenDrawers.length,
        entrustedFloat: Number(entrustedFloat.toFixed(2)),
        refundAuthorizedCount,
        totalAllocations: drawers.length,
      },
      staff: users.filter((u) => u.isActive),
      branches,
      drawers,
    });
  } catch (error: any) {
    console.error('GET CASH DRAWERS ERROR:', error);
    return res.status(500).json({ error: 'Failed to load cash drawer sessions.' });
  }
}

export async function openTillFloat(req: Request, res: Response) {
  try {
    const { tenantId, branchId: defaultBranchId, userId, tokenName } = resolveAuthContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized: Enterprise context missing.' });
    await ensureWorkforceTables();

    const registerName = String(req.body?.registerName || '').trim().slice(0, 120);
    const shiftType = String(req.body?.shiftType || 'Morning Shift').trim().slice(0, 40);
    const openingFloat = Number(req.body?.openingFloat ?? 0);
    const maxTillLimit = Number(req.body?.maxTillLimit ?? 0);
    const cashierName = String(req.body?.cashierName || tokenName || '').trim();
    const chosenBranchId = req.body?.branchId ? Number(req.body.branchId) : defaultBranchId;
    const allowOpenTill = req.body?.allowOpenTill !== false;
    const allowRefunds = Boolean(req.body?.allowRefunds);
    const allowDiscounts = Boolean(req.body?.allowDiscounts);
    const supervisorNotes = req.body?.supervisorNotes ? String(req.body.supervisorNotes).trim().slice(0, 300) : null;
    const opDate = /^\d{4}-\d{2}-\d{2}$/.test(String(req.body?.assignmentDate || ''))
      ? String(req.body.assignmentDate)
      : new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);

    if (!registerName || isNaN(openingFloat) || openingFloat < 0) {
      return res.status(400).json({ error: 'Physical cash drawer and non-negative opening float are required.' });
    }

    const shiftNumber = `TILL-${opDate.replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;

    const ins = await db.execute(sql`
      INSERT INTO cash_register_shifts (
        tenant_id, branch_id, shift_number, register_name, shift_type, operational_date,
        cashier_user_id, cashier_name, opening_float, max_till_limit, expected_cash,
        allow_open_till, allow_refunds, allow_discounts, supervisor_notes,
        supervisor_user_id, supervisor_name, status
      )
      VALUES (
        ${tenantId},
        ${chosenBranchId},
        ${shiftNumber},
        ${registerName},
        ${shiftType},
        ${opDate}::date,
        ${userId},
        ${cashierName || 'Dispenser'},
        ${openingFloat.toFixed(2)},
        ${isNaN(maxTillLimit) || maxTillLimit < 0 ? '0.00' : maxTillLimit.toFixed(2)},
        ${openingFloat.toFixed(2)},
        ${allowOpenTill},
        ${allowRefunds},
        ${allowDiscounts},
        ${supervisorNotes},
        ${userId},
        ${tokenName || null},
        'OPEN'
      )
      RETURNING id;
    `);

    return res.status(201).json({
      success: true,
      id: Number((((ins as any).rows || ins || []) as any[])[0]?.id || 0),
      message: `Assigned cash drawer custody ${shiftNumber} on ${registerName}.`,
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to assign cash drawer custody.' });
  }
}

export async function closeTillFloat(req: Request, res: Response) {
  try {
    const { tenantId, userId } = resolveAuthContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized: Enterprise context missing.' });
    await ensureWorkforceTables();

    const drawerId = Number(req.params.id);
    const physicalCount = Number(req.body?.physicalCount);
    if (isNaN(drawerId) || drawerId <= 0 || isNaN(physicalCount) || physicalCount < 0) {
      return res.status(400).json({ error: 'Valid drawer ID and physical cash count are required.' });
    }

    const dRes = await db.execute(sql`
      SELECT * FROM cash_register_shifts WHERE id = ${drawerId} AND tenant_id = ${tenantId} LIMIT 1;
    `);
    const drawer = (((dRes as any).rows || dRes || []) as any[])[0];
    if (!drawer) return res.status(404).json({ error: 'Till session not found.' });

    const expected = Number(drawer.expected_cash || drawer.opening_float || 0);
    const variance = Number((physicalCount - expected).toFixed(2));
    const nextStatus = Math.abs(variance) < 0.01 ? 'BALANCED' : 'PENDING_APPROVAL';

    await db.execute(sql`
      UPDATE cash_register_shifts
      SET
        physical_count = ${physicalCount.toFixed(2)},
        cash_variance = ${variance.toFixed(2)},
        status = ${nextStatus},
        closed_at = NOW(),
        closed_by = ${userId},
        updated_at = NOW()
      WHERE id = ${drawerId} AND tenant_id = ${tenantId};
    `);

    return res.status(200).json({
      success: true,
      message: `Released & reconciled ${drawer.shift_number} (Variance: KES ${variance.toFixed(2)}).`,
    });
  } catch (error: any) {
    return res.status(500).json({ error: error.message || 'Failed to close till float.' });
  }
}