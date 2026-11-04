"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.medicines = void 0;
const pg_core_1 = require("drizzle-orm/pg-core");
const tenants_schema_1 = require("../tenants/tenants.schema");
exports.medicines = (0, pg_core_1.pgTable)('medicines', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').references(() => tenants_schema_1.tenants.id).notNull(),
    medicineName: (0, pg_core_1.varchar)('medicine_name', { length: 255 }).notNull(),
    brandName: (0, pg_core_1.varchar)('brand_name', { length: 255 }),
    genericName: (0, pg_core_1.varchar)('generic_name', { length: 255 }),
    sku: (0, pg_core_1.varchar)('sku', { length: 100 }),
    barcode: (0, pg_core_1.varchar)('barcode', { length: 100 }),
    category: (0, pg_core_1.varchar)('category', { length: 100 }),
    dosageForm: (0, pg_core_1.varchar)('dosage_form', { length: 100 }),
    strength: (0, pg_core_1.varchar)('strength', { length: 100 }),
    packSize: (0, pg_core_1.integer)('pack_size'),
    unitOfMeasure: (0, pg_core_1.varchar)('unit_of_measure', { length: 50 }),
    manufacturer: (0, pg_core_1.varchar)('manufacturer', { length: 255 }),
    status: (0, pg_core_1.varchar)('status', { length: 50 }).default('ACTIVE').notNull(),
    isActive: (0, pg_core_1.boolean)('is_active').default(true),
    createdAt: (0, pg_core_1.timestamp)('created_at').defaultNow(),
    updatedAt: (0, pg_core_1.timestamp)('updated_at').defaultNow(),
});
