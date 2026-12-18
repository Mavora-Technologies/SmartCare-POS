
import { Request, Response } from "express";
import { sql } from "drizzle-orm";
import { db } from "../../config/db";
import { requireEnterpriseContext } from "../../middleware/auth/rbac";

/**
 * SmartCare POS Dashboard Controller
 *
 * Supported ranges:
 * 1D       - Today
 * 1D_PREV  - Yesterday
 * 7D       - Past 7 days
 * 30D      - Past 30 days
 * CUSTOM   - Custom date range
 *
 * All dashboard queries are tenant-scoped.
 * Sales-related queries support branch and channel filters.
 */

type DashboardRequest = Request & {
  user?: {
    tenantId?: string;
  };
};

type DateRange = "1D" | "1D_PREV" | "7D" | "30D" | "CUSTOM";

type DashboardFilters = {
  range: DateRange;
  branch: string;
  channel: string;
  startDate?: string;
  endDate?: string;
};

const VALID_RANGES: DateRange[] = [
  "1D",
  "1D_PREV",
  "7D",
  "30D",
  "CUSTOM",
];

const getRows = (result: any): any[] => {
  if (Array.isArray(result)) return result;
  if (Array.isArray(result?.rows)) return result.rows;
  return [];
};

const numeric = (value: unknown): number => {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
};

const isValidISODate = (value?: string): boolean => {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
};

/**
 * Build a date filter using a fixed SQL expression.
 * The alias is supplied internally, never from request input.
 */
const buildDateFilter = (
  range: DateRange,
  alias: "sales" | "s",
  startDate?: string,
  endDate?: string
) => {
  const column = sql.raw(`${alias}.created_at`);

  switch (range) {
    case "1D":
      return sql`${column} >= CURRENT_DATE
        AND ${column} < CURRENT_DATE + INTERVAL '1 day'`;

    case "1D_PREV":
      return sql`${column} >= CURRENT_DATE - INTERVAL '1 day'
        AND ${column} < CURRENT_DATE`;

    case "7D":
      return sql`${column} >= CURRENT_DATE - INTERVAL '6 days'
        AND ${column} < CURRENT_DATE + INTERVAL '1 day'`;

    case "30D":
      return sql`${column} >= CURRENT_DATE - INTERVAL '29 days'
        AND ${column} < CURRENT_DATE + INTERVAL '1 day'`;

    case "CUSTOM":
      if (!isValidISODate(startDate) || !isValidISODate(endDate)) {
        throw new Error(
          "Custom date range requires valid startDate and endDate in YYYY-MM-DD format."
        );
      }

      if (startDate! > endDate!) {
        throw new Error("startDate cannot be after endDate.");
      }

      return sql`${column} >= ${startDate}::date
        AND ${column} < (${endDate}::date + INTERVAL '1 day')`;

    default:
      throw new Error("Unsupported dashboard date range.");
  }
};

const getDashboardFilters = (req: DashboardRequest) => {
  const rangeValue = String(req.query.range ?? "1D").toUpperCase();

  if (!VALID_RANGES.includes(rangeValue as DateRange)) {
    throw new Error(
      `Unsupported date range: ${rangeValue}.`
    );
  }

  const range = rangeValue as DateRange;

  const branch = String(req.query.branch ?? "All Branches").trim();
  const channel = String(req.query.channel ?? "All Channels").trim();

  const startDate =
    typeof req.query.startDate === "string"
      ? req.query.startDate
      : undefined;

  const endDate =
    typeof req.query.endDate === "string"
      ? req.query.endDate
      : undefined;

  return {
    range,
    branch,
    channel,
    startDate,
    endDate,
  } satisfies DashboardFilters;
};

/**
 * Branch and channel filters for sales queries.
 */
const getSalesFilters = (
  filters: DashboardFilters,
  alias: "sales" | "s"
) => {
  const branchFilter =
    filters.branch &&
    !filters.branch.toLowerCase().includes("all")
      ? sql`AND ${sql.raw(`${alias}.branch_name`)} = ${filters.branch}`
      : sql``;

  const channelFilter =
    filters.channel &&
    !filters.channel.toLowerCase().includes("all")
      ? sql`AND ${sql.raw(`${alias}.sale_channel`)} = ${filters.channel}`
      : sql``;

  return {
    branchFilter,
    channelFilter,
  };
};

/**
 * Dashboard KPI endpoint
 *
 * GET /api/dashboard/kpis
 */
