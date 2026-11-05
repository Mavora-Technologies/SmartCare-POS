import * as path from 'path';
import * as dotenv from 'dotenv';

// Explicitly load .env from the apps/api directory or root
dotenv.config({ path: path.resolve(__dirname, '../.env') });
// If your .env is in the project root instead, use: dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import { db } from '../src/config/db';
import { users } from '../src/modules/auth/auth.schema';
import { eq } from 'drizzle-orm';
import bcrypt from 'bcrypt';

async function seedAdmin() {
  const email = 'admin@smartcare.co.ke';
  const plainPassword = 'Password123!';
  const saltRounds = 10;
  const passwordHash = await bcrypt.hash(plainPassword, saltRounds);

  console.log('Checking for existing administrator account...');
  const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);

  if (existing.length > 0) {
    console.log('Admin account found. Updating password hash and details...');
    await db.update(users)
      .set({
        passwordHash,
        role: 'admin',
        firstName: 'System',
        lastName: 'Admin'
      })
      .where(eq(users.email, email));
    console.log(`Successfully updated credentials for ${email}`);
  } else {
    console.log('Admin account not found. Creating new admin user...');
    await db.insert(users).values({
      firstName: 'System',
      lastName: 'Admin',
      email,
      passwordHash,
      role: 'admin'
    });
    console.log(`Successfully created admin account: ${email} with password: ${plainPassword}`);
  }
  process.exit(0);
}

seedAdmin().catch((err) => {
  console.error('Failed to seed admin user:', err);
  process.exit(1);
});