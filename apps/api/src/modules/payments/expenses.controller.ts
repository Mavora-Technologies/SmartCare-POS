import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';

let expensesTablesInitialized = false;

async function ensureExpensesTables() {
  if (expensesTablesInitialized) return;

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS expense_gl_accounts (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      gl_code VARCHAR(32) NOT NULL,
      category_name VARCHAR(150) NOT NULL,
      default_vat_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_by INTEGER,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS uq_expense_gl_tenant_code
    ON expense_gl_accounts (tenant_id, gl_code);
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS pharmacy_expenses (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      branch_id INTEGER,
      voucher_number VARCHAR(64) NOT NULL,
      expense_date DATE NOT NULL,
      claimant_user_id INTEGER,
      claimant_name VARCHAR(255) NOT NULL,
      gl_account_id INTEGER,
      category_name VARCHAR(150) NOT NULL,
      gl_account_code VARCHAR(32) NOT NULL,
      payee_name VARCHAR(255) NOT NULL,
      description TEXT NOT NULL,
      kra_etr_number VARCHAR(120),
      subtotal NUMERIC(14, 2) NOT NULL,
      vat_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
      vat_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
      total_payable NUMERIC(14, 2) NOT NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'PENDING_REVIEW',
      reviewed_by INTEGER,
      reviewer_name VARCHAR(255),
      reviewed_at TIMESTAMP,
      review_notes TEXT,
      disbursement_method VARCHAR(100),
      clearing_channel VARCHAR(150),
      payment_reference VARCHAR(150),
      disbursed_by INTEGER,
      disbursed_at TIMESTAMP,
      synced_settlement_id INTEGER,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    ALTER TABLE pharmacy_expenses
    ADD COLUMN IF NOT EXISTS gl_account_id INTEGER;
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_pharmacy_expenses_tenant
    ON pharmacy_expenses (tenant_id, expense_date DESC, created_at DESC);
  `);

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

  expensesTablesInitialized = true;
}

function resolveAuthContext(req: Request) {
  const user = (req as any).user || {};
  const rawTenant = Number(user?.tenantId ?? req.body?.tenantId ?? 0);
  const rawBranch = Number(user?.branchId ?? req.body?.branchId ?? 0);
  const rawUser = Number(user?.userId ?? user?.id ?? req.body?.userId ?? 0);
  const role = String(user?.role || user?.userRole || '').toLowerCase();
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
    role,
    tokenName: String(tokenName).trim(),
  };
}

async function resolveUserDisplayName(
  tenantId: number,
  userId: number | null,
  tokenName: string
): Promise<string> {
  if (tokenName) return tokenName;
  if (!userId) return '';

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
    // Fall through cleanly if users table schema differs
  }
  return `User #${userId}`;
}

export async function getExpensesLedger(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureExpensesTables();

    // 1. Tenant GL Accounts strictly from PostgreSQL
    const glRes = await db.execute(sql`
      SELECT
        id,
        gl_code AS "code",
        category_name AS "name",
        default_vat_rate AS "defaultVatRate"
      FROM expense_gl_accounts
      WHERE tenant_id = ${tenantId} AND is_active = TRUE
      ORDER BY gl_code ASC;
    `);
    const glAccounts = (((glRes as any).rows || glRes || []) as any[]).map((g) => ({
      id: Number(g.id),
      code: String(g.code),
      name: String(g.name),
      defaultVatRate: Number(g.defaultVatRate || 0),
    }));

    // 2. Tenant Expense Vouchers joined bidirectionally with treasury_settlements
    const expRes = await db.execute(sql`
      SELECT
        pe.id,
        pe.voucher_number AS "voucherNumber",
        pe.expense_date AS "expenseDate",
        pe.claimant_user_id AS "claimantUserId",
        pe.claimant_name AS "claimantName",
        pe.gl_account_id AS "glAccountId",
        pe.category_name AS "categoryName",
        pe.gl_account_code AS "glAccountCode",
        pe.payee_name AS "payeeName",
        pe.description,
        pe.kra_etr_number AS "kraEtrNumber",
        pe.subtotal,
        pe.vat_rate AS "vatRate",
        pe.vat_amount AS "vatAmount",
        pe.total_payable AS "totalPayable",
        pe.status,
        pe.reviewer_name AS "reviewerName",
        pe.reviewed_at AS "reviewedAt",
        pe.review_notes AS "reviewNotes",
        pe.disbursement_method AS "disbursementMethod",
        pe.clearing_channel AS "clearingChannel",
        pe.payment_reference AS "paymentReference",
        pe.disbursed_at AS "disbursedAt",
        pe.synced_settlement_id AS "syncedSettlementId",
        ts.clearing_status AS "settlementClearingStatus",
        ts.reconciled_at AS "settlementReconciledAt",
        pe.created_at AS "createdAt"
      FROM pharmacy_expenses pe
      LEFT JOIN treasury_settlements ts
        ON pe.synced_settlement_id = ts.id AND ts.tenant_id = ${tenantId}
      WHERE pe.tenant_id = ${tenantId}
      ORDER BY pe.expense_date DESC, pe.created_at DESC
      LIMIT 300;
    `);

    const expenses: any[] = (((expRes as any).rows || expRes || []) as any[]).map((row) => ({
      ...row,
      subtotal: Number(row.subtotal || 0),
      vatRate: Number(row.vatRate || 0),
      vatAmount: Number(row.vatAmount || 0),
      totalPayable: Number(row.totalPayable || 0),
    }));

    // 3. Discover clearing channels and payment methods strictly from tenant's live DB records
    const channelSet = new Set();
    const methodSet = new Set();

    for (const exp of expenses) {
      if (exp.clearingChannel) channelSet.add(String(exp.clearingChannel));
      if (exp.disbursementMethod) methodSet.add(String(exp.disbursementMethod));
    }

    try {
      const tsOptRes = await db.execute(sql`
        SELECT DISTINCT clearing_channel AS "channel", payment_method AS "method"
        FROM treasury_settlements
        WHERE tenant_id = ${tenantId}
        LIMIT 100;
      `);
      for (const row of (((tsOptRes as any).rows || tsOptRes || []) as any[])) {
        if (row.channel) channelSet.add(String(row.channel));
        if (row.method) methodSet.add(String(row.method));
      }
    } catch {
      // Optional enrichment
    }

    try {
      const payMethodRes = await db.execute(sql`
        SELECT DISTINCT p.payment_method AS "method"
        FROM payments p
        INNER JOIN sales s ON p.sale_id = s.id
        WHERE s.tenant_id = ${tenantId} AND p.payment_method IS NOT NULL
        LIMIT 50;
      `);
      for (const row of (((payMethodRes as any).rows || payMethodRes || []) as any[])) {
        if (row.method) methodSet.add(String(row.method));
      }
    } catch {
      // Optional enrichment
    }

    // 4. Tenant Staff List strictly from PostgreSQL
    let staffList: any[] = [];
    try {
      const staffRes = await db.execute(sql`
        SELECT
          u.id,
          COALESCE(
            NULLIF(TRIM(to_jsonb(u)->>'full_name'), ''),
            NULLIF(TRIM(to_jsonb(u)->>'name'), ''),
            NULLIF(TRIM(CONCAT(COALESCE(to_jsonb(u)->>'first_name', ''), ' ', COALESCE(to_jsonb(u)->>'last_name', ''))), ''),
            NULLIF(TRIM(to_jsonb(u)->>'email'), '')
          ) AS "name",
          COALESCE(to_jsonb(u)->>'role', '') AS "role"
        FROM users u
        WHERE u.tenant_id = ${tenantId}
        ORDER BY u.id ASC
        LIMIT 100;
      `);
      staffList = (((staffRes as any).rows || staffRes || []) as any[])
        .filter((u) => u.name)
        .map((u) => ({ id: Number(u.id), name: String(u.name), role: String(u.role || '') }));
    } catch {
      // Skip if tenant user schema differs
    }

    // 5. KPI totals computed strictly from persisted tenant records
    const pendingItems = expenses.filter((e) => e.status === 'PENDING_REVIEW');
    const approvedItems = expenses.filter((e) => e.status === 'APPROVED');
    const disbursedItems = expenses.filter((e) => e.status === 'DISBURSED');
    const declinedItems = expenses.filter((e) => e.status === 'DECLINED');

    return res.status(200).json({
      summary: {
        pendingReviewAmount: pendingItems.reduce((sum, e) => sum + e.totalPayable, 0),
        pendingReviewCount: pendingItems.length,
        approvedForPayoutAmount: approvedItems.reduce((sum, e) => sum + e.totalPayable, 0),
        approvedForPayoutCount: approvedItems.length,
        disbursedAmount: disbursedItems.reduce((sum, e) => sum + e.totalPayable, 0),
        disbursedCount: disbursedItems.length,
        reconciledDisbursedCount: disbursedItems.filter(
          (e) => e.settlementClearingStatus === 'RECONCILED'
        ).length,
        declinedCount: declinedItems.length,
        declinedAmount: declinedItems.reduce((sum, e) => sum + e.totalPayable, 0),
      },
      glAccounts,
      clearingChannels: Array.from(channelSet),
      disbursementMethods: Array.from(methodSet),
      staffList,
      expenses,
    });
  } catch (error: any) {
    console.error('EXPENSES LEDGER FETCH ERROR:', error);
    return res.status(500).json({ error: 'Failed to load corporate expense claims ledger.' });
  }
}

export async function createExpenseGlAccount(req: Request, res: Response) {
  try {
    const { tenantId, userId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureExpensesTables();

    const { code, name, defaultVatRate } = req.body;
    const cleanCode = String(code || '').trim().toUpperCase().slice(0, 32);
    const cleanName = String(name || '').trim().slice(0, 150);
    const vatRate = Number(defaultVatRate ?? 0);

    if (!cleanCode || !cleanName) {
      return res.status(400).json({ error: 'GL account code and category name are required.' });
    }
    if (isNaN(vatRate) || vatRate < 0 || vatRate > 100) {
      return res.status(400).json({ error: 'Default VAT rate must be between 0 and 100.' });
    }

    const upsertRes = await db.execute(sql`
      INSERT INTO expense_gl_accounts (
        tenant_id,
        gl_code,
        category_name,
        default_vat_rate,
        is_active,
        created_by
      )
      VALUES (
        ${tenantId},
        ${cleanCode},
        ${cleanName},
        ${vatRate.toFixed(2)},
        TRUE,
        ${userId}
      )
      ON CONFLICT (tenant_id, gl_code)
      DO UPDATE SET
        category_name = EXCLUDED.category_name,
        default_vat_rate = EXCLUDED.default_vat_rate,
        is_active = TRUE
      RETURNING
        id,
        gl_code AS "code",
        category_name AS "name",
        default_vat_rate AS "defaultVatRate";
    `);

    const saved = (((upsertRes as any).rows || upsertRes || []) as any[])[0];
    return res.status(201).json({
      success: true,
      glAccount: {
        id: Number(saved.id),
        code: String(saved.code),
        name: String(saved.name),
        defaultVatRate: Number(saved.defaultVatRate || 0),
      },
    });
  } catch (error: any) {
    console.error('CREATE GL ACCOUNT ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to save GL account.' });
  }
}

export async function archiveExpenseGlAccount(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureExpensesTables();

    const glId = Number(req.params.id);
    if (isNaN(glId) || glId <= 0) {
      return res.status(400).json({ error: 'Invalid GL account ID.' });
    }

    const archRes = await db.execute(sql`
      UPDATE expense_gl_accounts
      SET is_active = FALSE
      WHERE id = ${glId} AND tenant_id = ${tenantId}
      RETURNING id;
    `);

    const archived = (((archRes as any).rows || archRes || []) as any[])[0];
    if (!archived) {
      return res.status(404).json({ error: 'GL account not found for this pharmacy tenant.' });
    }

    return res.status(200).json({ success: true, archivedId: glId });
  } catch (error: any) {
    console.error('ARCHIVE GL ACCOUNT ERROR:', error);
    return res.status(500).json({ error: 'Failed to archive GL account.' });
  }
}

