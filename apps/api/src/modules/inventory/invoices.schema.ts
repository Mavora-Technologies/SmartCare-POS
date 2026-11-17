import { pgTable, serial, integer, varchar, decimal, text, timestamp } from 'drizzle-orm/pg-core';

export const supplierInvoices = pgTable('supplier_invoices', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').notNull(), // Linked to tenant ID safely without broken file paths
  supplierId: integer('supplier_id').notNull(), // Linked to supplier ID
  invoiceNumber: varchar('invoice_number', { length: 100 }).notNull(),
  totalAmount: decimal('total_amount', { precision: 10, scale: 2 }).notNull(),
  status: varchar('status', { length: 50 }).default('pending').notNull(),
  dueDate: timestamp('due_date'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});