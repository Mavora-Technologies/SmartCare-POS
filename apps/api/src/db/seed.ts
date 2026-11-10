import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as dotenv from 'dotenv';
import * as schema from './schema';
import bcrypt from 'bcrypt';
import { eq } from 'drizzle-orm';

dotenv.config();

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error('DATABASE_URL is missing.');

const client = postgres(connectionString, { ssl: 'require', prepare: false });
const db = drizzle(client, { schema });

async function seedAdmin() {
  console.log('🌱 Seeding default admin user...');

  try {
    // 1. Ensure default tenant exists
    const tenantsList = await db.select().from(schema.tenants).limit(1);
    let tenantId = 1;
    if (tenantsList.length > 0) {
      tenantId = tenantsList[0].id;
    } else {
      const [newTenant] = await db.insert(schema.tenants).values({
        tradingName: 'SmartCare Pharmacy',
        kraPin: 'P051234567Z',
        ppbLicense: 'PPB/2026/001',
        isActive: true,
      }).returning();
      tenantId = newTenant.id;
    }

    // 2. Ensure default branch exists
    const branchesList = await db.select().from(schema.branches).limit(1);
    let branchId = 1;
    if (branchesList.length > 0) {
      branchId = branchesList[0].id;
    } else {
      const [newBranch] = await db.insert(schema.branches).values({
        tenantId,
        branchName: 'Main Branch (Nairobi)',
        location: 'Moi Avenue, CBD',
        isActive: true,
      }).returning();
      branchId = newBranch.id;
    }

    const adminEmail = 'admin@smartcare.co.ke';
    const passwordHash = await bcrypt.hash('Admin12345!', 10);

    const existingUser = await db.select().from(schema.users).where(eq(schema.users.email, adminEmail)).limit(1);

    if (existingUser.length > 0) {
      // FIX: Use firstName and lastName (matches schema exactly) instead of 'name'
      await db.update(schema.users)
        .set({
          firstName: 'System',
          lastName: 'Administrator',
          role: 'admin',
          tenantId,
          branchId,
          passwordHash,
        })
        .where(eq(schema.users.email, adminEmail));
      console.log('✅ Default admin user updated successfully.');
    } else {
      // FIX: Use firstName, lastName, and branchId (matches schema exactly)
      await db.insert(schema.users).values({
        tenantId,
        branchId,
        firstName: 'System',
        lastName: 'Administrator',
        email: adminEmail,
        passwordHash,
        role: 'admin',
      });
      console.log('✅ Default admin user created successfully.');
    }
  } catch (error) {
    console.error('❌ Admin seeding failed:', error);
  } finally {
    process.exit(0);
  }
}

seedAdmin();