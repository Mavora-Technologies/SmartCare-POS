import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';

let builderTablesReady = false;

async function ensureBuilderTables() {
  if (builderTablesReady) return;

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
      builder_config JSONB,
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      created_by INTEGER,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);

  await db.execute(sql`
    ALTER TABLE report_templates
    ADD COLUMN IF NOT EXISTS builder_config JSONB;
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

  builderTablesReady = true;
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
    throw Object.assign(new Error('Unauthorized branch scope for this pharmacy tenant.'), {
      statusCode: 403,
    });
  }
  return Number(row.id);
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

interface BuilderFieldDef {
  key: string;
  label: string;
  dataType: 'STRING' | 'CURRENCY' | 'NUMBER' | 'DATE';
  defaultSelected?: boolean;
}

interface BuilderDomainDef {
  key: string;
  engineKey: string;
  category: string;
  title: string;
  subtitle: string;
  fields: BuilderFieldDef[];
}

const BUILDER_DOMAINS: BuilderDomainDef[] = [
  {
    key: 'sales_revenue',
    engineKey: 'sales-summary',
    category: 'Sales & Revenue',
    title: 'Pharmacy Sales & Dispensing',
    subtitle: 'Checkout receipts, patient/customer billing, discounts, VAT, tender status, and branch sales.',
    fields: [
      { key: 'receiptNumber', label: 'Receipt / Invoice #', dataType: 'STRING', defaultSelected: true },
      { key: 'dispensingMode', label: 'Dispensing / Order Type', dataType: 'STRING', defaultSelected: true },
      { key: 'saleStatus', label: 'Sale Status', dataType: 'STRING', defaultSelected: true },
      { key: 'paymentStatus', label: 'Payment Status', dataType: 'STRING', defaultSelected: true },
      { key: 'branchName', label: 'Pharmacy Branch', dataType: 'STRING', defaultSelected: true },
      { key: 'customerName', label: 'Patient / Customer Name', dataType: 'STRING' },
      { key: 'customerPhone', label: 'Patient / Customer Phone', dataType: 'STRING' },
      { key: 'subtotal', label: 'Subtotal (KES)', dataType: 'CURRENCY' },
      { key: 'discountTotal', label: 'Discount (KES)', dataType: 'CURRENCY' },
      { key: 'vatTax', label: 'VAT Tax (KES)', dataType: 'CURRENCY' },
      { key: 'grandTotal', label: 'Grand Total (KES)', dataType: 'CURRENCY' },
      { key: 'amountPaid', label: 'Amount Paid (KES)', dataType: 'CURRENCY' },
      { key: 'createdAt', label: 'Sale Timestamp', dataType: 'DATE' },
    ],
  },
  {
    key: 'inventory_batches',
    engineKey: 'inventory-expiry',
    category: 'Inventory & Expiry',
    title: 'Medicine Batches & Stock Valuation',
    subtitle: 'Lot numbers, FEFO expiry dates, batch status, unit purchase cost, reorder levels, and book value.',
    fields: [
      { key: 'medicineName', label: 'Medicine Name', dataType: 'STRING', defaultSelected: true },
      { key: 'sku', label: 'SKU Code', dataType: 'STRING', defaultSelected: true },
      { key: 'categoryName', label: 'Medicine Category', dataType: 'STRING', defaultSelected: true },
      { key: 'batchNumber', label: 'Batch / Lot #', dataType: 'STRING', defaultSelected: true },
      { key: 'expiryDate', label: 'Expiry Date', dataType: 'DATE', defaultSelected: true },
      { key: 'batchStatus', label: 'Batch Status', dataType: 'STRING' },
      { key: 'storageCondition', label: 'Storage Condition', dataType: 'STRING' },
      { key: 'physicalStock', label: 'Physical Stock', dataType: 'NUMBER' },
      { key: 'unitCost', label: 'Unit Cost (KES)', dataType: 'CURRENCY' },
      { key: 'bookValue', label: 'Book Value (KES)', dataType: 'CURRENCY' },
      { key: 'reorderLevel', label: 'Reorder Level', dataType: 'NUMBER' },
    ],
  },
  {
    key: 'payments_treasury',
    engineKey: 'treasury-settlements',
    category: 'Finance & Audit',
    title: 'Payments, Tender & Treasury',
    subtitle: 'Inbound AR collections, outbound AP supplier payouts, clearing channels, and reconciliation state.',
    fields: [
      { key: 'documentNumber', label: 'Document #', dataType: 'STRING', defaultSelected: true },
      { key: 'flowDirection', label: 'Flow Direction', dataType: 'STRING', defaultSelected: true },
      { key: 'paymentMethod', label: 'Payment Method', dataType: 'STRING', defaultSelected: true },
      { key: 'clearingChannel', label: 'Clearing Channel', dataType: 'STRING', defaultSelected: true },
      { key: 'clearingStatus', label: 'Clearing Status', dataType: 'STRING', defaultSelected: true },
      { key: 'referenceCode', label: 'Transaction Ref #', dataType: 'STRING' },
      { key: 'counterpartyName', label: 'Counterparty', dataType: 'STRING' },
      { key: 'counterpartyRef', label: 'Linked Reference', dataType: 'STRING' },
      { key: 'amount', label: 'Amount (KES)', dataType: 'CURRENCY' },
      { key: 'createdAt', label: 'Posted Timestamp', dataType: 'DATE' },
    ],
  },
  {
    key: 'shifts_labor',
    engineKey: 'z-report-shifts',
    category: 'Finance & Audit',
    title: 'Dispensary Shifts & Cash Registers',
    subtitle: 'Shift sessions, dispenser/cashier custodians, opening floats, physical counts, and cash variances.',
    fields: [
      { key: 'shiftNumber', label: 'Shift #', dataType: 'STRING', defaultSelected: true },
      { key: 'registerName', label: 'Register / Till', dataType: 'STRING', defaultSelected: true },
      { key: 'cashierName', label: 'Custodian Staff', dataType: 'STRING', defaultSelected: true },
      { key: 'shiftStatus', label: 'Shift Status', dataType: 'STRING', defaultSelected: true },
      { key: 'operationalDate', label: 'Operational Date', dataType: 'DATE', defaultSelected: true },
      { key: 'openingFloat', label: 'Opening Float (KES)', dataType: 'CURRENCY' },
      { key: 'cashSalesTotal', label: 'Cash Sales (KES)', dataType: 'CURRENCY' },
      { key: 'expectedCash', label: 'Expected Cash (KES)', dataType: 'CURRENCY' },
      { key: 'physicalCount', label: 'Physical Count (KES)', dataType: 'CURRENCY' },
      { key: 'cashVariance', label: 'Cash Variance (KES)', dataType: 'CURRENCY' },
      { key: 'supervisorName', label: 'Supervisor Sign-Off', dataType: 'STRING' },
    ],
  },
  {
    key: 'medicine_velocity',
    engineKey: 'financial-profit',
    category: 'Sales & Revenue',
    title: 'Medicine Velocity & Gross Margin',
    subtitle: 'Dispensed medicine volumes, average selling prices, purchase COGS, and gross profit contribution.',
    fields: [
      { key: 'itemName', label: 'Medicine Name', dataType: 'STRING', defaultSelected: true },
      { key: 'sku', label: 'SKU Code', dataType: 'STRING', defaultSelected: true },
      { key: 'categoryName', label: 'Category', dataType: 'STRING', defaultSelected: true },
      { key: 'dispensingClass', label: 'Dispensing Class', dataType: 'STRING', defaultSelected: true },
      { key: 'unitsSold', label: 'Units Sold', dataType: 'NUMBER', defaultSelected: true },
      { key: 'avgPrice', label: 'Avg Price (KES)', dataType: 'CURRENCY' },
      { key: 'revenue', label: 'Gross Revenue (KES)', dataType: 'CURRENCY' },
      { key: 'cogsCost', label: 'COGS Cost (KES)', dataType: 'CURRENCY' },
      { key: 'grossProfit', label: 'Gross Profit (KES)', dataType: 'CURRENCY' },
    ],
  },
];

const ALLOWED_AGGREGATIONS = ['NONE', 'SUM', 'AVG', 'COUNT', 'MIN', 'MAX'];
const ALLOWED_OPERATORS = ['EQUALS', 'CONTAINS', 'GREATER_THAN', 'LESS_THAN'];

function getDomainDef(domainKey: string): BuilderDomainDef | null {
  return BUILDER_DOMAINS.find((d) => d.key === domainKey) || null;
}

async function fetchDomainSourceRows(
  domainKey: string,
  tenantId: number,
  branchId: number | null,
  startDate: string,
  endDate: string
): Promise<Record<string, any>[]> {
  switch (domainKey) {
    case 'sales_revenue': {
      const res = await db.execute(sql`
        SELECT
          COALESCE(
            NULLIF(TRIM(to_jsonb(s)->>'receipt_number'), ''),
            'SALE-' || s.id::text
          ) AS "receiptNumber",
          COALESCE(
            NULLIF(TRIM(to_jsonb(s)->>'order_type'), ''),
            NULLIF(TRIM(to_jsonb(s)->>'dispensing_type'), ''),
            NULLIF(TRIM(to_jsonb(s)->>'sale_type'), ''),
            'COUNTER_DISPENSE'
          ) AS "dispensingMode",
          COALESCE(NULLIF(TRIM(to_jsonb(s)->>'status'), ''), 'COMPLETED') AS "saleStatus",
          COALESCE(
            NULLIF(TRIM(to_jsonb(s)->>'payment_status'), ''),
            COALESCE((
              SELECT MAX(p.status) FROM payments p WHERE p.sale_id = s.id
            ), 'PAID')
          ) AS "paymentStatus",
          COALESCE(
            NULLIF(TRIM(to_jsonb(b)->>'branch_name'), ''),
            NULLIF(TRIM(to_jsonb(b)->>'name'), ''),
            CASE WHEN s.branch_id IS NOT NULL THEN 'Branch #' || s.branch_id::text ELSE 'Main Dispensary' END
          ) AS "branchName",
          COALESCE(
            NULLIF(TRIM(to_jsonb(s)->>'customer_name'), ''),
            NULLIF(TRIM(to_jsonb(s)->>'patient_name'), ''),
            '—'
          ) AS "customerName",
          COALESCE(
            NULLIF(TRIM(to_jsonb(s)->>'customer_phone'), ''),
            NULLIF(TRIM(to_jsonb(s)->>'patient_phone'), ''),
            '—'
          ) AS "customerPhone",
          COALESCE(
            (to_jsonb(s)->>'subtotal')::numeric,
            (to_jsonb(s)->>'sub_total')::numeric,
            0
          ) AS "subtotal",
          COALESCE(
            (to_jsonb(s)->>'discount')::numeric,
            (to_jsonb(s)->>'discount_amount')::numeric,
            0
          ) AS "discountTotal",
          COALESCE(
            (to_jsonb(s)->>'tax')::numeric,
            (to_jsonb(s)->>'tax_amount')::numeric,
            (to_jsonb(s)->>'vat_amount')::numeric,
            0
          ) AS "vatTax",
          COALESCE(
            (to_jsonb(s)->>'total')::numeric,
            (to_jsonb(s)->>'total_amount')::numeric,
            (to_jsonb(s)->>'grand_total')::numeric,
            0
          ) AS "grandTotal",
          COALESCE(
            (to_jsonb(s)->>'amount_paid')::numeric,
            (to_jsonb(s)->>'total')::numeric,
            (to_jsonb(s)->>'total_amount')::numeric,
            0
          ) AS "amountPaid",
          s.created_at AS "createdAt"
        FROM sales s
        LEFT JOIN branches b ON s.branch_id = b.id AND b.tenant_id = ${tenantId}
        WHERE s.tenant_id = ${tenantId}
          AND s.created_at >= ${startDate}::date
          AND s.created_at < (${endDate}::date + INTERVAL '1 day')
          AND (${branchId}::int IS NULL OR s.branch_id = ${branchId}::int)
        ORDER BY s.created_at DESC
        LIMIT 2000;
      `);
      return (((res as any).rows || res || []) as any[]).map((r: any) => ({
        ...r,
        subtotal: Number(r.subtotal || 0),
        discountTotal: Number(r.discountTotal || 0),
        vatTax: Number(r.vatTax || 0),
        grandTotal: Number(r.grandTotal || 0),
        amountPaid: Number(r.amountPaid || 0),
      }));
    }

    case 'inventory_batches': {
      const res = await db.execute(sql`
        SELECT
          COALESCE(
            NULLIF(TRIM(to_jsonb(m)->>'medicine_name'), ''),
            NULLIF(TRIM(to_jsonb(m)->>'name'), ''),
            'Medicine #' || m.id::text
          ) AS "medicineName",
          COALESCE(NULLIF(TRIM(to_jsonb(m)->>'sku'), ''), '—') AS "sku",
          COALESCE(
            NULLIF(TRIM(to_jsonb(mc)->>'category_name'), ''),
            NULLIF(TRIM(to_jsonb(mc)->>'name'), ''),
            NULLIF(TRIM(to_jsonb(m)->>'category'), ''),
            NULLIF(TRIM(to_jsonb(m)->>'therapeutic_class'), ''),
            'Uncategorized'
          ) AS "categoryName",
          COALESCE(NULLIF(TRIM(mb.batch_number), ''), 'BATCH-' || mb.id::text) AS "batchNumber",
          mb.expiry_date AS "expiryDate",
          COALESCE(NULLIF(TRIM(to_jsonb(mb)->>'status'), ''), 'AVAILABLE') AS "batchStatus",
          COALESCE(
            NULLIF(TRIM(to_jsonb(m)->>'storage_requirements'), ''),
            NULLIF(TRIM(to_jsonb(m)->>'storage_condition'), ''),
            'AMBIENT'
          ) AS "storageCondition",
          COALESCE(mb.current_quantity, 0) AS "physicalStock",
          COALESCE(
            NULLIF((to_jsonb(mb)->>'purchase_cost')::numeric, 0),
            NULLIF((to_jsonb(mb)->>'unit_purchase_cost')::numeric, 0),
            NULLIF((to_jsonb(m)->>'unit_purchase_cost')::numeric, 0),
            NULLIF((to_jsonb(m)->>'cost_price')::numeric, 0),
            0
          ) AS "unitCost",
          COALESCE(
            (to_jsonb(m)->>'reorder_level')::numeric,
            (to_jsonb(m)->>'min_stock_level')::numeric,
            0
          ) AS "reorderLevel"
        FROM medicine_batches mb
        INNER JOIN medicines m ON mb.medicine_id = m.id AND m.tenant_id = ${tenantId}
        LEFT JOIN medicine_categories mc
          ON NULLIF(to_jsonb(m)->>'category_id', '')::int = mc.id
        WHERE mb.tenant_id = ${tenantId}
          AND (${branchId}::int IS NULL OR NULLIF(to_jsonb(mb)->>'branch_id', '')::int = ${branchId}::int)
        ORDER BY mb.expiry_date ASC NULLS LAST
        LIMIT 2000;
      `);
      return (((res as any).rows || res || []) as any[]).map((r: any) => {
        const stock = Number(r.physicalStock || 0);
        const cost = Number(r.unitCost || 0);
        return {
          ...r,
          physicalStock: stock,
          unitCost: cost,
          bookValue: Number((stock * cost).toFixed(2)),
          reorderLevel: Number(r.reorderLevel || 0),
        };
      });
    }

    case 'payments_treasury': {
      try {
        const res = await db.execute(sql`
          SELECT
            ts.document_number AS "documentNumber",
            ts.flow_direction AS "flowDirection",
            ts.payment_method AS "paymentMethod",
            ts.clearing_channel AS "clearingChannel",
            ts.clearing_status AS "clearingStatus",
            COALESCE(ts.reference_code, '—') AS "referenceCode",
            COALESCE(ts.counterparty_name, '—') AS "counterpartyName",
            COALESCE(ts.counterparty_ref, '—') AS "counterpartyRef",
            ts.amount,
            ts.created_at AS "createdAt"
          FROM treasury_settlements ts
          WHERE ts.tenant_id = ${tenantId}
            AND ts.created_at >= ${startDate}::date
            AND ts.created_at < (${endDate}::date + INTERVAL '1 day')
            AND (${branchId}::int IS NULL OR ts.branch_id = ${branchId}::int)
          ORDER BY ts.created_at DESC
          LIMIT 2000;
        `);
        return (((res as any).rows || res || []) as any[]).map((r: any) => ({
          ...r,
          amount: Number(r.amount || 0),
        }));
      } catch {
        return [];
      }
    }

    case 'shifts_labor': {
      try {
        const res = await db.execute(sql`
          SELECT
            crs.shift_number AS "shiftNumber",
            crs.register_name AS "registerName",
            COALESCE(crs.cashier_name, '—') AS "cashierName",
            crs.status AS "shiftStatus",
            crs.operational_date AS "operationalDate",
            crs.opening_float AS "openingFloat",
            crs.cash_sales_total AS "cashSalesTotal",
            crs.expected_cash AS "expectedCash",
            COALESCE(crs.physical_count, 0) AS "physicalCount",
            COALESCE(crs.cash_variance, 0) AS "cashVariance",
            COALESCE(crs.supervisor_name, '—') AS "supervisorName"
          FROM cash_register_shifts crs
          WHERE crs.tenant_id = ${tenantId}
            AND crs.operational_date >= ${startDate}::date
            AND crs.operational_date <= ${endDate}::date
            AND (${branchId}::int IS NULL OR crs.branch_id = ${branchId}::int)
          ORDER BY crs.operational_date DESC, crs.opened_at DESC
          LIMIT 2000;
        `);
        return (((res as any).rows || res || []) as any[]).map((r: any) => ({
          ...r,
          openingFloat: Number(r.openingFloat || 0),
          cashSalesTotal: Number(r.cashSalesTotal || 0),
          expectedCash: Number(r.expectedCash || 0),
          physicalCount: Number(r.physicalCount || 0),
          cashVariance: Number(r.cashVariance || 0),
        }));
      } catch {
        return [];
      }
    }

    case 'medicine_velocity': {
      const res = await db.execute(sql`
        SELECT
          COALESCE(
            NULLIF(TRIM(to_jsonb(m)->>'medicine_name'), ''),
            NULLIF(TRIM(to_jsonb(m)->>'name'), ''),
            'Medicine #' || si.medicine_id::text
          ) AS "itemName",
          COALESCE(NULLIF(TRIM(to_jsonb(m)->>'sku'), ''), '—') AS "sku",
          COALESCE(
            NULLIF(TRIM(to_jsonb(m)->>'category'), ''),
            NULLIF(TRIM(to_jsonb(m)->>'therapeutic_class'), ''),
            'Uncategorized'
          ) AS "categoryName",
          CASE
            WHEN LOWER(COALESCE(to_jsonb(m)->>'is_controlled', 'false')) IN ('true', '1', 't', 'yes') THEN 'CONTROLLED'
            WHEN LOWER(COALESCE(to_jsonb(m)->>'requires_prescription', to_jsonb(m)->>'prescription_required', 'false')) IN ('true', '1', 't', 'yes') THEN 'RX'
            ELSE 'OTC'
          END AS "dispensingClass",
          COALESCE(SUM(si.quantity), 0) AS "unitsSold",
          COALESCE(SUM(si.subtotal), 0) AS "revenue",
          COALESCE(SUM(
            si.quantity * COALESCE(
              NULLIF(mp.unit_purchase_cost, 0),
              NULLIF((to_jsonb(m)->>'unit_purchase_cost')::numeric, 0),
              NULLIF((to_jsonb(m)->>'cost_price')::numeric, 0),
              0
            )
          ), 0) AS "cogsCost"
        FROM sale_items si
        INNER JOIN sales s ON si.sale_id = s.id
        LEFT JOIN medicines m ON si.medicine_id = m.id AND m.tenant_id = ${tenantId}
        LEFT JOIN medicine_prices mp ON mp.medicine_id = si.medicine_id AND mp.branch_id = s.branch_id
        WHERE s.tenant_id = ${tenantId}
          AND s.created_at >= ${startDate}::date
          AND s.created_at < (${endDate}::date + INTERVAL '1 day')
          AND LOWER(COALESCE(to_jsonb(s)->>'status', 'completed')) NOT IN ('void', 'voided', 'cancelled', 'draft')
          AND (${branchId}::int IS NULL OR s.branch_id = ${branchId}::int)
        GROUP BY
          si.medicine_id,
          to_jsonb(m)->>'medicine_name',
          to_jsonb(m)->>'name',
          to_jsonb(m)->>'sku',
          to_jsonb(m)->>'category',
          to_jsonb(m)->>'therapeutic_class',
          to_jsonb(m)->>'is_controlled',
          to_jsonb(m)->>'requires_prescription',
          to_jsonb(m)->>'prescription_required'
        ORDER BY "revenue" DESC
        LIMIT 2000;
      `);
      return (((res as any).rows || res || []) as any[]).map((r: any) => {
        const units = Number(r.unitsSold || 0);
        const rev = Number(r.revenue || 0);
        const cogs = Number(r.cogsCost || 0);
        return {
          ...r,
          unitsSold: units,
          avgPrice: units > 0 ? Number((rev / units).toFixed(2)) : 0,
          unitCost: units > 0 ? Number((cogs / units).toFixed(2)) : 0,
          revenue: rev,
          cogsCost: cogs,
          grossProfit: cogs > 0 ? Number((rev - cogs).toFixed(2)) : 0,
        };
      });
    }

    default:
      return [];
  }
}

function applyPredicates(
  rows: Record<string, any>[],
  predicates: { fieldKey: string; operator: string; value: string }[],
  allowedKeys: Set<string>
) {
  if (!Array.isArray(predicates) || predicates.length === 0) return rows;

  return rows.filter((row) => {
    for (const cond of predicates) {
      if (!cond.fieldKey || !allowedKeys.has(cond.fieldKey)) continue;
      const op = ALLOWED_OPERATORS.includes(String(cond.operator || '').toUpperCase())
        ? String(cond.operator).toUpperCase()
        : 'CONTAINS';
      const targetVal = String(cond.value ?? '').trim();
      if (!targetVal) continue;

      const cellVal = row[cond.fieldKey];
      const cellStr = cellVal !== null && cellVal !== undefined ? String(cellVal) : '';

      if (op === 'EQUALS') {
        if (cellStr.toLowerCase() !== targetVal.toLowerCase()) return false;
      } else if (op === 'CONTAINS') {
        if (!cellStr.toLowerCase().includes(targetVal.toLowerCase())) return false;
      } else if (op === 'GREATER_THAN') {
        const a = Number(cellVal);
        const b = Number(targetVal);
        if (!isNaN(a) && !isNaN(b)) {
          if (!(a > b)) return false;
        } else if (!(cellStr.localeCompare(targetVal) > 0)) {
          return false;
        }
      } else if (op === 'LESS_THAN') {
        const a = Number(cellVal);
        const b = Number(targetVal);
        if (!isNaN(a) && !isNaN(b)) {
          if (!(a < b)) return false;
        } else if (!(cellStr.localeCompare(targetVal) < 0)) {
          return false;
        }
      }
    }
    return true;
  });
}

function projectAndAggregate(
  rows: Record<string, any>[],
  domain: BuilderDomainDef,
  projections: { fieldKey: string; alias?: string; aggregation?: string }[],
  maxRows: number
) {
  const fieldLookup: { [k: string]: BuilderFieldDef } = {};
  for (const f of domain.fields) fieldLookup[f.key] = f;

  const validProjs = projections
    .filter((p) => p.fieldKey && fieldLookup[p.fieldKey])
    .map((p) => {
      const f = fieldLookup[p.fieldKey];
      const agg = ALLOWED_AGGREGATIONS.includes(String(p.aggregation || 'NONE').toUpperCase())
        ? String(p.aggregation || 'NONE').toUpperCase()
        : 'NONE';
      const alias = String(p.alias || '').trim() || f.label;
      return {
        fieldKey: f.key,
        alias,
        aggregation: agg,
        dataType: f.dataType,
      };
    });

  const activeProjs =
    validProjs.length > 0
      ? validProjs
      : domain.fields.filter((f) => f.defaultSelected).map((f) => ({
          fieldKey: f.key,
          alias: f.label,
          aggregation: 'NONE',
          dataType: f.dataType,
        }));

  const hasAnyAggregation = activeProjs.some((p) => p.aggregation !== 'NONE');

  if (!hasAnyAggregation) {
    const sliced = rows.slice(0, maxRows);
    const outRows = sliced.map((r) => {
      const obj: Record<string, any> = {};
      for (const p of activeProjs) {
        obj[p.alias] = r[p.fieldKey] ?? null;
      }
      return obj;
    });
    return {
      columns: activeProjs.map((p) => ({ key: p.alias, label: p.alias })),
      rows: outRows,
    };
  }

  // Group by NONE columns when at least one aggregation function is selected
  const groupCols = activeProjs.filter((p) => p.aggregation === 'NONE');
  const aggCols = activeProjs.filter((p) => p.aggregation !== 'NONE');

  if (groupCols.length === 0) {
    const summaryRow: Record<string, any> = {};
    for (const ac of aggCols) {
      const nums = rows
        .map((r) => Number(r[ac.fieldKey]))
        .filter((n) => !isNaN(n));
      if (ac.aggregation === 'COUNT') summaryRow[ac.alias] = rows.length;
      else if (ac.aggregation === 'SUM')
        summaryRow[ac.alias] = Number(nums.reduce((a, b) => a + b, 0).toFixed(2));
      else if (ac.aggregation === 'AVG')
        summaryRow[ac.alias] =
          nums.length > 0
            ? Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2))
            : 0;
      else if (ac.aggregation === 'MIN')
        summaryRow[ac.alias] = nums.length > 0 ? Math.min(...nums) : 0;
      else if (ac.aggregation === 'MAX')
        summaryRow[ac.alias] = nums.length > 0 ? Math.max(...nums) : 0;
    }
    return {
      columns: aggCols.map((ac) => ({ key: ac.alias, label: ac.alias })),
      rows: [summaryRow],
    };
  }

  const buckets: { key: string; groupVals: Record<string, any>; rows: Record<string, any>[] }[] = [];
  const bucketIndex: { [k: string]: number } = {};

  for (const r of rows) {
    const gk = groupCols.map((gc) => String(r[gc.fieldKey] ?? '')).join('||');
    if (bucketIndex[gk] === undefined) {
      bucketIndex[gk] = buckets.length;
      const gv: Record<string, any> = {};
      for (const gc of groupCols) gv[gc.alias] = r[gc.fieldKey] ?? null;
      buckets.push({ key: gk, groupVals: gv, rows: [r] });
    } else {
      buckets[bucketIndex[gk]].rows.push(r);
    }
  }

  const aggregatedRows = buckets.slice(0, maxRows).map((b) => {
    const out: Record<string, any> = { ...b.groupVals };
    for (const ac of aggCols) {
      const nums = b.rows
        .map((r) => Number(r[ac.fieldKey]))
        .filter((n) => !isNaN(n));
      if (ac.aggregation === 'COUNT') out[ac.alias] = b.rows.length;
      else if (ac.aggregation === 'SUM')
        out[ac.alias] = Number(nums.reduce((a, v) => a + v, 0).toFixed(2));
      else if (ac.aggregation === 'AVG')
        out[ac.alias] =
          nums.length > 0
            ? Number((nums.reduce((a, v) => a + v, 0) / nums.length).toFixed(2))
            : 0;
      else if (ac.aggregation === 'MIN') out[ac.alias] = nums.length > 0 ? Math.min(...nums) : 0;
      else if (ac.aggregation === 'MAX') out[ac.alias] = nums.length > 0 ? Math.max(...nums) : 0;
    }
    return out;
  });

  return {
    columns: activeProjs.map((p) => ({ key: p.alias, label: p.alias })),
    rows: aggregatedRows,
  };
}

export async function getCustomBuilderMetadata(req: Request, res: Response) {
  try {
    const { tenantId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureBuilderTables();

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
        builder_config AS "builderConfig",
        created_at AS "createdAt"
      FROM report_templates
      WHERE tenant_id = ${tenantId} AND is_active = TRUE
      ORDER BY created_at DESC;
    `);
    const savedTemplates = (((tplRes as any).rows || tplRes || []) as any[]).map((t: any) => ({
      id: Number(t.id),
      identifier: String(t.identifier),
      name: String(t.name),
      description: t.description || null,
      baseReportKey: String(t.baseReportKey),
      category: String(t.category),
      defaultBranchId: t.defaultBranchId ? Number(t.defaultBranchId) : null,
      defaultFormat: String(t.defaultFormat || 'CSV'),
      builderConfig: t.builderConfig || null,
      createdAt: t.createdAt,
    }));

    return res.status(200).json({
      domains: BUILDER_DOMAINS,
      aggregations: ALLOWED_AGGREGATIONS,
      operators: ALLOWED_OPERATORS,
      branches,
      savedTemplates,
    });
  } catch (error: any) {
    console.error('CUSTOM BUILDER METADATA ERROR:', error);
    return res.status(500).json({ error: 'Failed to load custom report builder metadata.' });
  }
}

