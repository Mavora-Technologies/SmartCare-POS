import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';
import {
  runReportSchema,
  createTemplateSchema,
  createScheduleSchema,
} from './reports.validation';

let reportsTablesInitialized = false;

async function ensureReportsTables() {
  if (reportsTablesInitialized) return;

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS report_templates (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      identifier VARCHAR(120) NOT NULL,
      name VARCHAR(160) NOT NULL,
      description TEXT,
      base_report_key VARCHAR(100) NOT NULL,
      category VARCHAR(80) NOT NULL,
      default_branch_id INTEGER,
      default_format VARCHAR(16) NOT NULL DEFAULT 'CSV',
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_by INTEGER,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_report_templates_tenant
    ON report_templates (tenant_id, created_at DESC);
  `);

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
    CREATE INDEX IF NOT EXISTS idx_report_executions_tenant
    ON report_executions (tenant_id, created_at DESC);
  `);

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS report_schedules (
      id SERIAL PRIMARY KEY,
      tenant_id INTEGER NOT NULL,
      label VARCHAR(160) NOT NULL,
      report_key VARCHAR(100) NOT NULL,
      template_id INTEGER,
      report_name VARCHAR(200) NOT NULL,
      category VARCHAR(80) NOT NULL,
      branch_id INTEGER,
      frequency VARCHAR(24) NOT NULL,
      export_format VARCHAR(16) NOT NULL DEFAULT 'CSV',
      recipient_emails TEXT NOT NULL,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      last_run_at TIMESTAMP,
      last_execution_id VARCHAR(64),
      next_run_at TIMESTAMP,
      created_by INTEGER,
      created_at TIMESTAMP DEFAULT NOW(),
      updated_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_report_schedules_tenant
    ON report_schedules (tenant_id, created_at DESC);
  `);

  reportsTablesInitialized = true;
}

function resolveAuthContext(req: Request) {
  const user = (req as any).user || {};
  // Strict server-side session tenant extraction (never trust x-tenant-id or user.id fallback)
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

async function validateTenantBranch(
  tenantId: number,
  rawBranchId: any
): Promise<number | null> {
  if (rawBranchId === undefined || rawBranchId === null || rawBranchId === '' || rawBranchId === 'ALL') {
    return null;
  }
  const parsed = Number(rawBranchId);
  if (isNaN(parsed) || parsed <= 0) return null;

  try {
    const bRes = await db.execute(sql`
      SELECT id FROM branches
      WHERE id = ${parsed} AND tenant_id = ${tenantId}
      LIMIT 1;
    `);
    const row = (((bRes as any).rows || bRes || []) as any[])[0];
    if (!row) {
      throw Object.assign(new Error('Unauthorized branch scope for this pharmacy tenant.'), {
        statusCode: 403,
      });
    }
    return Number(row.id);
  } catch (err: any) {
    if (err.statusCode === 403) throw err;
    return null;
  }
}

function normalizeDateRange(startDate?: any, endDate?: any) {
  const now = new Date();
  const defaultEnd = now.toISOString().slice(0, 10);
  const defaultStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10);

  const start =
    startDate && /^\d{4}-\d{2}-\d{2}$/.test(String(startDate))
      ? String(startDate)
      : defaultStart;
  const end =
    endDate && /^\d{4}-\d{2}-\d{2}$/.test(String(endDate))
      ? String(endDate)
      : defaultEnd;

  return { start, end };
}

function computeNextRunAt(frequency: string): Date {
  const next = new Date();
  if (frequency === 'DAILY') {
    next.setDate(next.getDate() + 1);
  } else if (frequency === 'WEEKLY') {
    next.setDate(next.getDate() + 7);
  } else {
    next.setMonth(next.getMonth() + 1);
  }
  return next;
}

interface ReportEngineDescriptor {
  key: string;
  identifier: string;
  name: string;
  description: string;
  category: string;
  supportsDateRange: boolean;
}

// Executable PostgreSQL query engines registered in this backend
const REPORT_ENGINES: ReportEngineDescriptor[] = [
  {
    key: 'sales-summary',
    identifier: 'PHARM_SALES_SUMMARY',
    name: 'Detailed Sales Summary',
    description: 'Itemized pharmacy checkout receipts, discounts, VAT, cashier attribution, and tender methods.',
    category: 'Sales & Revenue',
    supportsDateRange: true,
  },
  {
    key: 'financial-profit',
    identifier: 'PHARM_GROSS_PROFIT_COGS',
    name: 'Financial & Gross Profit',
    description: 'Daily medicine revenue vs. purchase cost (COGS) and realized gross margin.',
    category: 'Sales & Revenue',
    supportsDateRange: true,
  },
  {
    key: 'inventory-expiry',
    identifier: 'PHARM_BATCH_EXPIRY_FEFO',
    name: 'Inventory & Batch Expiry (FEFO)',
    description: 'Active medicine batch stock balances, expiry dates, and expired/90-day risk status.',
    category: 'Inventory & Expiry',
    supportsDateRange: false,
  },
  {
    key: 'insurance-claims',
    identifier: 'PHARM_INSURANCE_CLAIMS',
    name: 'Insurance & Third-Party Claims',
    description: 'Payer claim submissions, policy numbers, billed amounts, and adjudication statuses.',
    category: 'Insurance & Claims',
    supportsDateRange: true,
  },
  {
    key: 'treasury-settlements',
    identifier: 'PHARM_TREASURY_SETTLEMENTS',
    name: 'Treasury Settlements & Clearing',
    description: 'Inbound AR collections, outbound AP supplier disbursements, and bank reconciliation status.',
    category: 'Finance & Audit',
    supportsDateRange: true,
  },
  {
    key: 'corporate-expenses',
    identifier: 'PHARM_EXPENSE_GL_LEDGER',
    name: 'Corporate Expenses & GL Claims',
    description: 'Staff and operational expense vouchers, GL codes, KRA ETR numbers, VAT, and approval lifecycle.',
    category: 'Finance & Audit',
    supportsDateRange: true,
  },
  {
    key: 'z-report-shifts',
    identifier: 'PHARM_ZREPORT_SHIFTS',
    name: 'End-of-Day Z-Report Shifts',
    description: 'Dispensary till floats, cash sales, physical counts, cash variances, and supervisor sign-offs.',
    category: 'Finance & Audit',
    supportsDateRange: true,
  },
  {
    key: 'kra-etims-vat',
    identifier: 'PHARM_KRA_ETIMS_LEDGER',
    name: 'KRA eTIMS Fiscalized Invoices',
    description: 'Transmitted OSCU/VSCU receipts, credit notes, taxable vs. exempt medicine bases, and VAT totals.',
    category: 'Finance & Audit',
    supportsDateRange: true,
  },
];

function findEngine(reportKey: string): ReportEngineDescriptor | null {
  return REPORT_ENGINES.find((e) => e.key === reportKey) || null;
}

async function executeReportQuery(
  reportKey: string,
  tenantId: number,
  branchId: number | null,
  startDate: string,
  endDate: string
): Promise<any[]> {
  switch (reportKey) {
    case 'sales-summary': {
      const res = await db.execute(sql`
        SELECT
          s.receipt_number,
          s.created_at AS sale_date,
          COALESCE(
            NULLIF(TRIM(CONCAT(COALESCE(to_jsonb(u)->>'first_name', ''), ' ', COALESCE(to_jsonb(u)->>'last_name', ''))), ''),
            NULLIF(TRIM(to_jsonb(u)->>'full_name'), ''),
            NULLIF(TRIM(to_jsonb(u)->>'email'), ''),
            '—'
          ) AS cashier_name,
          s.subtotal,
          s.discount,
          s.tax,
          s.total AS final_total,
          p.payment_method,
          p.status AS payment_status
        FROM sales s
        LEFT JOIN users u ON s.cashier_id = u.id AND u.tenant_id = ${tenantId}
        LEFT JOIN payments p ON p.sale_id = s.id
        WHERE s.tenant_id = ${tenantId}
          AND s.created_at >= ${startDate}::date
          AND s.created_at < (${endDate}::date + INTERVAL '1 day')
          AND (${branchId}::int IS NULL OR s.branch_id = ${branchId}::int)
        ORDER BY s.created_at DESC
        LIMIT 1000;
      `);
      return ((res as any).rows || res || []) as any[];
    }

    case 'financial-profit': {
      const res = await db.execute(sql`
        SELECT
          DATE(s.created_at) AS report_date,
          SUM(si.quantity) AS total_items_sold,
          SUM(si.subtotal) AS total_revenue,
          SUM(si.quantity * COALESCE(mp.unit_purchase_cost, 0)) AS total_cogs,
          SUM(si.subtotal - (si.quantity * COALESCE(mp.unit_purchase_cost, 0))) AS gross_profit
        FROM sale_items si
        INNER JOIN sales s ON si.sale_id = s.id
        LEFT JOIN medicine_prices mp ON mp.medicine_id = si.medicine_id AND mp.branch_id = s.branch_id
        WHERE s.tenant_id = ${tenantId}
          AND s.created_at >= ${startDate}::date
          AND s.created_at < (${endDate}::date + INTERVAL '1 day')
          AND (${branchId}::int IS NULL OR s.branch_id = ${branchId}::int)
        GROUP BY DATE(s.created_at)
        ORDER BY report_date DESC;
      `);
      return ((res as any).rows || res || []) as any[];
    }

    case 'insurance-claims': {
      const res = await db.execute(sql`
        SELECT
          ic.id AS claim_id,
          ic.policy_number,
          ip.provider_name,
          p.name AS patient_name,
          ic.claim_amount,
          ic.status AS claim_status,
          ic.submitted_at
        FROM insurance_claims ic
        INNER JOIN insurance_providers ip ON ic.provider_id = ip.id
        INNER JOIN patients p ON ic.patient_id = p.id
        WHERE ic.tenant_id = ${tenantId}
          AND ic.created_at >= ${startDate}::date
          AND ic.created_at < (${endDate}::date + INTERVAL '1 day')
        ORDER BY ic.created_at DESC
        LIMIT 1000;
      `);
      return ((res as any).rows || res || []) as any[];
    }

    case 'inventory-expiry': {
      const res = await db.execute(sql`
        SELECT
          m.medicine_name,
          m.sku,
          mb.batch_number,
          mb.current_quantity AS batch_stock,
          mb.expiry_date,
          CASE
            WHEN mb.expiry_date < CURRENT_DATE THEN 'EXPIRED'
            WHEN mb.expiry_date <= CURRENT_DATE + INTERVAL '90 days' THEN 'EXPIRING_SOON'
            ELSE 'HEALTHY'
          END AS expiry_status
        FROM medicine_batches mb
        INNER JOIN medicines m ON mb.medicine_id = m.id
        WHERE mb.tenant_id = ${tenantId}
          AND mb.current_quantity > 0
          AND (${branchId}::int IS NULL OR NULLIF(to_jsonb(mb)->>'branch_id', '')::int = ${branchId}::int)
        ORDER BY mb.expiry_date ASC
        LIMIT 1000;
      `);
      return ((res as any).rows || res || []) as any[];
    }

    case 'treasury-settlements': {
      try {
        const res = await db.execute(sql`
          SELECT
            ts.document_number,
            ts.created_at AS posted_at,
            ts.flow_direction,
            ts.payment_method,
            ts.clearing_channel,
            ts.reference_code,
            ts.counterparty_name,
            ts.counterparty_ref,
            ts.amount,
            ts.clearing_status
          FROM treasury_settlements ts
          WHERE ts.tenant_id = ${tenantId}
            AND ts.created_at >= ${startDate}::date
            AND ts.created_at < (${endDate}::date + INTERVAL '1 day')
            AND (${branchId}::int IS NULL OR ts.branch_id = ${branchId}::int)
          ORDER BY ts.created_at DESC
          LIMIT 1000;
        `);
        return ((res as any).rows || res || []) as any[];
      } catch {
        return [];
      }
    }

    case 'corporate-expenses': {
      try {
        const res = await db.execute(sql`
          SELECT
            pe.voucher_number,
            pe.expense_date,
            pe.claimant_name,
            pe.gl_account_code,
            pe.category_name,
            pe.payee_name,
            pe.kra_etr_number,
            pe.subtotal,
            pe.vat_amount,
            pe.total_payable,
            pe.status
          FROM pharmacy_expenses pe
          WHERE pe.tenant_id = ${tenantId}
            AND pe.expense_date >= ${startDate}::date
            AND pe.expense_date <= ${endDate}::date
            AND (${branchId}::int IS NULL OR pe.branch_id = ${branchId}::int)
          ORDER BY pe.expense_date DESC, pe.created_at DESC
          LIMIT 1000;
        `);
        return ((res as any).rows || res || []) as any[];
      } catch {
        return [];
      }
    }

    case 'z-report-shifts': {
      try {
        const res = await db.execute(sql`
          SELECT
            crs.shift_number,
            crs.operational_date,
            crs.register_name,
            crs.cashier_name,
            crs.opening_float,
            crs.cash_sales_total,
            crs.cash_refunds_total,
            crs.expected_cash,
            crs.physical_count,
            crs.cash_variance,
            crs.status,
            crs.supervisor_name
          FROM cash_register_shifts crs
          WHERE crs.tenant_id = ${tenantId}
            AND crs.operational_date >= ${startDate}::date
            AND crs.operational_date <= ${endDate}::date
            AND (${branchId}::int IS NULL OR crs.branch_id = ${branchId}::int)
          ORDER BY crs.operational_date DESC, crs.opened_at DESC
          LIMIT 1000;
        `);
        return ((res as any).rows || res || []) as any[];
      } catch {
        return [];
      }
    }

    case 'kra-etims-vat': {
      try {
        const res = await db.execute(sql`
          SELECT
            e.internal_invoice_number,
            e.document_type,
            e.etims_cu_invoice_number,
            e.customer_name,
            e.customer_pin,
            e.taxable_amount,
            e.exempt_amount,
            e.vat_amount,
            e.total_amount,
            e.transmission_status,
            e.fiscalized_at
          FROM etims_invoices e
          WHERE e.tenant_id = ${tenantId}
            AND e.created_at >= ${startDate}::date
            AND e.created_at < (${endDate}::date + INTERVAL '1 day')
            AND (${branchId}::int IS NULL OR e.branch_id = ${branchId}::int)
          ORDER BY e.created_at DESC
          LIMIT 1000;
        `);
        return ((res as any).rows || res || []) as any[];
      } catch {
        return [];
      }
    }

    default:
      throw Object.assign(new Error(`Unsupported report engine key: ${reportKey}`), {
        statusCode: 400,
      });
  }
}

async function logReportExecution(params: {
  tenantId: number;
  reportKey: string;
  templateId: number | null;
  reportName: string;
  category: string;
  operatorUserId: number | null;
  operatorName: string;
  branchId: number | null;
  startDate: string;
  endDate: string;
  exportFormat: string;
  rowCount: number;
  durationMs: number;
  status: 'COMPLETED' | 'FAILED';
  errorMessage?: string | null;
}) {
  const execId = `REP-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
  const res = await db.execute(sql`
    INSERT INTO report_executions (
      tenant_id,
      execution_id,
      report_key,
      template_id,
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
      status,
      error_message
    )
    VALUES (
      ${params.tenantId},
      ${execId},
      ${params.reportKey},
      ${params.templateId},
      ${params.reportName},
      ${params.category},
      ${params.operatorUserId},
      ${params.operatorName},
      ${params.branchId},
      ${params.startDate}::date,
      ${params.endDate}::date,
      ${params.exportFormat},
      ${params.rowCount},
      0,
      ${params.durationMs},
      ${params.status},
      ${params.errorMessage || null}
    )
    RETURNING
      id,
      execution_id AS "executionId",
      report_key AS "reportKey",
      report_name AS "reportName",
      category,
      operator_name AS "operatorName",
      row_count AS "rows",
      exported_rows AS "exportedRows",
      duration_ms AS "durationMs",
      export_format AS "exportFormat",
      status,
      created_at AS "timestamp";
  `);
  return (((res as any).rows || res || []) as any[])[0];
}

// =========================================================================
// SUITEANALYTICS HUB ENDPOINTS (NEW REVAMPED ENGINE)
// =========================================================================

export async function getReportsHub(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureReportsTables();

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
      branches = (((bRes as any).rows || bRes || []) as any[]).map((b) => ({
        id: Number(b.id),
        name: String(b.name),
      }));
    } catch {
      // Optional if branches table has no entries yet
    }

    // 2. Tenant saved custom templates
    const tplRes = await db.execute(sql`
      SELECT
        id,
        identifier,
        name,
        description,
        base_report_key AS "baseReportKey",
        category,
        default_branch_id AS "defaultBranchId",
        default_format AS "defaultFormat",
        created_at AS "createdAt"
      FROM report_templates
      WHERE tenant_id = ${tenantId} AND is_active = TRUE
      ORDER BY created_at DESC;
    `);
    const customTemplates = (((tplRes as any).rows || tplRes || []) as any[]).map((t) => ({
      id: `tpl-${t.id}`,
      templateId: Number(t.id),
      reportKey: String(t.baseReportKey),
      identifier: String(t.identifier),
      name: String(t.name),
      description: t.description || null,
      category: String(t.category),
      defaultBranchId: t.defaultBranchId ? Number(t.defaultBranchId) : null,
      defaultFormat: String(t.defaultFormat || 'CSV'),
      isCustom: true,
      supportsDateRange: findEngine(String(t.baseReportKey))?.supportsDateRange ?? true,
      createdAt: t.createdAt,
    }));

    const coreCatalog = REPORT_ENGINES.map((engine) => ({
      id: `core-${engine.key}`,
      templateId: null,
      reportKey: engine.key,
      identifier: engine.identifier,
      name: engine.name,
      description: engine.description,
      category: engine.category,
      defaultBranchId: null,
      defaultFormat: 'CSV',
      isCustom: false,
      supportsDateRange: engine.supportsDateRange,
      createdAt: null,
    }));

    const catalog = [...customTemplates, ...coreCatalog];

    // 3. Tenant Execution Audit Ledger
    const execRes = await db.execute(sql`
      SELECT
        id,
        execution_id AS "executionId",
        report_key AS "reportKey",
        template_id AS "templateId",
        report_name AS "reportName",
        category,
        operator_name AS "operatorName",
        branch_id AS "branchId",
        start_date AS "startDate",
        end_date AS "endDate",
        export_format AS "exportFormat",
        row_count AS "rows",
        exported_rows AS "exportedRows",
        duration_ms AS "durationMs",
        status,
        error_message AS "errorMessage",
        created_at AS "timestamp"
      FROM report_executions
      WHERE tenant_id = ${tenantId}
      ORDER BY created_at DESC
      LIMIT 200;
    `);
    const executions = (((execRes as any).rows || execRes || []) as any[]).map((e) => ({
      ...e,
      id: Number(e.id),
      rows: Number(e.rows || 0),
      exportedRows: Number(e.exportedRows || 0),
      durationMs: Number(e.durationMs || 0),
    }));

    // 4. Tenant Automated Schedules
    const schedRes = await db.execute(sql`
      SELECT
        id,
        label,
        report_key AS "reportKey",
        template_id AS "templateId",
        report_name AS "reportName",
        category,
        branch_id AS "branchId",
        frequency,
        export_format AS "exportFormat",
        recipient_emails AS "recipientEmails",
        is_active AS "isActive",
        last_run_at AS "lastRunAt",
        last_execution_id AS "lastExecutionId",
        next_run_at AS "nextRunAt",
        created_at AS "createdAt"
      FROM report_schedules
      WHERE tenant_id = ${tenantId}
      ORDER BY created_at DESC;
    `);
    const schedules = (((schedRes as any).rows || schedRes || []) as any[]).map((s) => ({
      ...s,
      id: Number(s.id),
      branchId: s.branchId ? Number(s.branchId) : null,
      isActive: Boolean(s.isActive),
    }));

    // 5. Real KPI Aggregates from PostgreSQL
    const kpiRes = await db.execute(sql`
      SELECT
        COUNT(*)::int AS "totalExecutions",
        COUNT(*) FILTER (WHERE status = 'COMPLETED')::int AS "completedExecutions",
        COALESCE(ROUND(AVG(duration_ms)), 0)::int AS "avgLatencyMs",
        COALESCE(SUM(CASE WHEN exported_rows > 0 THEN exported_rows ELSE row_count END), 0)::int AS "totalRecordsExported"
      FROM report_executions
      WHERE tenant_id = ${tenantId};
    `);
    const kpiRow = (((kpiRes as any).rows || kpiRes || []) as any[])[0] || {};
    const activeSchedulesCount = schedules.filter((s) => s.isActive).length;

    return res.status(200).json({
      summary: {
        totalExecutions: Number(kpiRow.totalExecutions || 0),
        completedExecutions: Number(kpiRow.completedExecutions || 0),
        activeSchedules: activeSchedulesCount,
        totalSchedules: schedules.length,
        avgComputeLatencyMs: Number(kpiRow.avgLatencyMs || 0),
        totalRecordsExported: Number(kpiRow.totalRecordsExported || 0),
      },
      branches,
      catalog,
      executions,
      schedules,
    });
  } catch (error: any) {
    console.error('REPORTS HUB FETCH ERROR:', error);
    return res.status(500).json({ error: 'Failed to load Enterprise Reports Hub.' });
  }
}

