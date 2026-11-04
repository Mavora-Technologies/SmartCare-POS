"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.auditLogs = void 0;
const pg_core_1 = require("drizzle-orm/pg-core");
const tenants_schema_1 = require("../tenants/tenants.schema");
exports.auditLogs = (0, pg_core_1.pgTable)('audit_logs', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => tenants_schema_1.tenants.id).notNull(),
    userId: (0, pg_core_1.integer)('user_id').notNull(),
    action: (0, pg_core_1.varchar)('action', { length: 255 }).notNull(),
    recordType: (0, pg_core_1.varchar)('record_type', { length: 255 }).notNull(),
    recordId: (0, pg_core_1.integer)('record_id'),
    details: (0, pg_core_1.jsonb)('details'),
    createdAt: (0, pg_core_1.timestamp)('created_at').defaultNow(),
});