export async function executeCustomBuilderQuery(req: Request, res: Response) {
  const startedAt = Date.now();
  try {
    const { tenantId, userId, tokenName } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureBuilderTables();

    const {
      domainKey,
      templateName,
      branchId: rawBranchId,
      startDate,
      endDate,
      maxRows,
      projections,
      predicates,
    } = req.body;

    const domain = getDomainDef(String(domainKey || ''));
    if (!domain) {
      return res.status(400).json({ error: 'Select a valid primary pharmacy dataset domain.' });
    }

    const validBranchId = await validateTenantBranch(tenantId, rawBranchId);
    const { start, end } = normalizeDateRange(startDate, endDate);
    const allowedRowCeilings = [25, 100, 250, 500, 1000];
    const parsedMax = Number(maxRows);
    const ceiling = allowedRowCeilings.includes(parsedMax) ? parsedMax : 100;

    const rawSourceRows = await fetchDomainSourceRows(
      domain.key,
      tenantId,
      validBranchId,
      start,
      end
    );

    const allowedKeys = new Set(domain.fields.map((f) => f.key));
    const filteredRows = applyPredicates(
      rawSourceRows,
      Array.isArray(predicates) ? predicates : [],
      allowedKeys
    );

    const projected = projectAndAggregate(
      filteredRows,
      domain,
      Array.isArray(projections) ? projections : [],
      ceiling
    );

    const durationMs = Math.max(1, Date.now() - startedAt);
    const operatorName = await resolveOperatorName(tenantId, userId, tokenName);
    const execId = `REP-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
    const reportTitle = String(templateName || '').trim() || `Custom: ${domain.title}`;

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
        ${domain.engineKey},
        ${reportTitle.slice(0, 200)},
        ${domain.category},
        ${userId},
        ${operatorName},
        ${validBranchId},
        ${start}::date,
        ${end}::date,
        'CSV',
        ${projected.rows.length},
        0,
        ${durationMs},
        'COMPLETED'
      );
    `);

    return res.status(200).json({
      executionId: execId,
      durationMs,
      totalScanned: rawSourceRows.length,
      matchedCount: filteredRows.length,
      columns: projected.columns,
      rows: projected.rows,
    });
  } catch (error: any) {
    console.error('CUSTOM BUILDER RUN ERROR:', error);
    const status = error.statusCode || 500;
    return res.status(status).json({ error: error.message || 'Failed to execute custom query.' });
  }
}