export async function runReportEngine(req: Request, res: Response) {
  const startedAt = Date.now();
  try {
    const { tenantId, userId, tokenName } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureReportsTables();

    const parsed = runReportSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid report execution parameters.' });
    }

    const { reportKey, templateId, branchId: rawBranchId, startDate, endDate, exportFormat } = parsed.data;
    const engine = findEngine(reportKey);
    if (!engine) {
      return res.status(400).json({ error: `Unknown report module: ${reportKey}` });
    }

    let reportName = engine.name;
    let category = engine.category;
    let resolvedTemplateId: number | null = null;

    if (templateId) {
      const tplRes = await db.execute(sql`
        SELECT id, name, category FROM report_templates
        WHERE id = ${templateId} AND tenant_id = ${tenantId} AND is_active = TRUE
        LIMIT 1;
      `);
      const tpl = (((tplRes as any).rows || tplRes || []) as any[])[0];
      if (tpl) {
        resolvedTemplateId = Number(tpl.id);
        reportName = String(tpl.name);
        category = String(tpl.category);
      }
    }

    const validBranchId = await validateTenantBranch(tenantId, rawBranchId);
    const { start, end } = normalizeDateRange(startDate, endDate);
    const operatorName = await resolveOperatorName(tenantId, userId, tokenName);

    const rows = await executeReportQuery(reportKey, tenantId, validBranchId, start, end);
    const durationMs = Math.max(1, Date.now() - startedAt);

    const execution = await logReportExecution({
      tenantId,
      reportKey,
      templateId: resolvedTemplateId,
      reportName,
      category,
      operatorUserId: userId,
      operatorName,
      branchId: validBranchId,
      startDate: start,
      endDate: end,
      exportFormat,
      rowCount: rows.length,
      durationMs,
      status: 'COMPLETED',
    });

    const columns =
      rows.length > 0
        ? Object.keys(rows[0]).map((key) => ({
            key,
            label: key.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase()),
          }))
        : [];

    return res.status(200).json({
      execution,
      columns,
      rows,
    });
  } catch (error: any) {
    console.error('REPORT RUN ERROR:', error);
    const status = error.statusCode || 500;
    return res.status(status).json({ error: error.message || 'Failed to execute report query.' });
  }
}

