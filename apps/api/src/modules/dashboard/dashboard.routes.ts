
import { Router, Request, Response } from 'express';
import { db } from '../../config/db';
import { sql, SQL } from 'drizzle-orm';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

type QueryRow = Record<string, any>;

type DashboardRange =
  | '1D'
  | '1D_PREV'
  | '7D'
  | '30D'
  | 'CUSTOM';

interface DashboardFilters {
  range: DashboardRange;
  branch: string;
  channel: string;
  startDate?: string;
  endDate?: string;
}

function getRows(result: any): QueryRow[] {
  if (Array.isArray(result?.rows)) {
    return result.rows;
  }

  if (Array.isArray(result)) {
    return result;
  }

  return [];
}

function numeric(value: any): number {
  const parsed = Number(value ?? 0);

  return Number.isFinite(parsed) ? parsed : 0;
}

function isValidISODate(value?: string): boolean {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

/**
 * Build calendar-based date filters.
 *
 * Aliases are internal constants, never user-provided SQL.
 */
function buildDateFilter(
  range: DashboardRange,
  alias: 'sales' | 's' | 'audit_logs',
  startDate?: string,
  endDate?: string
): SQL {
  const column = sql.raw(`${alias}.created_at`);

  switch (range) {
    case '1D':
      return sql`
        ${column} >= CURRENT_DATE
        AND ${column} < CURRENT_DATE + INTERVAL '1 day'
      `;

    case '1D_PREV':
      return sql`
        ${column} >= CURRENT_DATE - INTERVAL '1 day'
        AND ${column} < CURRENT_DATE
      `;

    case '7D':
      return sql`
        ${column} >= CURRENT_DATE - INTERVAL '6 days'
        AND ${column} < CURRENT_DATE + INTERVAL '1 day'
      `;

    case '30D':
      return sql`
        ${column} >= CURRENT_DATE - INTERVAL '29 days'
        AND ${column} < CURRENT_DATE + INTERVAL '1 day'
      `;

    case 'CUSTOM':
      if (
        !isValidISODate(startDate) ||
        !isValidISODate(endDate)
      ) {
        throw new Error(
          'Custom date range requires valid dates in YYYY-MM-DD format.'
        );
      }

      if (startDate! > endDate!) {
        throw new Error(
          'Start date cannot be after end date.'
        );
      }

      return sql`
        ${column} >= ${startDate}::date
        AND ${column} < (${endDate}::date + INTERVAL '1 day')
      `;

    default:
      throw new Error('Unsupported dashboard date range.');
  }
}

/**
 * Read and validate dashboard filters.
 */
function getDashboardFilters(req: Request): DashboardFilters {
  const rangeValue = String(
    req.query.range ?? '1D'
  ).toUpperCase();

  const validRanges: DashboardRange[] = [
    '1D',
    '1D_PREV',
    '7D',
    '30D',
    'CUSTOM',
  ];

  if (!validRanges.includes(rangeValue as DashboardRange)) {
    throw new Error(`Unsupported date range: ${rangeValue}`);
  }

  return {
    range: rangeValue as DashboardRange,

    branch: String(
      req.query.branch ?? ''
    ).trim(),

    channel: String(
      req.query.channel ?? ''
    ).trim(),

    startDate:
      typeof req.query.startDate === 'string'
        ? req.query.startDate
        : undefined,

    endDate:
      typeof req.query.endDate === 'string'
        ? req.query.endDate
        : undefined,
  };
}

/**
 * Determine whether a branch or channel filter is selected.
 */
function hasSelectedFilter(value: string): boolean {
  return (
    value.length > 0 &&
    !value.toLowerCase().includes('all')
  );
}

/**
 * Branch filter for sales table.
 */
function getSalesBranchFilter(
  branch: string,
  alias: 'sales' | 's'
): SQL {
  if (!hasSelectedFilter(branch)) {
    return sql``;
  }

  return sql`
    AND ${sql.raw(`${alias}.branch_name`)} = ${branch}
  `;
}

/**
 * Channel filter for sales table.
 */
function getSalesChannelFilter(
  channel: string,
  alias: 'sales' | 's'
): SQL {
  if (!hasSelectedFilter(channel)) {
    return sql``;
  }

  return sql`
    AND ${sql.raw(`${alias}.sale_channel`)} = ${channel}
  `;
}

/**
 * Dashboard KPI endpoint.
 *
 * GET /api/dashboard/kpis
 */
router.get(
  '/kpis',
  requireEnterpriseContext,
  async (req: Request, res: Response) => {
    try {
      // Tenant ID must come from authenticated server-side context.
      const tenantId = req.user?.tenantId;

      if (!tenantId) {
        return res.status(401).json({
          success: false,
          error: 'Unauthorized tenant context.',
        });
      }

      const filters = getDashboardFilters(req);

      const {
        range,
        branch,
        channel,
        startDate,
        endDate,
      } = filters;

      // Date filters.
      const salesDateFilter = buildDateFilter(
        range,
        'sales',
        startDate,
        endDate
      );

      const sDateFilter = buildDateFilter(
        range,
        's',
        startDate,
        endDate
      );

      const auditDateFilter = buildDateFilter(
        range,
        'audit_logs',
        startDate,
        endDate
      );

      // Branch filters.
      const branchFilter = getSalesBranchFilter(
        branch,
        'sales'
      );

      const sBranchFilter = getSalesBranchFilter(
        branch,
        's'
      );

      // Channel filters.
      const channelFilter = getSalesChannelFilter(
        channel,
        'sales'
      );

      const sChannelFilter = getSalesChannelFilter(
        channel,
        's'
      );

      // --------------------------------------------------
      // 1. SALES, TRANSACTIONS AND VAT
      // --------------------------------------------------

      const salesResult = await db.execute(sql`
        SELECT
          COALESCE(SUM(total), 0) AS total_sales,
          COUNT(*) AS transaction_count,
          COALESCE(SUM(tax_amount), 0) AS vat_amount,
          COALESCE(AVG(total), 0) AS average_transaction

        FROM sales

        WHERE tenant_id = ${tenantId}
          AND ${salesDateFilter}
          ${branchFilter}
          ${channelFilter}
      `);

      const salesRow = getRows(salesResult)[0] ?? {};

      // --------------------------------------------------
      // 2. INVENTORY VALUATION AND STOCK ALERTS
      // --------------------------------------------------

      const stockResult = await db.execute(sql`
        SELECT
          COUNT(DISTINCT medicine_id) AS total_items,

          COALESCE(
            SUM(current_quantity * unit_cost),
            0
          ) AS stock_valuation,

          COUNT(*) FILTER (
            WHERE current_quantity <= reorder_level
          ) AS low_stock,

          COUNT(*) FILTER (
            WHERE expiry_date >= CURRENT_DATE
              AND expiry_date < CURRENT_DATE + INTERVAL '30 days'
          ) AS expiring_batches,

          COUNT(*) FILTER (
            WHERE expiry_date < CURRENT_DATE
          ) AS expired_batches

        FROM medicine_batches

        WHERE tenant_id = ${tenantId}
      `);

      const stockRow = getRows(stockResult)[0] ?? {};

      // --------------------------------------------------
      // 3. SALES TREND
      // --------------------------------------------------

      const trendResult = await db.execute(sql`
        SELECT
          TO_CHAR(DATE(s.created_at), 'Mon DD') AS label,

          COALESCE(
            SUM(s.total),
            0
          ) AS sales

        FROM sales s

        WHERE s.tenant_id = ${tenantId}
          AND ${sDateFilter}
          ${sBranchFilter}
          ${sChannelFilter}

        GROUP BY DATE(s.created_at)

        ORDER BY DATE(s.created_at) ASC
      `);

      // --------------------------------------------------
      // 4. SALES CHANNEL DISTRIBUTION
      //
      // Intentionally excludes selected channel filter.
      // This allows the chart to display all channels.
      // --------------------------------------------------

      const channelResult = await db.execute(sql`
        SELECT
          COALESCE(
            sale_channel,
            'Unspecified'
          ) AS channel,

          COALESCE(
            SUM(total),
            0
          ) AS amount

        FROM sales

        WHERE tenant_id = ${tenantId}
          AND ${salesDateFilter}
          ${branchFilter}

        GROUP BY sale_channel

        ORDER BY amount DESC
      `);

      // --------------------------------------------------
      // 5. TOP SELLING MEDICINES
      // --------------------------------------------------

      const topSellingResult = await db.execute(sql`
        SELECT
          m.medicine_name AS name,

          COALESCE(
            SUM(si.quantity),
            0
          ) AS sold,

          COALESCE(
            SUM(si.subtotal),
            0
          ) AS rev

        FROM sale_items si

        INNER JOIN sales s
          ON si.sale_id = s.id

        INNER JOIN medicines m
          ON si.medicine_id = m.id

        WHERE s.tenant_id = ${tenantId}
          AND ${sDateFilter}
          ${sBranchFilter}
          ${sChannelFilter}

        GROUP BY m.id, m.medicine_name

        ORDER BY rev DESC

        LIMIT 5
      `);

      // --------------------------------------------------
      // 6. AUDIT TRAIL
      // --------------------------------------------------

      const auditResult = await db.execute(sql`
        SELECT
          action AS event,
          user_name AS "user",

          TO_CHAR(
            created_at,
            'HH12:MI AM'
          ) AS timestamp

        FROM audit_logs

        WHERE tenant_id = ${tenantId}
          AND ${auditDateFilter}

        ORDER BY created_at DESC

        LIMIT 5
      `);

      // --------------------------------------------------
      // 7. RECENT TRANSACTIONS
      // --------------------------------------------------

      const recentResult = await db.execute(sql`
        SELECT
          id AS "transactionId",
          total AS amount,
          sale_channel AS channel,
          created_at AS "createdAt"

        FROM sales

        WHERE tenant_id = ${tenantId}
          AND ${salesDateFilter}
          ${branchFilter}
          ${channelFilter}

        ORDER BY created_at DESC

        LIMIT 5
      `);

      // --------------------------------------------------
      // 8. PATIENT RECORDS
      // --------------------------------------------------

      const patientResult = await db.execute(sql`
        SELECT
          COUNT(*) AS count

        FROM patients

        WHERE tenant_id = ${tenantId}
      `);

      // --------------------------------------------------
      // 9. PRESCRIPTIONS
      //
      // These are operational totals, not sales-period
      // totals. They are therefore not date-filtered.
      // --------------------------------------------------

      const prescriptionResult = await db.execute(sql`
        SELECT
          COUNT(*) AS total_rx,

          COUNT(*) FILTER (
            WHERE status = 'PENDING'
          ) AS active_rx

        FROM prescriptions

        WHERE tenant_id = ${tenantId}
      `);

      // --------------------------------------------------
      // 10. OPEN CASH REGISTERS
      // --------------------------------------------------

      const tillBranchFilter =
        hasSelectedFilter(branch)
          ? sql`AND branch_name = ${branch}`
          : sql``;

      const tillResult = await db.execute(sql`
        SELECT
          COUNT(*) AS active_tills,

          COALESCE(
            SUM(expected_amount),
            0
          ) AS open_amount

        FROM cash_registers

        WHERE tenant_id = ${tenantId}
          AND status = 'OPEN'
          ${tillBranchFilter}
      `);

      // --------------------------------------------------
      // 11. PENDING INSURANCE CLAIMS
      // --------------------------------------------------

      const claimResult = await db.execute(sql`
        SELECT
          COUNT(*) AS count

        FROM insurance_claims

        WHERE tenant_id = ${tenantId}
          AND status = 'PENDING'
      `);

      // --------------------------------------------------
      // 12. AVAILABLE BRANCHES
      // --------------------------------------------------

      const branchResult = await db.execute(sql`
        SELECT
          name

        FROM branches

        WHERE tenant_id = ${tenantId}

        ORDER BY name ASC
      `);

      // --------------------------------------------------
      // 13. NORMALIZE DATABASE RESULTS
      // --------------------------------------------------

      const patientRow = getRows(patientResult)[0] ?? {};

      const prescriptionRow =
        getRows(prescriptionResult)[0] ?? {};

      const tillRow = getRows(tillResult)[0] ?? {};

      const claimRow = getRows(claimResult)[0] ?? {};

      const availableBranches = [
        'All Branch Locations',
        ...getRows(branchResult).map(
          (item) => item.name
        ),
      ];

      // --------------------------------------------------
      // 14. DASHBOARD RESPONSE
      // --------------------------------------------------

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

        transactionCount: numeric(
          salesRow.transaction_count
        ),

        vatAmount: numeric(salesRow.vat_amount),

        averageTransaction: numeric(
          salesRow.average_transaction
        ),

        totalStockItems: numeric(
          stockRow.total_items
        ),

        stockValuation: numeric(
          stockRow.stock_valuation
        ),

        lowStockItems: numeric(
          stockRow.low_stock
        ),

        expiringBatches: numeric(
          stockRow.expiring_batches
        ),

        expiredBatches: numeric(
          stockRow.expired_batches
        ),

        trendData: getRows(trendResult).map(
          (item) => ({
            label: item.label,
            sales: numeric(item.sales),
          })
        ),

        channelData: getRows(channelResult).map(
          (item) => ({
            channel: item.channel,
            amount: numeric(item.amount),
          })
        ),

        topSelling: getRows(topSellingResult).map(
          (item) => ({
            name: item.name,
            sold: numeric(item.sold),
            rev: numeric(item.rev),
          })
        ),

        auditTrail: getRows(auditResult),

        recentTransactions: getRows(
          recentResult
        ).map((item) => ({
          transactionId: item.transactionId,
          amount: numeric(item.amount),
          channel: item.channel,
          createdAt: item.createdAt,
        })),

        availableBranches,

        enrolledPatients: numeric(
          patientRow.count
        ),

        totalPrescriptions: numeric(
          prescriptionRow.total_rx
        ),

        activePrescriptions: numeric(
          prescriptionRow.active_rx
        ),

        activeTills: numeric(
          tillRow.active_tills
        ),

        openDrawerAmount: numeric(
          tillRow.open_amount
        ),

        pendingClaims: numeric(
          claimRow.count
        ),
      });

    } catch (error: any) {
      console.error(
        'Dashboard KPI error:',
        error
      );

      const isValidationError =
        error instanceof Error &&
        (
          error.message.includes('date range') ||
          error.message.includes('date format') ||
          error.message.includes('Start date') ||
          error.message.includes('Unsupported')
        );

      return res.status(
        isValidationError ? 400 : 500
      ).json({
        success: false,

        error: isValidationError
          ? error.message
          : 'Unable to load dashboard analytics.',

        ...(process.env.NODE_ENV === 'development'
          ? { details: error.message }
          : {}),
      });
    }
  }
);

export default router;
