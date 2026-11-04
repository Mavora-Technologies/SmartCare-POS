"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.medicineBatches = void 0;
const pg_core_1 = require("drizzle-orm/pg-core");
exports.medicineBatches = (0, pg_core_1.pgTable)('medicine_batches', {
    id: (0, pg_core_1.serial)('id').primaryKey(),
    tenantId: (0, pg_core_1.integer)('tenant_id').notNull(),
    branchId: (0, pg_core_1.integer)('branch_id').notNull(), // <-- ADD THIS LINE
    medicineId: (0, pg_core_1.integer)('medicine_id').notNull(),
    batchNumber: (0, pg_core_1.varchar)('batch_number', { length: 100 }).notNull(),
    supplierId: (0, pg_core_1.integer)('supplier_id'),
    manufacturingDate: (0, pg_core_1.date)('manufacturing_date'),
    expiryDate: (0, pg_core_1.date)('expiry_date').notNull(),
    receivedDate: (0, pg_core_1.timestamp)('received_date').defaultNow(),
    initialQuantity: (0, pg_core_1.integer)('initial_quantity').notNull(),
    currentQuantity: (0, pg_core_1.integer)('current_quantity').notNull(),
    isQuarantined: (0, pg_core_1.boolean)('is_quarantined').default(false),
    createdAt: (0, pg_core_1.timestamp)('created_at').defaultNow(),
});
