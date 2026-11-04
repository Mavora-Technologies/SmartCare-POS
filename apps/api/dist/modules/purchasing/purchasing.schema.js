"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.purchaseOrders = exports.suppliers = void 0;
const pg_core_1 = require("drizzle-orm/pg-core");
const tenants_schema_1 = require("../tenants/tenants.schema");
exports.suppliers = (0, pg_core_1.pgTable)('suppliers', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => tenants_schema_1.tenants.id).notNull(),
    companyName: (0, pg_core_1.varchar)('company_name', { length: 255 }).notNull(),
    contactPerson: (0, pg_core_1.varchar)('contact_person', { length: 255 }),
    phone: (0, pg_core_1.varchar)('phone', { length: 50 }),
    email: (0, pg_core_1.varchar)('email', { length: 255 }),
    createdAt: (0, pg_core_1.timestamp)('created_at').defaultNow(),
});
exports.purchaseOrders = (0, pg_core_1.pgTable)('purchase_orders', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => tenants_schema_1.tenants.id).notNull(),
    supplierId: (0, pg_core_1.integer)('supplier_id').references(() => exports.suppliers.id).notNull(),
    status: (0, pg_core_1.varchar)('status', { length: 50 }).default('pending'),
    expectedDeliveryDate: (0, pg_core_1.timestamp)('expected_delivery_date'),
    createdAt: (0, pg_core_1.timestamp)('created_at').defaultNow(),
});
