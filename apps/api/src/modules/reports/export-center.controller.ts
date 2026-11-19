import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';

let exportTablesReady = false;

async function ensureExportTables() {
  if (exportTablesReady) return;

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
    ALTER TABLE report_executions
    ADD COLUMN IF NOT EXISTS file_size_bytes INTEGER NOT NULL DEFAULT 0;
  `);

  await db.execute(sql`
    ALTER TABLE report_executions
    ADD COLUMN IF NOT EXISTS include_audit_header BOOLEAN NOT NULL DEFAULT TRUE;
  `);

  await db.execute(sql`
    CREATE INDEX IF NOT EXISTS idx_report_executions_tenant_created
    ON report_executions (tenant_id, created_at DESC);
  `);

  exportTablesReady = true;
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
  const startDt = new Date(Date.now() + 3 * 60 * 60 * 1000 - 30 * 24 * 60 * 60 * 1000);
  const defaultStart = startDt.toISOString().slice(0, 10);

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

interface ExportDomainSpec {
  key: string;
  label: string;
  category: string;
}

const EXPORT_DOMAINS: ExportDomainSpec[] = [
  { key: 'sales-summary', label: 'Pharmacy Sales & Dispensing', category: 'Sales & Revenue' },
  { key: 'inventory-expiry', label: 'Medicine Batches & FEFO Expiry', category: 'Inventory & Expiry' },
  { key: 'financial-profit', label: 'Medicine Velocity & Gross Margin', category: 'Sales & Revenue' },
  { key: 'insurance-claims', label: 'Insurance & Third-Party Claims', category: 'Insurance & Claims' },
  { key: 'treasury-settlements', label: 'Treasury Settlements & Clearing', category: 'Finance & Audit' },
  { key: 'corporate-expenses', label: 'Corporate Expenses & GL Claims', category: 'Finance & Audit' },
  { key: 'z-report-shifts', label: 'End-of-Day Z-Report Shifts', category: 'Finance & Audit' },
  { key: 'kra-etims-vat', label: 'KRA eTIMS Fiscalized Invoices', category: 'Finance & Audit' },
];

function findExportDomain(key: string): ExportDomainSpec {
  return (
    EXPORT_DOMAINS.find((d) => d.key === key) || {
      key: 'sales-summary',
      label: 'Pharmacy Sales & Dispensing',
      category: 'Sales & Revenue',
    }
  );
}

async function queryDomainRows(
  reportKey: string,
  tenantId: number,
  branchId: number | null,
  startDate: string,
  endDate: string
): Promise<Record<string, any>[]> {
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
        LIMIT 5000;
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
        LIMIT 5000;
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
        LIMIT 5000;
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
          LIMIT 5000;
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
          ORDER BY pe.expense_date DESC
          LIMIT 5000;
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
          ORDER BY crs.operational_date DESC
          LIMIT 5000;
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
          LIMIT 5000;
        `);
        return ((res as any).rows || res || []) as any[];
      } catch {
        return [];
      }
    }

    default:
      return [];
  }
}

function serializePayload(
  rows: Record<string, any>[],
  format: 'CSV' | 'JSON',
  includeAuditHeader: boolean,
  meta: {
    executionId: string;
    reportName: string;
    tenantId: number;
    branchId: number | null;
    startDate: string;
    endDate: string;
    kraPin: string | null;
  }
): string {
  if (format === 'JSON') {
    if (!includeAuditHeader) {
      return JSON.stringify(rows, null, 2);
    }
    return JSON.stringify(
      {
        metadata: {
          platform: 'SmartCare Pharmacy POS',
          exportReference: meta.executionId,
          packageDescription: meta.reportName,
          tenantId: meta.tenantId,
          branchScope: meta.branchId ?? 'ALL',
          kraPin: meta.kraPin || null,
          dateWindow: { startDate: meta.startDate, endDate: meta.endDate },
          generatedAt: new Date().toISOString(),
          rowCount: rows.length,
        },
        records: rows,
      },
      null,
      2
    );
  }

  const lines: string[] = [];
  if (includeAuditHeader) {
    lines.push(`# SmartCare Pharmacy POS — Statutory & Audit Export`);
    lines.push(`# Export Reference: ${meta.executionId}`);
    lines.push(`# Package: ${meta.reportName}`);
    lines.push(`# Tenant ID: ${meta.tenantId} | Branch Scope: ${meta.branchId ?? 'ALL'}`);
    if (meta.kraPin) lines.push(`# KRA PIN: ${meta.kraPin}`);
    lines.push(`# Date Range: ${meta.startDate} to ${meta.endDate} | Rows: ${rows.length}`);
  }

  if (rows.length > 0) {
    const keys = Object.keys(rows[0]);
    const headers = keys.map((k) =>
      `"${k.replace(/_/g, ' ').replace(/\b\w/g, (ch) => ch.toUpperCase()).replace(/"/g, '""')}"`
    );
    lines.push(headers.join(','));

    for (const r of rows) {
      const cells = keys.map((k) => {
        const val = r[k];
        const str = val !== null && val !== undefined ? String(val) : '';
        return `"${str.replace(/"/g, '""')}"`;
      });
      lines.push(cells.join(','));
    }
  }

  return lines.join('\n');
}

