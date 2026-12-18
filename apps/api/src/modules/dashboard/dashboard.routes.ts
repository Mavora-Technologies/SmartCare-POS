import { Router, Request, Response } from 'express';
import { db } from '../../config/db';
import { sql, SQL } from 'drizzle-orm';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

type QueryRow = Record<string, any>;
type DashboardRange = '1D' | '1D_PREV' | '7D' | '30D' | 'CUSTOM';

interface DashboardFilters {
  range: DashboardRange;
  branch: string;
  channel: string;
  startDate?: string;
  endDate?: string;
}

const VALID_RANGES: DashboardRange[] = ['1D', '1D_PREV', '7D', '30D', 'CUSTOM'];

function getRows(result: any): QueryRow[] {
  if (Array.isArray(result?.rows)) return result.rows;
  if (Array.isArray(result)) return result;
  return [];
}

function numeric(value: any): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function isValidISODate(value?: string): boolean {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function hasSelectedFilter(value: string): boolean {
  return value.length > 0 && !value.toLowerCase().includes('all');
}

function buildDateFilter(
  range: DashboardRange,
  alias: 'sales' | 's' | 'audit_logs',
  startDate?: string,
  endDate?: string
): SQL {
  const column = sql.raw(`${alias}.created_at`);

  switch (range) {
    case '1D':
      return sql`${column} >= CURRENT_DATE AND ${column} < CURRENT_DATE + INTERVAL '1 day'`;
    case '1D_PREV':
      return sql`${column} >= CURRENT_DATE - INTERVAL '1 day' AND ${column} < CURRENT_DATE`;
    case '7D':
      return sql`${column} >= CURRENT_DATE - INTERVAL '6 days' AND ${column} < CURRENT_DATE + INTERVAL '1 day'`;
    case '30D':
      return sql`${column} >= CURRENT_DATE - INTERVAL '29 days' AND ${column} < CURRENT_DATE + INTERVAL '1 day'`;
    case 'CUSTOM':
      if (!isValidISODate(startDate) || !isValidISODate(endDate)) {
        throw new Error('Custom date range requires valid dates in YYYY-MM-DD format.');
      }
      if (startDate! > endDate!) {
        throw new Error('Start date cannot be after end date.');
      }
      return sql`${column} >= ${startDate}::date AND ${column} < (${endDate}::date + INTERVAL '1 day')`;
    default:
      throw new Error('Unsupported dashboard date range.');
  }
}

function getDashboardFilters(req: Request): DashboardFilters {
  const rangeValue = String(req.query.range ?? '1D').toUpperCase();
  if (!VALID_RANGES.includes(rangeValue as DashboardRange)) {
    throw new Error(`Unsupported date range: ${rangeValue}`);
  }

  return {
    range: rangeValue as DashboardRange,
    branch: String(req.query.branch ?? 'All Branch Locations').trim(),
    channel: String(req.query.channel ?? 'All Service Channels').trim(),
    startDate: typeof req.query.startDate === 'string' ? req.query.startDate : undefined,
    endDate: typeof req.query.endDate === 'string' ? req.query.endDate : undefined,
  };
}

/**
 * Resolves branch filtering against either `branch_name` (if present)
 * or numeric `branch_id` mapped via `branches.name`.
 */
function getSalesBranchFilter(branch: string, alias: 'sales' | 's'): SQL {
  if (!hasSelectedFilter(branch)) return sql``;
  const branchCol = sql.raw(`${alias}.branch_id`);
  return sql`
    AND (
      ${branchCol} IN (
        SELECT id FROM branches WHERE name = ${branch}
      )
    )
  `;
}

function getSalesChannelFilter(channel: string, alias: 'sales' | 's'): SQL {
  if (!hasSelectedFilter(channel)) return sql``;
  return sql`AND COALESCE(${sql.raw(`${alias}.sale_channel`)}, 'Over The Counter (OTC)') = ${channel}`;
}

async function safeQueryRows(query: SQL): Promise<QueryRow[]> {
  try {
    const result = await db.execute(query);
    return getRows(result);
  } catch {
    return [];
  }
}

router.get('/kpis', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(401).json({ success: false, error: 'Unauthorized tenant context.' });
    }

    const filters = getDashboardFilters(req);
    const { range, branch, channel, startDate, endDate } = filters;

    const salesDateFilter = buildDateFilter(range, 'sales', startDate, endDate);
    const sDateFilter = buildDateFilter(range, 's', startDate, endDate);
    const auditDateFilter = buildDateFilter(range, 'audit_logs', startDate, endDate);

    const branchFilter = getSalesBranchFilter(branch, 'sales');
    const sBranchFilter = getSalesBranchFilter(branch, 's');
    const channelFilter = getSalesChannelFilter(channel, 'sales');
    const sChannelFilter = getSalesChannelFilter(channel, 's');

    // 1. Sales KPIs (supports either `tax` or `tax_amount` via COALESCE)
    const salesRows = await safeQueryRows(sql`
      SELECT
        COALESCE(SUM(total), 0) AS total_sales,
        COUNT(*) AS transaction_count,
        COALESCE(SUM(COALESCE(tax, 0)), 0) AS vat_amount,
        COALESCE(AVG(total), 0) AS average_transaction
      FROM sales
      WHERE tenant_id = ${tenantId}
        AND ${salesDateFilter}
        ${branchFilter}
        ${channelFilter}
    `);
    const salesRow = salesRows[0] ?? {};

    // 2. Trend series
    const trendRows = await safeQueryRows(sql`
      SELECT
        TO_CHAR(DATE(s.created_at), 'Mon DD') AS label,
        COALESCE(SUM(s.total), 0) AS sales,
        COUNT(*) AS transactions
      FROM sales s
      WHERE s.tenant_id = ${tenantId}
        AND ${sDateFilter}
        ${sBranchFilter}
        ${sChannelFilter}
      GROUP BY DATE(s.created_at)
      ORDER BY DATE(s.created_at) ASC
    `);

    // 3. Channel distribution (excludes selected channel so breakdown remains visible)
    const channelRows = await safeQueryRows(sql`
      SELECT
        COALESCE(sale_channel, 'Over The Counter (OTC)') AS channel,
        COALESCE(SUM(total), 0) AS amount
      FROM sales
      WHERE tenant_id = ${tenantId}
        AND ${salesDateFilter}
        ${branchFilter}
      GROUP BY sale_channel
      ORDER BY amount DESC
    `);

    // 4. Top dispensed medicines
    const topSellingRows = await safeQueryRows(sql`
      SELECT
        m.medicine_name AS name,
        COALESCE(SUM(si.quantity), 0) AS sold,
        COALESCE(SUM(si.subtotal), 0) AS rev
      FROM sale_items si
      INNER JOIN sales s ON si.sale_id = s.id
      INNER JOIN medicines m ON si.medicine_id = m.id
      WHERE s.tenant_id = ${tenantId}
        AND ${sDateFilter}
        ${sBranchFilter}
        ${sChannelFilter}
      GROUP BY m.id, m.medicine_name
      ORDER BY rev DESC
      LIMIT 5
    `);

    // 5. Inventory summary
    const stockRows = await safeQueryRows(sql`
      SELECT
        COUNT(DISTINCT medicine_id) AS total_items,
        COALESCE(SUM(current_quantity * COALESCE(unit_cost, 0)), 0) AS stock_valuation,
        COUNT(*) FILTER (WHERE current_quantity <= COALESCE(reorder_level, 0)) AS low_stock,
        COUNT(*) FILTER (
          WHERE expiry_date >= CURRENT_DATE
            AND expiry_date < CURRENT_DATE + INTERVAL '30 days'
        ) AS expiring_batches,
        COUNT(*) FILTER (WHERE expiry_date < CURRENT_DATE) AS expired_batches
      FROM medicine_batches
      WHERE tenant_id = ${tenantId}
    `);
    const stockRow = stockRows[0] ?? {};

    // 6. Patients & Prescriptions
    const patientRows = await safeQueryRows(sql`
      SELECT COUNT(*) AS count FROM patients WHERE tenant_id = ${tenantId}
    `);
    const prescriptionRows = await safeQueryRows(sql`
      SELECT
        COUNT(*) AS total_rx,
        COUNT(*) FILTER (WHERE UPPER(COALESCE(status, '')) = 'PENDING') AS active_rx,
        COUNT(*) FILTER (WHERE UPPER(COALESCE(status, '')) IN ('IN_CONSULTATION', 'VERIFIED')) AS in_progress_rx,
        COUNT(*) FILTER (WHERE UPPER(COALESCE(status, '')) IN ('DISPENSED', 'COMPLETED')) AS completed_rx
      FROM prescriptions
      WHERE tenant_id = ${tenantId}
    `);

    // 7. Tills & Claims
    const tillBranchFilter = hasSelectedFilter(branch)
      ? sql`AND branch_id IN (SELECT id FROM branches WHERE name = ${branch})`
      : sql``;
    const tillRows = await safeQueryRows(sql`
      SELECT
        COUNT(*) AS active_tills,
        COALESCE(SUM(expected_amount), 0) AS open_amount
      FROM cash_registers
      WHERE tenant_id = ${tenantId}
        AND UPPER(COALESCE(status, '')) = 'OPEN'
        ${tillBranchFilter}
    `);
    const claimRows = await safeQueryRows(sql`
      SELECT COUNT(*) AS count
      FROM insurance_claims
      WHERE tenant_id = ${tenantId}
        AND UPPER(COALESCE(status, '')) = 'PENDING'
    `);

    // 8. Recent transactions & Audit trail
    const recentRows = await safeQueryRows(sql`
      SELECT
        id AS "transactionId",
        receipt_number AS "receiptNumber",
        COALESCE(customer_name, 'Walk-in Patient') AS "customerName",
        total AS amount,
        COALESCE(sale_channel, 'Over The Counter (OTC)') AS channel,
        created_at AS "createdAt"
      FROM sales
      WHERE tenant_id = ${tenantId}
        AND ${salesDateFilter}
        ${branchFilter}
        ${channelFilter}
      ORDER BY created_at DESC
      LIMIT 6
    `);

    const auditRows = await safeQueryRows(sql`
      SELECT
        action AS event,
        COALESCE(user_name, 'System') AS "user",
        TO_CHAR(created_at, 'HH12:MI AM') AS timestamp
      FROM audit_logs
      WHERE tenant_id = ${tenantId}
        AND ${auditDateFilter}
      ORDER BY created_at DESC
      LIMIT 6
    `);

    // 9. Branches (tenant-scoped)
    const branchRows = await safeQueryRows(sql`
      SELECT name FROM branches WHERE tenant_id = ${tenantId} ORDER BY name ASC
    `);

    const patientRow = patientRows[0] ?? {};
    const prescriptionRow = prescriptionRows[0] ?? {};
    const tillRow = tillRows[0] ?? {};
    const claimRow = claimRows[0] ?? {};

    const availableBranches = [
      'All Branch Locations',
      ...Array.from(new Set(branchRows.map((b) => String(b.name)).filter(Boolean))),
    ];

    return res.status(200).json({
      success: true,
      filters: {
        range,
        branch,
        channel,
        startDate: startDate ?? null,
        endDate: endDate ?? null,
      },
      totalSales: numeric(salesRow.total_sales),
      transactionCount: numeric(salesRow.transaction_count),
      vatAmount: numeric(salesRow.vat_amount),
      averageTransaction: numeric(salesRow.average_transaction),
      totalStockItems: numeric(stockRow.total_items),
      stockValuation: numeric(stockRow.stock_valuation),
      lowStockItems: numeric(stockRow.low_stock),
      expiringBatches: numeric(stockRow.expiring_batches),
      expiredBatches: numeric(stockRow.expired_batches),
      enrolledPatients: numeric(patientRow.count),
      totalPrescriptions: numeric(prescriptionRow.total_rx),
      activePrescriptions: numeric(prescriptionRow.active_rx),
      inProgressPrescriptions: numeric(prescriptionRow.in_progress_rx),
      completedPrescriptions: numeric(prescriptionRow.completed_rx),
      activeTills: numeric(tillRow.active_tills),
      openDrawerAmount: numeric(tillRow.open_amount),
      pendingClaims: numeric(claimRow.count),
      trendData: trendRows.map((item) => ({
        label: String(item.label),
        sales: numeric(item.sales),
        transactions: numeric(item.transactions),
      })),
      channelData: channelRows.map((item) => ({
        channel: String(item.channel),
        amount: numeric(item.amount),
      })),
      topSelling: topSellingRows.map((item) => ({
        name: String(item.name),
        sold: numeric(item.sold),
        rev: numeric(item.rev),
      })),
      recentTransactions: recentRows.map((item) => ({
        transactionId: item.transactionId,
        receiptNumber: item.receiptNumber,
        customerName: item.customerName,
        amount: numeric(item.amount),
        channel: item.channel,
        createdAt: item.createdAt,
      })),
      auditTrail: auditRows.map((item) => ({
        event: String(item.event),
        user: String(item.user),
        timestamp: String(item.timestamp),
      })),
      availableBranches,
    });
  } catch (error: any) {
    console.error('Dashboard KPI error:', error);
    const isValidationError =
      error instanceof Error &&
      (error.message.includes('date range') ||
        error.message.includes('date format') ||
        error.message.includes('Start date') ||
        error.message.includes('Unsupported'));

    return res.status(isValidationError ? 400 : 500).json({
      success: false,
      error: isValidationError ? error.message : 'Unable to load dashboard analytics.',
    });
  }
});

export default router;