export async function recordReportExport(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureReportsTables();

    const executionId = String(req.params.executionId || '').trim();
    if (!executionId) {
      return res.status(400).json({ error: 'Execution ID is required.' });
    }

    const updateRes = await db.execute(sql`
      UPDATE report_executions
      SET
        exported_rows = row_count,
        exported_at = NOW()
      WHERE execution_id = ${executionId} AND tenant_id = ${tenantId}
      RETURNING execution_id AS "executionId", exported_rows AS "exportedRows";
    `);

    const updated = (((updateRes as any).rows || updateRes || []) as any[])[0];
    if (!updated) {
      return res.status(404).json({ error: 'Report execution record not found for this tenant.' });
    }

    return res.status(200).json({ success: true, ...updated });
  } catch (error: any) {
    console.error('RECORD EXPORT ERROR:', error);
    return res.status(500).json({ error: 'Failed to log report export.' });
  }
}

export async function createReportTemplate(req: Request, res: Response) {
  try {
    const { tenantId, userId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureReportsTables();

    const parsed = createTemplateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Template name and valid base report engine are required.' });
    }

    const { name, description, baseReportKey, defaultBranchId, defaultFormat } = parsed.data;
    const engine = findEngine(baseReportKey);
    if (!engine) {
      return res.status(400).json({ error: 'Invalid base report dataset selected.' });
    }

    const validBranchId = await validateTenantBranch(tenantId, defaultBranchId);
    const identifier = `CUSTOM_${baseReportKey.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}_${Math.floor(100000 + Math.random() * 900000)}`;

    const insertRes = await db.execute(sql`
      INSERT INTO report_templates (
        tenant_id,
        identifier,
        name,
        description,
        base_report_key,
        category,
        default_branch_id,
        default_format,
        created_by
      )
      VALUES (
        ${tenantId},
        ${identifier},
        ${name},
        ${description || null},
        ${engine.key},
        ${engine.category},
        ${validBranchId},
        ${defaultFormat},
        ${userId}
      )
      RETURNING *;
    `);

    const template = (((insertRes as any).rows || insertRes || []) as any[])[0];
    return res.status(201).json({
      success: true,
      message: `Saved custom report template "${name}".`,
      template,
    });
  } catch (error: any) {
    console.error('CREATE REPORT TEMPLATE ERROR:', error);
    const status = error.statusCode || 500;
    return res.status(status).json({ error: error.message || 'Failed to save custom report template.' });
  }
}

