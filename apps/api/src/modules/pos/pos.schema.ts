import { pgTable, serial, varchar, timestamp, decimal, integer } from 'drizzle-orm/pg-core';

export const sales = pgTable('sales', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').notNull(),
  branchId: integer('branch_id').notNull(),
  terminalId: integer('terminal_id').notNull(),
  cashierId: integer('cashier_id').notNull(),
  receiptNumber: varchar('receipt_number', { length: 100 }).notNull().unique(),
  subtotal: decimal('subtotal', { precision: 10, scale: 2 }).notNull(),
  discount: decimal('discount', { precision: 10, scale: 2 }).default('0.00'),
  tax: decimal('tax', { precision: 10, scale: 2 }).default('0.00'),
  total: decimal('total', { precision: 10, scale: 2 }).notNull(),
  paymentStatus: varchar('payment_status', { length: 50 }).default('pending'),
  createdAt: timestamp('created_at').defaultNow(),
});

// ADD THIS BLOCK BELOW `sales`
export const saleItems = pgTable('sale_items', {
  id: serial('id').primaryKey(),
  saleId: integer('sale_id').notNull(), // Removed .references() to avoid cross-file circular dependency issues for now
  medicineId: integer('medicine_id').notNull(),
  batchId: integer('batch_id').notNull(),
  quantity: integer('quantity').notNull(),
  unitSellingPrice: decimal('unit_selling_price', { precision: 10, scale: 2 }).notNull(),
  subtotal: decimal('subtotal', { precision: 10, scale: 2 }).notNull(),
});