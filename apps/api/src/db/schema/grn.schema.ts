import { pgTable, serial, integer, varchar, timestamp } from 'drizzle-orm/pg-core';

export const goodsReceivedNotes = pgTable('goods_received_notes', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').notNull(),
  supplierId: integer('supplier_id').notNull(),
  purchaseOrderId: integer('purchase_order_id').notNull(),
  grnNumber: varchar('grn_number', { length: 100 }).notNull(),
  status: varchar('status', { length: 50 }).default('RECEIVED').notNull(),
  receivedBy: integer('received_by'), // Connects to users table
  receivedDate: timestamp('received_date').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});