export async function archiveReportTemplate(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureReportsTables();

    const id = Number(req.params.id);
    if (isNaN(id) || id <= 0) return res.status(400).json({ error: 'Invalid template ID.' });

    const delRes = await db.execute(sql`
      UPDATE report_templates
      SET is_active = FALSE
      WHERE id = ${id} AND tenant_id = ${tenantId}
      RETURNING id;
    `);
    if ((((delRes as any).rows || delRes || []) as any[]).length === 0) {
      return res.status(404).json({ error: 'Report template not found for this tenant.' });
    }

    return res.status(200).json({ success: true });
  } catch (error: any) {
    console.error('ARCHIVE TEMPLATE ERROR:', error);
    return res.status(500).json({ error: 'Failed to archive report template.' });
  }
}

export async function createReportSchedule(req: Request, res: Response) {
  try {
    const { tenantId, userId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureReportsTables();

    const parsed = createScheduleSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Schedule label, target report, frequency, and recipient emails are required.' });
    }

    const { label, reportKey, templateId, branchId: rawBranchId, frequency, exportFormat, recipientEmails } = parsed.data;
    const engine = findEngine(reportKey);
    if (!engine) {
      return res.status(400).json({ error: 'Invalid target report selected.' });
    }

    // Validate comma-separated emails
    const emailList = recipientEmails
      .split(',')
      .map((e) => e.trim())
      .filter(Boolean);
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (emailList.length === 0 || emailList.some((e) => !emailRegex.test(e))) {
      return res.status(400).json({ error: 'Provide one or more valid comma-separated recipient email addresses.' });
    }

    let reportName = engine.name;
    let category = engine.category;
    let resolvedTemplateId: number | null = null;

    if (templateId) {
      const tplRes = await db.execute(sql`
        SELECT id, name, category FROM report_templates
        WHERE id = ${templateId} AND tenant_id = ${tenantId} AND is_active = TRUE
        LIMIT 1;
      `);
      const tpl = (((tplRes as any).rows || tplRes || []) as any[])[0];
      if (tpl) {
        resolvedTemplateId = Number(tpl.id);
        reportName = String(tpl.name);
        category = String(tpl.category);
      }
    }

    const validBranchId = await validateTenantBranch(tenantId, rawBranchId);
    const nextRun = computeNextRunAt(frequency);

    const insertRes = await db.execute(sql`
      INSERT INTO report_schedules (
        tenant_id,
        label,
        report_key,
        template_id,
        report_name,
        category,
        branch_id,
        frequency,
        export_format,
        recipient_emails,
        is_active,
        next_run_at,
        created_by
      )
      VALUES (
        ${tenantId},
        ${label},
        ${engine.key},
        ${resolvedTemplateId},
        ${reportName},
        ${category},
        ${validBranchId},
        ${frequency},
        ${exportFormat},
        ${emailList.join(', ')},
        TRUE,
        ${nextRun.toISOString()}::timestamp,
        ${userId}
      )
      RETURNING *;
    `);

    const schedule = (((insertRes as any).rows || insertRes || []) as any[])[0];
    return res.status(201).json({
      success: true,
      message: `Activated ${frequency.toLowerCase()} schedule "${label}".`,
      schedule,
    });
  } catch (error: any) {
    console.error('CREATE REPORT SCHEDULE ERROR:', error);
    const status = error.statusCode || 500;
    return res.status(status).json({ error: error.message || 'Failed to activate report schedule.' });
  }
}

