import { pgTable, serial, varchar, timestamp, integer } from 'drizzle-orm/pg-core';
// Import tenants and branches from your centralized schema file
// Adjust '../../db/schema' to match your actual schema file location if it differs
import { tenants, branches } from '../../db/schema'; 

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').references(() => tenants.id).notNull(),
  branchId: integer('branch_id').references(() => branches.id),
  name: varchar('name', { length: 255 }).notNull(),
  email: varchar('email', { length: 255 }).unique().notNull(),
  passwordHash: varchar('password_hash', { length: 255 }).notNull(),
  role: varchar('role', { length: 50 }).notNull().default('cashier'),
  createdAt: timestamp('created_at').defaultNow(),
});