export async function createExpenseVoucher(req: Request, res: Response) {
  try {
    const { tenantId, branchId, userId, tokenName } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureExpensesTables();

    const {
      expenseDate,
      claimantUserId,
      claimantName,
      glAccountId,
      glAccountCode,
      categoryName,
      payeeName,
      description,
      kraEtrNumber,
      subtotal,
      vatRate,
    } = req.body;

    const numericSubtotal = Number(subtotal);
    const numericVatRate = Number(vatRate ?? 0);

    if (!payeeName?.trim() || !description?.trim() || isNaN(numericSubtotal) || numericSubtotal <= 0) {
      return res.status(400).json({
        error: 'Payee, description, and a positive subtotal amount are required.',
      });
    }

    if (isNaN(numericVatRate) || numericVatRate < 0 || numericVatRate > 100) {
      return res.status(400).json({ error: 'Invalid VAT rate percentage.' });
    }

    // Resolve GL Account strictly within this tenant
    let resolvedGlId: number | null = null;
    let resolvedGlCode = '';
    let resolvedCatName = '';

    if (glAccountId) {
      const glRes = await db.execute(sql`
        SELECT id, gl_code AS "code", category_name AS "name"
        FROM expense_gl_accounts
        WHERE id = ${Number(glAccountId)} AND tenant_id = ${tenantId} AND is_active = TRUE
        LIMIT 1;
      `);
      const glRow = (((glRes as any).rows || glRes || []) as any[])[0];
      if (!glRow) {
        return res.status(404).json({ error: 'Selected GL account not found for this pharmacy tenant.' });
      }
      resolvedGlId = Number(glRow.id);
      resolvedGlCode = String(glRow.code);
      resolvedCatName = String(glRow.name);
    } else if (glAccountCode?.trim() && categoryName?.trim()) {
      const cleanCode = String(glAccountCode).trim().toUpperCase().slice(0, 32);
      const cleanName = String(categoryName).trim().slice(0, 150);

      const upsertGl = await db.execute(sql`
        INSERT INTO expense_gl_accounts (
          tenant_id, gl_code, category_name, default_vat_rate, is_active, created_by
        )
        VALUES (
          ${tenantId}, ${cleanCode}, ${cleanName}, ${numericVatRate.toFixed(2)}, TRUE, ${userId}
        )
        ON CONFLICT (tenant_id, gl_code)
        DO UPDATE SET category_name = EXCLUDED.category_name, is_active = TRUE
        RETURNING id, gl_code AS "code", category_name AS "name";
      `);
      const savedGl = (((upsertGl as any).rows || upsertGl || []) as any[])[0];
      resolvedGlId = Number(savedGl.id);
      resolvedGlCode = String(savedGl.code);
      resolvedCatName = String(savedGl.name);
    } else {
      return res.status(400).json({
        error: 'Select a saved GL account or enter a new GL code and category name.',
      });
    }

    const vatAmount = Number(((numericSubtotal * numericVatRate) / 100).toFixed(2));
    const totalPayable = Number((numericSubtotal + vatAmount).toFixed(2));
    const cleanDate =
      expenseDate && /^\d{4}-\d{2}-\d{2}$/.test(String(expenseDate))
        ? String(expenseDate)
        : new Date().toISOString().slice(0, 10);

    const voucherNumber = `EXP-${cleanDate.slice(0, 4)}-${Math.floor(100000 + Math.random() * 900000)}`;
    const resolvedClaimantId = claimantUserId ? Number(claimantUserId) : userId;
    const resolvedClaimantName =
      claimantName?.trim() || (await resolveUserDisplayName(tenantId, resolvedClaimantId, tokenName));

    if (!resolvedClaimantName) {
      return res.status(400).json({ error: 'Claimant staff name could not be resolved. Please select or enter a claimant.' });
    }

    const insertRes = await db.execute(sql`
      INSERT INTO pharmacy_expenses (
        tenant_id,
        branch_id,
        voucher_number,
        expense_date,
        claimant_user_id,
        claimant_name,
        gl_account_id,
        category_name,
        gl_account_code,
        payee_name,
        description,
        kra_etr_number,
        subtotal,
        vat_rate,
        vat_amount,
        total_payable,
        status
      )
      VALUES (
        ${tenantId},
        ${branchId},
        ${voucherNumber},
        ${cleanDate}::date,
        ${resolvedClaimantId},
        ${resolvedClaimantName},
        ${resolvedGlId},
        ${resolvedCatName},
        ${resolvedGlCode},
        ${payeeName.trim()},
        ${description.trim()},
        ${kraEtrNumber?.trim() || null},
        ${numericSubtotal.toFixed(2)},
        ${numericVatRate.toFixed(2)},
        ${vatAmount.toFixed(2)},
        ${totalPayable.toFixed(2)},
        'PENDING_REVIEW'
      )
      RETURNING *;
    `);

    const created = (((insertRes as any).rows || insertRes || []) as any[])[0];
    return res.status(201).json({
      success: true,
      message: `Expense voucher ${voucherNumber} submitted for review.`,
      expense: created,
    });
  } catch (error: any) {
    console.error('CREATE EXPENSE VOUCHER ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to submit expense voucher.' });
  }
}