export async function saveCustomBuilderTemplate(req: Request, res: Response) {
  try {
    const { tenantId, userId } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureBuilderTables();

    const {
      name,
      description,
      domainKey,
      branchId: rawBranchId,
      startDate,
      endDate,
      maxRows,
      projections,
      predicates,
    } = req.body;

    const cleanName = String(name || '').trim();
    if (cleanName.length < 3) {
      return res.status(400).json({ error: 'Template name must be at least 3 characters.' });
    }

    const domain = getDomainDef(String(domainKey || ''));
    if (!domain) {
      return res.status(400).json({ error: 'Select a valid dataset domain before saving template.' });
    }

    const validBranchId = await validateTenantBranch(tenantId, rawBranchId);
    const identifier = `CUSTOM_${domain.key.toUpperCase()}_${Math.floor(100000 + Math.random() * 900000)}`;

    const configPayload = {
      domainKey: domain.key,
      startDate: startDate || null,
      endDate: endDate || null,
      maxRows: Number(maxRows) || 100,
      projections: Array.isArray(projections) ? projections : [],
      predicates: Array.isArray(predicates) ? predicates : [],
    };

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
        builder_config,
        created_by
      )
      VALUES (
        ${tenantId},
        ${identifier},
        ${cleanName.slice(0, 160)},
        ${description ? String(description).trim().slice(0, 300) : domain.subtitle},
        ${domain.engineKey},
        ${domain.category},
        ${validBranchId},
        'CSV',
        ${JSON.stringify(configPayload)}::jsonb,
        ${userId}
      )
      RETURNING id, identifier, name, category, created_at AS "createdAt";
    `);

    const saved = (((insertRes as any).rows || insertRes || []) as any[])[0];
    return res.status(201).json({
      success: true,
      message: `Saved template "${cleanName}" and synced to Enterprise Reports Catalog.`,
      template: saved,
    });
  } catch (error: any) {
    console.error('SAVE CUSTOM BUILDER TEMPLATE ERROR:', error);
    const status = error.statusCode || 500;
    return res.status(status).json({ error: error.message || 'Failed to save report template.' });
  }
}

export async function logCustomBuilderExport(req: Request, res: Response) {
  try {
    const { tenantId, userId, tokenName } = resolveAuthContext(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token.' });
    }

    await ensureBuilderTables();

    const { executionId, reportName, rowCount, branchId: rawBranchId, startDate, endDate } = req.body;
    const validBranchId = await validateTenantBranch(tenantId, rawBranchId);
    const { start, end } = normalizeDateRange(startDate, endDate);
    const rowsNum = Math.max(0, Number(rowCount || 0));

    if (executionId) {
      await db.execute(sql`
        UPDATE report_executions
        SET exported_rows = ${rowsNum}, exported_at = NOW()
        WHERE execution_id = ${String(executionId)} AND tenant_id = ${tenantId};
      `);
    } else {
      const operatorName = await resolveOperatorName(tenantId, userId, tokenName);
      const expId = `EXP-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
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
          ${expId},
          'custom-builder',
          ${String(reportName || 'Custom Builder Export').slice(0, 200)},
          'Sales & Revenue',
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
    }

    return res.status(200).json({ success: true });
  } catch (error: any) {
    console.error('CUSTOM BUILDER EXPORT AUDIT ERROR:', error);
    return res.status(500).json({ error: 'Failed to log custom report export.' });
  }
}