export async function toggleReportSchedule(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureReportsTables();
    const id = Number(req.params.id);
    if (isNaN(id) || id <= 0) return res.status(400).json({ error: 'Invalid schedule ID.' });

    const updateRes = await db.execute(sql`
      UPDATE report_schedules
      SET is_active = NOT is_active, updated_at = NOW()
      WHERE id = ${id} AND tenant_id = ${tenantId}
      RETURNING id, is_active AS "isActive";
    `);
    const updated = (((updateRes as any).rows || updateRes || []) as any[])[0];
    if (!updated) {
      return res.status(404).json({ error: 'Schedule not found for this tenant.' });
    }

    return res.status(200).json({ success: true, schedule: updated });
  } catch (error: any) {
    console.error('TOGGLE SCHEDULE ERROR:', error);
    return res.status(500).json({ error: 'Failed to update schedule status.' });
  }
}

export async function triggerScheduleNow(req: Request, res: Response) {
  const startedAt = Date.now();
  try {
    const { tenantId, userId, tokenName } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureReportsTables();
    const id = Number(req.params.id);
    if (isNaN(id) || id <= 0) return res.status(400).json({ error: 'Invalid schedule ID.' });

    const schedRes = await db.execute(sql`
      SELECT * FROM report_schedules
      WHERE id = ${id} AND tenant_id = ${tenantId}
      LIMIT 1;
    `);
    const schedule = (((schedRes as any).rows || schedRes || []) as any[])[0];
    if (!schedule) {
      return res.status(404).json({ error: 'Schedule not found for this pharmacy tenant.' });
    }

    // Derive rolling period matching schedule frequency
    const endDt = new Date();
    const startDt = new Date();
    if (schedule.frequency === 'DAILY') {
      startDt.setDate(startDt.getDate() - 1);
    } else if (schedule.frequency === 'WEEKLY') {
      startDt.setDate(startDt.getDate() - 7);
    } else {
      startDt.setMonth(startDt.getMonth() - 1);
    }

    const startStr = startDt.toISOString().slice(0, 10);
    const endStr = endDt.toISOString().slice(0, 10);
    const operatorName = await resolveOperatorName(tenantId, userId, tokenName);
    const branchId = schedule.branch_id ? Number(schedule.branch_id) : null;

    const rows = await executeReportQuery(schedule.report_key, tenantId, branchId, startStr, endStr);
    const durationMs = Math.max(1, Date.now() - startedAt);

    const execution = await logReportExecution({
      tenantId,
      reportKey: schedule.report_key,
      templateId: schedule.template_id ? Number(schedule.template_id) : null,
      reportName: `${schedule.report_name} (${schedule.label})`,
      category: schedule.category,
      operatorUserId: userId,
      operatorName,
      branchId,
      startDate: startStr,
      endDate: endStr,
      exportFormat: schedule.export_format,
      rowCount: rows.length,
      durationMs,
      status: 'COMPLETED',
    });

    const nextRun = computeNextRunAt(schedule.frequency);
    await db.execute(sql`
      UPDATE report_schedules
      SET
        last_run_at = NOW(),
        last_execution_id = ${execution.executionId},
        next_run_at = ${nextRun.toISOString()}::timestamp,
        updated_at = NOW()
      WHERE id = ${schedule.id} AND tenant_id = ${tenantId};
    `);

    return res.status(200).json({
      success: true,
      message: `Executed scheduled report "${schedule.label}" (${rows.length} rows in ${durationMs} ms).`,
      execution,
    });
  } catch (error: any) {
    console.error('TRIGGER SCHEDULE ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to execute scheduled report.' });
  }
}

