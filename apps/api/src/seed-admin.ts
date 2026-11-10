import { db } from './config/db'; 
import { users, tenants, branches } from './db/schema'; 
import { eq } from 'drizzle-orm';
import bcrypt from 'bcrypt';

async function seedAdmin() {
  try {
    // 1. Ensure a default tenant exists
    const existingTenants = await db.select().from(tenants).limit(1);
    let currentTenantId = 1;
    
    if (existingTenants.length === 0) {
       const newTenant = await db.insert(tenants).values({
         tradingName: 'SmartCare Main Branch',
         isActive: true
       }).returning();
       currentTenantId = newTenant[0].id;
       console.log('✅ Created default tenant.');
    } else {
       currentTenantId = existingTenants[0].id;
    }

    // 2. Ensure a default branch exists
    const existingBranches = await db.select().from(branches).limit(1);
    let currentBranchId = 1;

    if (existingBranches.length === 0) {
       const newBranch = await db.insert(branches).values({
         tenantId: currentTenantId,
         branchName: 'Main Branch',
         isActive: true
       }).returning();
       currentBranchId = newBranch[0].id;
       console.log('✅ Created default branch.');
    } else {
       currentBranchId = existingBranches[0].id;
    }

    // 3. Hash the secure password
    const plainTextPassword = 'SmartCare@2026!';
    const hashedPassword = await bcrypt.hash(plainTextPassword, 10);
    
    // 4. Upsert admin user matching schema (firstName, lastName, branchId)
    await db.insert(users).values({
      tenantId: currentTenantId,
      branchId: currentBranchId,
      firstName: 'System',
      lastName: 'Admin',
      email: 'admin@smartcare.co.ke',
      passwordHash: hashedPassword,
      role: 'admin'
    })
    .onConflictDoUpdate({
      target: users.email,
      set: {
        passwordHash: hashedPassword,
        firstName: 'System',
        lastName: 'Admin',
        role: 'admin',
        branchId: currentBranchId
      }
    });

    console.log('✅ Admin user successfully seeded/updated!');
    process.exit(0);
  } catch (error) {
    console.error('Seed error:', error);
    process.exit(1);
  }
}

seedAdmin();