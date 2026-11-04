"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.saleItems = exports.sales = void 0;
const pg_core_1 = require("drizzle-orm/pg-core");
exports.sales = (0, pg_core_1.pgTable)('sales', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').notNull(),
    branchId: (0, pg_core_1.integer)('branch_id').notNull(),
    terminalId: (0, pg_core_1.integer)('terminal_id').notNull(),
    cashierId: (0, pg_core_1.integer)('cashier_id').notNull(),
    receiptNumber: (0, pg_core_1.varchar)('receipt_number', { length: 100 }).notNull().unique(),
    subtotal: (0, pg_core_1.decimal)('subtotal', { precision: 10, scale: 2 }).notNull(),
    discount: (0, pg_core_1.decimal)('discount', { precision: 10, scale: 2 }).default('0.00'),
    tax: (0, pg_core_1.decimal)('tax', { precision: 10, scale: 2 }).default('0.00'),
    total: (0, pg_core_1.decimal)('total', { precision: 10, scale: 2 }).notNull(),
    paymentStatus: (0, pg_core_1.varchar)('payment_status', { length: 50 }).default('pending'),
    createdAt: (0, pg_core_1.timestamp)('created_at').defaultNow(),
});
// ADD THIS BLOCK BELOW `sales`
exports.saleItems = (0, pg_core_1.pgTable)('sale_items', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    saleId: (0, pg_core_1.integer)('sale_id').notNull(), // Removed .references() to avoid cross-file circular dependency issues for now
    medicineId: (0, pg_core_1.integer)('medicine_id').notNull(),
    batchId: (0, pg_core_1.integer)('batch_id').notNull(),
    quantity: (0, pg_core_1.integer)('quantity').notNull(),
    unitSellingPrice: (0, pg_core_1.decimal)('unit_selling_price', { precision: 10, scale: 2 }).notNull(),
    subtotal: (0, pg_core_1.decimal)('subtotal', { precision: 10, scale: 2 }).notNull(),
});