export async function deleteReportSchedule(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureReportsTables();
    const id = Number(req.params.id);
    if (isNaN(id) || id <= 0) return res.status(400).json({ error: 'Invalid schedule ID.' });

    const delRes = await db.execute(sql`
      DELETE FROM report_schedules
      WHERE id = ${id} AND tenant_id = ${tenantId}
      RETURNING id;
    `);
    if ((((delRes as any).rows || delRes || []) as any[]).length === 0) {
      return res.status(404).json({ error: 'Schedule not found for this tenant.' });
    }

    return res.status(200).json({ success: true });
  } catch (error: any) {
    console.error('DELETE SCHEDULE ERROR:', error);
    return res.status(500).json({ error: 'Failed to delete schedule.' });
  }
}

// =========================================================================
// PRESERVED DIRECT REPORT ENDPOINTS (NOW AUDITED & TENANT-HARDENED)
// =========================================================================

async function handleDirectReport(reportKey: string, req: Request, res: Response) {
  const startedAt = Date.now();
  try {
    const { tenantId, userId, tokenName } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureReportsTables();
    const engine = findEngine(reportKey);
    if (!engine) return res.status(400).json({ error: 'Unknown report type.' });

    const validBranchId = await validateTenantBranch(tenantId, req.query.branchId);
    const { start, end } = normalizeDateRange(req.query.startDate, req.query.endDate);
    const rows = await executeReportQuery(reportKey, tenantId, validBranchId, start, end);
    const durationMs = Math.max(1, Date.now() - startedAt);

    const operatorName = await resolveOperatorName(tenantId, userId, tokenName);
    await logReportExecution({
      tenantId,
      reportKey,
      templateId: null,
      reportName: engine.name,
      category: engine.category,
      operatorUserId: userId,
      operatorName,
      branchId: validBranchId,
      startDate: start,
      endDate: end,
      exportFormat: 'CSV',
      rowCount: rows.length,
      durationMs,
      status: 'COMPLETED',
    });

    return res.status(200).json(rows);
  } catch (error: any) {
    console.error(`${reportKey.toUpperCase()} REPORT ERROR:`, error);
    const status = error.statusCode || 500;
    return res.status(status).json({ error: error.message || 'Failed to generate report.' });
  }
}

export async function getSalesSummary(req: Request, res: Response) {
  return handleDirectReport('sales-summary', req, res);
}

export async function getFinancialProfit(req: Request, res: Response) {
  return handleDirectReport('financial-profit', req, res);
}

export async function getInsuranceClaims(req: Request, res: Response) {
  return handleDirectReport('insurance-claims', req, res);
}

export async function getInventoryExpiry(req: Request, res: Response) {
  return handleDirectReport('inventory-expiry', req, res);
}