async function lookupTenantKraPin(tenantId: number): Promise<string | null> {
  try {
    const dRes = await db.execute(sql`
      SELECT kra_pin AS "pin" FROM etims_device_settings
      WHERE tenant_id = ${tenantId} AND kra_pin IS NOT NULL
      LIMIT 1;
    `);
    const dRow = (((dRes as any).rows || dRes || []) as any[])[0];
    if (dRow?.pin) return String(dRow.pin);
  } catch {
    // Optional table
  }
  try {
    const tRes = await db.execute(sql`
      SELECT COALESCE(
        NULLIF(TRIM(to_jsonb(t)->>'kra_pin'), ''),
        NULLIF(TRIM(to_jsonb(t)->>'tax_pin'), '')
      ) AS "pin"
      FROM tenants t WHERE t.id = ${tenantId} LIMIT 1;
    `);
    const tRow = (((tRes as any).rows || tRes || []) as any[])[0];
    if (tRow?.pin) return String(tRow.pin);
  } catch {
    // Optional table
  }
  return null;
}

export async function getExportCenterData(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureExportTables();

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

    // Load export packages within the 7-day retention window for this tenant
    const pkgRes = await db.execute(sql`
      SELECT
        id,
        execution_id AS "exportReference",
        report_key AS "reportKey",
        report_name AS "packageDescription",
        category,
        operator_name AS "operatorName",
        branch_id AS "branchId",
        start_date AS "startDate",
        end_date AS "endDate",
        export_format AS "format",
        row_count AS "rows",
        exported_rows AS "exportedRows",
        exported_at AS "exportedAt",
        file_size_bytes AS "fileSizeBytes",
        include_audit_header AS "includeAuditHeader",
        duration_ms AS "durationMs",
        status,
        created_at AS "generatedAt"
      FROM report_executions
      WHERE tenant_id = ${tenantId}
        AND created_at >= (NOW() - INTERVAL '7 days')
      ORDER BY created_at DESC
      LIMIT 100;
    `);

    const packages = (((pkgRes as any).rows || pkgRes || []) as any[]).map((p: any) => ({
      id: Number(p.id),
      exportReference: String(p.exportReference),
      reportKey: String(p.reportKey),
      packageDescription: String(p.packageDescription),
      category: String(p.category || 'Pharmacy Operations'),
      operatorName: String(p.operatorName || 'System'),
      branchId: p.branchId ? Number(p.branchId) : null,
      startDate: p.startDate ? String(p.startDate).slice(0, 10) : null,
      endDate: p.endDate ? String(p.endDate).slice(0, 10) : null,
      format: String(p.format || 'CSV').toUpperCase(),
      rows: Number(p.rows || 0),
      exportedRows: Number(p.exportedRows || 0),
      exportedAt: p.exportedAt || null,
      fileSizeBytes: Number(p.fileSizeBytes || 0),
      includeAuditHeader: p.includeAuditHeader !== false,
      durationMs: Number(p.durationMs || 0),
      status: String(p.status || 'COMPLETED'),
      generatedAt: p.generatedAt,
    }));

    return res.status(200).json({
      retentionDays: 7,
      domains: EXPORT_DOMAINS,
      branches,
      packages,
    });
  } catch (error: any) {
    console.error('EXPORT CENTER FETCH ERROR:', error);
    return res.status(500).json({ error: 'Failed to load Enterprise Data Exports Center.' });
  }
}

