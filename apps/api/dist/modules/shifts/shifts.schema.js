"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cashierShifts = void 0;
const pg_core_1 = require("drizzle-orm/pg-core");
exports.cashierShifts = (0, pg_core_1.pgTable)('cashier_shifts', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').notNull(), // Tenant isolation
    branchId: (0, pg_core_1.integer)('branch_id').notNull(),
    userId: (0, pg_core_1.integer)('user_id').notNull(),
    userName: (0, pg_core_1.varchar)('user_name', { length: 255 }).notNull(),
    status: (0, pg_core_1.varchar)('status', { length: 20 }).default('active').notNull(),
    startTime: (0, pg_core_1.timestamp)('start_time').defaultNow().notNull(),
    endTime: (0, pg_core_1.timestamp)('end_time'),
    // Financial Reconciliation Fields
    openingCash: (0, pg_core_1.numeric)('opening_cash', { precision: 12, scale: 2 }).notNull(),
    expectedCash: (0, pg_core_1.numeric)('expected_cash', { precision: 12, scale: 2 }), // Opening + Sales - Refunds
    actualCash: (0, pg_core_1.numeric)('actual_cash', { precision: 12, scale: 2 }), // Physical count
    variance: (0, pg_core_1.numeric)('variance', { precision: 12, scale: 2 }), // Actual - Expected
    reconciliationNotes: (0, pg_core_1.text)('reconciliation_notes'),
    managerApprovalId: (0, pg_core_1.integer)('manager_approval_id'),
});