export async function reviewExpenseVoucher(req: Request, res: Response) {
  try {
    const { tenantId, userId, role, tokenName } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureExpensesTables();

    const expenseId = Number(req.params.id);
    if (isNaN(expenseId) || expenseId <= 0) {
      return res.status(400).json({ error: 'Invalid expense voucher ID.' });
    }

    const { decision, reviewNotes } = req.body;
    if (!['APPROVED', 'DECLINED'].includes(decision)) {
      return res.status(400).json({ error: 'Decision must be either APPROVED or DECLINED.' });
    }
    if (decision === 'DECLINED' && (!reviewNotes || String(reviewNotes).trim().length < 5)) {
      return res.status(400).json({
        error: 'Provide a policy verification reason (min 5 characters) when declining a claim.',
      });
    }

    const expRes = await db.execute(sql`
      SELECT * FROM pharmacy_expenses
      WHERE id = ${expenseId} AND tenant_id = ${tenantId}
      LIMIT 1;
    `);
    const voucher = (((expRes as any).rows || expRes || []) as any[])[0];
    if (!voucher) {
      return res.status(404).json({ error: 'Expense voucher not found for this pharmacy tenant.' });
    }
    if (voucher.status !== 'PENDING_REVIEW') {
      return res.status(409).json({
        error: `Voucher ${voucher.voucher_number} cannot be reviewed from status "${voucher.status}".`,
      });
    }

    const isSelfReview = userId !== null && voucher.claimant_user_id === userId;
    const isElevatedRole = [
      'admin',
      'owner',
      'pharmacy_owner',
      'super_admin',
      'manager',
      'branch_manager',
      'superintendent_pharmacist',
      'accountant',
    ].includes(role);

    if (decision === 'APPROVED' && isSelfReview && !isElevatedRole) {
      return res.status(403).json({
        error: 'Segregation of Duties Violation: You cannot approve your own expense voucher.',
      });
    }

    const reviewerName = await resolveUserDisplayName(tenantId, userId, tokenName);

    const updateRes = await db.execute(sql`
      UPDATE pharmacy_expenses
      SET
        status = ${decision},
        reviewed_by = ${userId},
        reviewer_name = ${reviewerName || null},
        reviewed_at = NOW(),
        review_notes = ${reviewNotes?.trim() || null},
        updated_at = NOW()
      WHERE id = ${expenseId} AND tenant_id = ${tenantId}
      RETURNING *;
    `);

    const updated = (((updateRes as any).rows || updateRes || []) as any[])[0];
    return res.status(200).json({
      success: true,
      message:
        decision === 'APPROVED'
          ? `Voucher ${voucher.voucher_number} approved and queued for payout.`
          : `Voucher ${voucher.voucher_number} declined.`,
      expense: updated,
    });
  } catch (error: any) {
    console.error('REVIEW EXPENSE VOUCHER ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to review expense voucher.' });
  }
}

