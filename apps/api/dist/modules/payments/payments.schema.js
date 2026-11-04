"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.paymentTransactions = void 0;
const pg_core_1 = require("drizzle-orm/pg-core");
const tenants_schema_1 = require("../tenants/tenants.schema");
const pos_schema_1 = require("../pos/pos.schema");
exports.paymentTransactions = (0, pg_core_1.pgTable)('payment_transactions', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => tenants_schema_1.tenants.id).notNull(),
    saleId: (0, pg_core_1.integer)('sale_id').references(() => pos_schema_1.sales.id),
    amount: (0, pg_core_1.decimal)('amount', { precision: 10, scale: 2 }).notNull(),
    paymentMethod: (0, pg_core_1.varchar)('payment_method', { length: 50 }).notNull(),
    referenceNumber: (0, pg_core_1.varchar)('reference_number', { length: 255 }),
    status: (0, pg_core_1.varchar)('status', { length: 50 }).default('pending'),
    createdAt: (0, pg_core_1.timestamp)('created_at').defaultNow(),
});