export async function queueAsynchronousExport(req: Request, res: Response) {
  const startedAt = Date.now();
  try {
    const { tenantId, userId, tokenName } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureExportTables();

    const {
      targetDomain,
      format,
      branchId: rawBranchId,
      startDate,
      endDate,
      includeAuditHeader,
    } = req.body;

    const domain = findExportDomain(String(targetDomain || 'sales-summary'));
    const cleanFormat: 'CSV' | 'JSON' =
      String(format || 'CSV').toUpperCase() === 'JSON' ? 'JSON' : 'CSV';
    const validBranchId = await validateTenantBranch(tenantId, rawBranchId);
    const { start, end } = normalizeDateRange(startDate, endDate);
    const includeHeader = includeAuditHeader !== false;

    const rows = await queryDomainRows(domain.key, tenantId, validBranchId, start, end);
    const durationMs = Math.max(1, Date.now() - startedAt);
    const operatorName = await resolveOperatorName(tenantId, userId, tokenName);
    const kraPin = includeHeader ? await lookupTenantKraPin(tenantId) : null;
    const execRef = `EXP-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
    const packageDesc = `Data Export: ${domain.label.toUpperCase()}`;

    const payloadText = serializePayload(rows, cleanFormat, includeHeader, {
      executionId: execRef,
      reportName: packageDesc,
      tenantId,
      branchId: validBranchId,
      startDate: start,
      endDate: end,
      kraPin,
    });
    const fileSizeBytes = Buffer.byteLength(payloadText, 'utf8');

    const insertRes = await db.execute(sql`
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
        file_size_bytes,
        include_audit_header,
        duration_ms,
        status
      )
      VALUES (
        ${tenantId},
        ${execRef},
        ${domain.key},
        ${packageDesc.slice(0, 200)},
        ${domain.category},
        ${userId},
        ${operatorName},
        ${validBranchId},
        ${start}::date,
        ${end}::date,
        ${cleanFormat},
        ${rows.length},
        0,
        ${fileSizeBytes},
        ${includeHeader},
        ${durationMs},
        'COMPLETED'
      )
      RETURNING id, execution_id AS "exportReference", row_count AS "rows", file_size_bytes AS "fileSizeBytes";
    `);

    const created = (((insertRes as any).rows || insertRes || []) as any[])[0];

    return res.status(201).json({
      success: true,
      message: `Generated export package ${execRef} (${rows.length} rows).`,
      package: created,
    });
  } catch (error: any) {
    console.error('QUEUE ASYNC EXPORT ERROR:', error);
    const status = error.statusCode || 500;
    return res.status(status).json({ error: error.message || 'Failed to queue data export package.' });
  }
}

export async function downloadExportPackage(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureExportTables();

    const exportRef = String(req.params.exportReference || '').trim();
    if (!exportRef) {
      return res.status(400).json({ error: 'Export reference is required.' });
    }

    const pkgRes = await db.execute(sql`
      SELECT * FROM report_executions
      WHERE tenant_id = ${tenantId}
        AND execution_id = ${exportRef}
        AND created_at >= (NOW() - INTERVAL '7 days')
      LIMIT 1;
    `);
    const pkg = (((pkgRes as any).rows || pkgRes || []) as any[])[0];
    if (!pkg) {
      return res.status(404).json({
        error: 'Export package not found or outside the 7-day retention window for this pharmacy tenant.',
      });
    }

    const cleanFormat: 'CSV' | 'JSON' =
      String(pkg.export_format || 'CSV').toUpperCase() === 'JSON' ? 'JSON' : 'CSV';
    const branchId = pkg.branch_id ? Number(pkg.branch_id) : null;
    const { start, end } = normalizeDateRange(
      pkg.start_date ? String(pkg.start_date).slice(0, 10) : undefined,
      pkg.end_date ? String(pkg.end_date).slice(0, 10) : undefined
    );
    const includeHeader = pkg.include_audit_header !== false;
    const kraPin = includeHeader ? await lookupTenantKraPin(tenantId) : null;

    const rows = await queryDomainRows(
      String(pkg.report_key),
      tenantId,
      branchId,
      start,
      end
    );

    const content = serializePayload(rows, cleanFormat, includeHeader, {
      executionId: String(pkg.execution_id),
      reportName: String(pkg.report_name),
      tenantId,
      branchId,
      startDate: start,
      endDate: end,
      kraPin,
    });

    const sizeBytes = Buffer.byteLength(content, 'utf8');

    // Update exported_rows, exported_at, and verified byte size in PostgreSQL
    await db.execute(sql`
      UPDATE report_executions
      SET
        row_count = ${rows.length},
        exported_rows = ${rows.length},
        file_size_bytes = ${sizeBytes},
        exported_at = NOW()
      WHERE id = ${pkg.id} AND tenant_id = ${tenantId};
    `);

    const ext = cleanFormat === 'JSON' ? 'json' : 'csv';
    return res.status(200).json({
      filename: `SmartCare_${pkg.execution_id}_${start}_to_${end}.${ext}`,
      mimeType: cleanFormat === 'JSON' ? 'application/json' : 'text/csv',
      rowCount: rows.length,
      fileSizeBytes: sizeBytes,
      content,
    });
  } catch (error: any) {
    console.error('DOWNLOAD EXPORT PACKAGE ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to stream export file.' });
  }
}