export async function disburseExpenseVoucher(req: Request, res: Response) {
  try {
    const { tenantId, branchId, userId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise tenant context missing.' });
    }

    await ensureExpensesTables();

    const expenseId = Number(req.params.id);
    if (isNaN(expenseId) || expenseId <= 0) {
      return res.status(400).json({ error: 'Invalid expense voucher ID.' });
    }

    const { disbursementMethod, clearingChannel, paymentReference } = req.body;
    if (!disbursementMethod?.trim() || !clearingChannel?.trim()) {
      return res.status(400).json({
        error: 'Disbursement method and treasury clearing channel are required to settle this voucher.',
      });
    }

    const expRes = await db.execute(sql`
      SELECT * FROM pharmacy_expenses
      WHERE id = ${expenseId} AND tenant_id = ${tenantId}
      LIMIT 1;
    `);
    const voucher = (((expRes as any).rows || expRes || []) as any[])[0];
    if (!voucher) {
      return res.status(404).json({ error: 'Expense voucher not found for this pharmacy tenant.' });
    }
    if (voucher.status !== 'APPROVED') {
      return res.status(409).json({
        error: `Only APPROVED vouchers can be disbursed (current status: ${voucher.status}).`,
      });
    }
    if (voucher.synced_settlement_id) {
      return res.status(409).json({
        error: `Voucher ${voucher.voucher_number} has already been disbursed to Treasury Settlements.`,
      });
    }

    const totalPayable = Number(voucher.total_payable || 0);

    // BIDIRECTIONAL SYNC -> Post OUTBOUND_AP disbursement into treasury_settlements
    const settleRes = await db.execute(sql`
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
        created_by
      )
      VALUES (
        ${tenantId},
        ${branchId},
        ${voucher.voucher_number},
        'OUTBOUND_AP',
        ${disbursementMethod.trim()},
        ${clearingChannel.trim()},
        ${paymentReference?.trim() || voucher.kra_etr_number || null},
        ${totalPayable.toFixed(2)},
        ${voucher.payee_name},
        ${`GL ${voucher.gl_account_code} • ${voucher.category_name}`},
        ${`${voucher.description} (Claimant: ${voucher.claimant_name})`},
        'POSTED_UNRECONCILED',
        ${userId}
      )
      RETURNING id;
    `);

    const settlementId = (((settleRes as any).rows || settleRes || []) as any[])[0]?.id || null;

    const updateRes = await db.execute(sql`
      UPDATE pharmacy_expenses
      SET
        status = 'DISBURSED',
        disbursement_method = ${disbursementMethod.trim()},
        clearing_channel = ${clearingChannel.trim()},
        payment_reference = ${paymentReference?.trim() || null},
        disbursed_by = ${userId},
        disbursed_at = NOW(),
        synced_settlement_id = ${settlementId},
        updated_at = NOW()
      WHERE id = ${expenseId} AND tenant_id = ${tenantId}
      RETURNING *;
    `);

    const updated = (((updateRes as any).rows || updateRes || []) as any[])[0];

    return res.status(200).json({
      success: true,
      message: `Disbursed ${voucher.voucher_number} (${clearingChannel.trim()}) and synced with Treasury Settlements & Bank Reconciliation.`,
      expense: updated,
      syncedSettlementId: settlementId,
    });
  } catch (error: any) {
    console.error('DISBURSE EXPENSE VOUCHER ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to disburse expense voucher.' });
  }
}