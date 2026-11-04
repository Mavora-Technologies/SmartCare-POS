"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.prescriptionItems = exports.prescriptions = exports.patients = void 0;
const pg_core_1 = require("drizzle-orm/pg-core");
const tenants_schema_1 = require("../tenants/tenants.schema");
const medicines_schema_1 = require("../medicines/medicines.schema");
exports.patients = (0, pg_core_1.pgTable)('patients', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => tenants_schema_1.tenants.id).notNull(),
    patientIdentifier: (0, pg_core_1.varchar)('patient_identifier', { length: 100 }),
    firstName: (0, pg_core_1.varchar)('first_name', { length: 255 }).notNull(),
    lastName: (0, pg_core_1.varchar)('last_name', { length: 255 }).notNull(),
    contactNumber: (0, pg_core_1.varchar)('contact_number', { length: 50 }),
    createdAt: (0, pg_core_1.timestamp)('created_at').defaultNow(),
});
exports.prescriptions = (0, pg_core_1.pgTable)('prescriptions', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => tenants_schema_1.tenants.id).notNull(),
    patientId: (0, pg_core_1.integer)('patient_id').references(() => exports.patients.id).notNull(),
    prescriberName: (0, pg_core_1.varchar)('prescriber_name', { length: 255 }),
    facility: (0, pg_core_1.varchar)('facility', { length: 255 }),
    status: (0, pg_core_1.varchar)('status', { length: 50 }).default('pending_verification'),
    createdAt: (0, pg_core_1.timestamp)('created_at').defaultNow(),
});
exports.prescriptionItems = (0, pg_core_1.pgTable)('prescription_items', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    prescriptionId: (0, pg_core_1.integer)('prescription_id').references(() => exports.prescriptions.id).notNull(),
    medicineId: (0, pg_core_1.integer)('medicine_id').references(() => medicines_schema_1.medicines.id).notNull(),
    prescribedQuantity: (0, pg_core_1.integer)('prescribed_quantity').notNull(),
    directions: (0, pg_core_1.text)('directions'),
});
