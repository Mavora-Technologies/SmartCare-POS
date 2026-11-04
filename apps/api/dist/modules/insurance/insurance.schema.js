"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.insuranceClaims = exports.insuranceProviders = void 0;
const pg_core_1 = require("drizzle-orm/pg-core");
const tenants_schema_1 = require("../tenants/tenants.schema");
const prescriptions_schema_1 = require("../prescriptions/prescriptions.schema");
const pos_schema_1 = require("../pos/pos.schema");
exports.insuranceProviders = (0, pg_core_1.pgTable)('insurance_providers', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => tenants_schema_1.tenants.id).notNull(),
    providerName: (0, pg_core_1.varchar)('provider_name', { length: 255 }).notNull(),
    contactPhone: (0, pg_core_1.varchar)('contact_phone', { length: 50 }),
    email: (0, pg_core_1.varchar)('email', { length: 255 }),
    createdAt: (0, pg_core_1.timestamp)('created_at').defaultNow(),
});
exports.insuranceClaims = (0, pg_core_1.pgTable)('insurance_claims', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => tenants_schema_1.tenants.id).notNull(),
    providerId: (0, pg_core_1.integer)('provider_id').references(() => exports.insuranceProviders.id).notNull(),
    patientId: (0, pg_core_1.integer)('patient_id').references(() => prescriptions_schema_1.patients.id).notNull(),
    saleId: (0, pg_core_1.integer)('sale_id').references(() => pos_schema_1.sales.id),
    policyNumber: (0, pg_core_1.varchar)('policy_number', { length: 100 }).notNull(),
    claimAmount: (0, pg_core_1.decimal)('claim_amount', { precision: 12, scale: 2 }).notNull(),
    status: (0, pg_core_1.varchar)('status', { length: 50 }).default('pending'),
    createdAt: (0, pg_core_1.timestamp)('created_at').defaultNow(),
});
