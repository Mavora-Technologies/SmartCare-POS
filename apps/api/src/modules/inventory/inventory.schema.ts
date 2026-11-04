import { pgTable, serial, varchar, timestamp, boolean, integer, date } from 'drizzle-orm/pg-core';

export const medicineBatches = pgTable('medicine_batches', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').notNull(),
  branchId: integer('branch_id').notNull(), // <-- ADD THIS LINE
  medicineId: integer('medicine_id').notNull(),
  batchNumber: varchar('batch_number', { length: 100 }).notNull(),
  supplierId: integer('supplier_id'),
  manufacturingDate: date('manufacturing_date'),
  expiryDate: date('expiry_date').notNull(),
  receivedDate: timestamp('received_date').defaultNow(),
  initialQuantity: integer('initial_quantity').notNull(),
  currentQuantity: integer('current_quantity').notNull(),
  isQuarantined: boolean('is_quarantined').default(false),
  createdAt: timestamp('created_at').defaultNow(),
});