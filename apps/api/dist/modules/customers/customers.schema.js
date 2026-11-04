"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.customers = void 0;
const pg_core_1 = require("drizzle-orm/pg-core");
const tenants_schema_1 = require("../tenants/tenants.schema");
exports.customers = (0, pg_core_1.pgTable)('customers', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => tenants_schema_1.tenants.id).notNull(),
    fullName: (0, pg_core_1.varchar)('full_name', { length: 255 }).notNull(),
    phone: (0, pg_core_1.varchar)('phone', { length: 50 }),
    email: (0, pg_core_1.varchar)('email', { length: 255 }),
    customerType: (0, pg_core_1.varchar)('customer_type', { length: 50 }).default('retail'),
    createdAt: (0, pg_core_1.timestamp)('created_at').defaultNow(),
});