export const getDashboardKPIs = async (
  req: DashboardRequest,
  res: Response
) => {
  try {
    // Tenant context must come from authenticated server-side identity.
    const tenantId = req.user?.tenantId;

    if (!tenantId) {
      return res.status(401).json({
        success: false,
        message: "Authenticated tenant context is required.",
      });
    }

    const filters = getDashboardFilters(req);

    const dateFilter = buildDateFilter(
      filters.range,
      "sales",
      filters.startDate,
      filters.endDate
    );

    const sDateFilter = buildDateFilter(
      filters.range,
      "s",
      filters.startDate,
      filters.endDate
    );

    const {
      branchFilter,
      channelFilter,
    } = getSalesFilters(filters, "sales");

    const {
      branchFilter: sBranchFilter,
      channelFilter: sChannelFilter,
    } = getSalesFilters(filters, "s");

    // Cash register branch filter.
    const tillBranchFilter =
      filters.branch &&
      !filters.branch.toLowerCase().includes("all")
        ? sql`AND branch_name = ${filters.branch}`
        : sql``;

    /*
     * 1. SALES KPIs
     */
    const salesResult = await db.execute(sql`
      SELECT
        COALESCE(SUM(total), 0) AS total_sales,
        COUNT(*) AS transaction_count,
        COALESCE(SUM(tax_amount), 0) AS vat_amount,
        COALESCE(AVG(total), 0) AS average_transaction
      FROM sales
      WHERE tenant_id = ${tenantId}
        AND ${dateFilter}
        ${branchFilter}
        ${channelFilter}
    `);

    const salesRows = getRows(salesResult);
    const sales = salesRows[0] ?? {};

    /*
     * 2. SALES TREND
     */
    const trendResult = await db.execute(sql`
      SELECT
        DATE(s.created_at) AS date,
        COALESCE(SUM(s.total), 0) AS total_sales,
        COUNT(*) AS transactions
      FROM sales s
      WHERE s.tenant_id = ${tenantId}
        AND ${sDateFilter}
        ${sBranchFilter}
        ${sChannelFilter}
      GROUP BY DATE(s.created_at)
      ORDER BY DATE(s.created_at) ASC
    `);

    const trendData = getRows(trendResult).map((row: any) => ({
      date: row.date,
      sales: numeric(row.total_sales),
      transactions: numeric(row.transactions),
    }));

    /*
     * 3. CHANNEL DISTRIBUTION
     *
     * Deliberately excludes the selected channel filter so the
     * chart continues to show the distribution of all channels.
     */
    const channelResult = await db.execute(sql`
      SELECT
        COALESCE(s.sale_channel, 'Other') AS channel,
        COALESCE(SUM(s.total), 0) AS total_sales,
        COUNT(*) AS transactions
      FROM sales s
      WHERE s.tenant_id = ${tenantId}
        AND ${sDateFilter}
        ${sBranchFilter}
      GROUP BY s.sale_channel
      ORDER BY total_sales DESC
    `);

    const channelData = getRows(channelResult).map((row: any) => ({
      name: row.channel,
      value: numeric(row.total_sales),
      transactions: numeric(row.transactions),
    }));

    /*
     * 4. TOP SELLING MEDICINES
     */
    const topSellingResult = await db.execute(sql`
      SELECT
        m.id AS medicine_id,
        m.medicine_name AS medicine_name,
        COALESCE(SUM(si.quantity), 0) AS quantity_sold,
        COALESCE(SUM(si.subtotal), 0) AS total_revenue
      FROM sale_items si
      INNER JOIN sales s
        ON s.id = si.sale_id
      INNER JOIN medicines m
        ON m.id = si.medicine_id
      WHERE s.tenant_id = ${tenantId}
        AND ${sDateFilter}
        ${sBranchFilter}
        ${sChannelFilter}
      GROUP BY m.id, m.medicine_name
      ORDER BY quantity_sold DESC
      LIMIT 10
    `);

    const topSelling = getRows(topSellingResult).map((row: any) => ({
      medicineId: row.medicine_id,
      medicineName: row.medicine_name,
      quantitySold: numeric(row.quantity_sold),
      revenue: numeric(row.total_revenue),
    }));

    /*
     * 5. INVENTORY SUMMARY
     */
    const inventoryResult = await db.execute(sql`
      SELECT
        COUNT(DISTINCT medicine_id) AS total_stock_items,
        COALESCE(
          SUM(current_quantity * unit_cost),
          0
        ) AS stock_valuation,
        COUNT(*) FILTER (
          WHERE current_quantity <= reorder_level
        ) AS low_stock_items,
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

    const inventoryRows = getRows(inventoryResult);
    const inventory = inventoryRows[0] ?? {};

    /*
     * 6. PATIENTS
     */
    const patientsResult = await db.execute(sql`
      SELECT COUNT(*) AS enrolled_patients
      FROM patients
      WHERE tenant_id = ${tenantId}
    `);

    const patientsRows = getRows(patientsResult);
    const patients = patientsRows[0] ?? {};

    /*
     * 7. PRESCRIPTIONS
     */
    const prescriptionsResult = await db.execute(sql`
      SELECT
        COUNT(*) AS total_prescriptions,
        COUNT(*) FILTER (
          WHERE status = 'PENDING'
        ) AS active_prescriptions
      FROM prescriptions
      WHERE tenant_id = ${tenantId}
    `);

    const prescriptionRows = getRows(prescriptionsResult);
    const prescriptions = prescriptionRows[0] ?? {};

    /*
     * 8. CASH REGISTERS / TILLS
     */
    const tillsResult = await db.execute(sql`
      SELECT
        COUNT(*) FILTER (
          WHERE status = 'OPEN'
        ) AS active_tills,
        COALESCE(
          SUM(expected_amount) FILTER (
            WHERE status = 'OPEN'
          ),
          0
        ) AS open_drawer_amount
      FROM cash_registers
      WHERE tenant_id = ${tenantId}
        ${tillBranchFilter}
    `);

    const tillsRows = getRows(tillsResult);
    const tills = tillsRows[0] ?? {};

    /*
     * 9. PENDING INSURANCE CLAIMS
     */
    const claimsResult = await db.execute(sql`
      SELECT COUNT(*) AS pending_claims
      FROM insurance_claims
      WHERE tenant_id = ${tenantId}
        AND status = 'PENDING'
    `);

    const claimsRows = getRows(claimsResult);
    const claims = claimsRows[0] ?? {};

    /*
     * 10. RECENT TRANSACTIONS
     */
    const transactionsResult = await db.execute(sql`
      SELECT
        id,
        created_at,
        total,
        sale_channel,
        branch_name
      FROM sales
      WHERE tenant_id = ${tenantId}
        AND ${dateFilter}
        ${branchFilter}
        ${channelFilter}
      ORDER BY created_at DESC
      LIMIT 10
    `);

    const recentTransactions = getRows(transactionsResult).map(
      (row: any) => ({
        id: row.id,
        date: row.created_at,
        amount: numeric(row.total),
        channel: row.sale_channel,
        branch: row.branch_name,
      })
    );

    /*
     * 11. AUDIT TRAIL
     *
     * Branch filtering is intentionally omitted here because
     * the supplied controller did not establish an audit_logs
     * branch column.
     */
    const auditResult = await db.execute(sql`
      SELECT
        action,
        user_name,
        created_at
      FROM audit_logs
      WHERE tenant_id = ${tenantId}
      ORDER BY created_at DESC
      LIMIT 10
    `);

    const auditTrail = getRows(auditResult).map((row: any) => ({
      action: row.action,
      user: row.user_name,
      date: row.created_at,
    }));

    /*
     * 12. AVAILABLE BRANCHES
     */
    const branchesResult = await db.execute(sql`
      SELECT
        id,
        name
      FROM branches
      WHERE tenant_id = ${tenantId}
      ORDER BY name ASC
    `);

    const availableBranches = getRows(branchesResult).map(
      (row: any) => ({
        id: row.id,
        name: row.name,
      })
    );

    /*
     * 13. RESPONSE
     */
    return res.status(200).json({
      success: true,
      filters: {
        range: filters.range,
        branch: filters.branch,
        channel: filters.channel,
        startDate: filters.startDate ?? null,
        endDate: filters.endDate ?? null,
      },

      totalSales: numeric(sales.total_sales),
      transactionCount: numeric(sales.transaction_count),
      vatAmount: numeric(sales.vat_amount),
      averageTransaction: numeric(sales.average_transaction),

      totalStockItems: numeric(inventory.total_stock_items),
      stockValuation: numeric(inventory.stock_valuation),
      lowStockItems: numeric(inventory.low_stock_items),
      expiringBatches: numeric(inventory.expiring_batches),
      expiredBatches: numeric(inventory.expired_batches),

      enrolledPatients: numeric(patients.enrolled_patients),

      totalPrescriptions: numeric(
        prescriptions.total_prescriptions
      ),
      activePrescriptions: numeric(
        prescriptions.active_prescriptions
      ),

      activeTills: numeric(tills.active_tills),
      openDrawerAmount: numeric(tills.open_drawer_amount),

      pendingClaims: numeric(claims.pending_claims),

      trendData,
      channelData,
      topSelling,
      auditTrail,
      recentTransactions,
      availableBranches,
    });
  } catch (error: any) {
    console.error(
      "Dashboard KPI Controller Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Unable to load dashboard data.",
      error:
        process.env.NODE_ENV === "development"
          ? error.message
          : undefined,
    });
  }
};

// Optional default export for projects using default controller imports.
export default {
  getDashboardKPIs,
};
