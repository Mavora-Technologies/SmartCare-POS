import { pgTable, serial, integer, varchar, decimal, timestamp } from 'drizzle-orm/pg-core';

export const supplierInvoices = pgTable('supplier_invoices', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').notNull(),
  supplierId: integer('supplier_id').notNull(),
  purchaseOrderId: integer('purchase_order_id'), 
  grnId: integer('grn_id'), // NEW: Enforces the blueprint GRN linkage
  invoiceNumber: varchar('invoice_number', { length: 100 }).notNull(),
  invoiceTotal: decimal('invoice_total', { precision: 12, scale: 2 }).notNull(),
  paymentStatus: varchar('payment_status', { length: 50 }).default('PENDING').notNull(),
  dueDate: timestamp('due_date'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});