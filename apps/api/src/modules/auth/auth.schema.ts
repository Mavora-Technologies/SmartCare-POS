import { pgTable, serial, varchar, integer } from 'drizzle-orm/pg-core';
import { tenants } from '../../db/schema'; // Adjust relative path to point to your central schema if necessary

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  tenantId: integer('tenant_id').notNull(),
  name: varchar('name', { length: 255 }).notNull(),
  email: varchar('email', { length: 255 }).unique().notNull(),
  passwordHash: varchar('password_hash', { length: 255 }).notNull(),
  role: varchar('role', { length: 50 }).notNull().default('cashier'),
});