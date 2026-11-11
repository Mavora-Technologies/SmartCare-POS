import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq } from 'drizzle-orm';
import bcrypt from 'bcrypt';

export async function getStaff(req: Request, res: Response) {
  try {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized context' });
    
    const tenantId = req.user.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Missing tenant context' });

    // Fetch all staff members belonging ONLY to this tenant
    const staffList = await db.select({
      id: schema.users.id,
      firstName: schema.users.firstName,
      lastName: schema.users.lastName,
      email: schema.users.email,
      role: schema.users.role,
      branchId: schema.users.branchId,
      createdAt: schema.users.createdAt,
    })
    .from(schema.users)
    .where(eq(schema.users.tenantId, tenantId));
      
    return res.status(200).json(staffList);
  } catch (error) {
    console.error('Fetch staff error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}

export async function createStaff(req: Request, res: Response) {
  try {
    // 1. Clear TypeScript's "possibly undefined" error by checking the object directly
    if (!req.user) return res.status(401).json({ error: 'Unauthorized context' });

    const tenantId = req.user.tenantId;
    const adminId = req.user.userId; // Matches your JWT payload type { userId, tenantId, ... }
    
    if (!tenantId || !adminId) return res.status(401).json({ error: 'Invalid user context' });

    // 2. Enforce permissions: Only admins/managers can create staff
    if (req.user.role !== 'admin' && req.user.role !== 'manager') {
      return res.status(403).json({ error: 'Forbidden: Insufficient privileges to create staff' });
    }

    const { firstName, lastName, email, role, password, branchId } = req.body;

    // 3. Check if email already exists globally
    const existingUser = await db.select().from(schema.users).where(eq(schema.users.email, email));
    if (existingUser.length > 0) {
      return res.status(409).json({ error: 'Email is already registered' });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    // 4. Create the new user
    const newUser = await db.insert(schema.users).values({
      tenantId,
      branchId: branchId || req.user.branchId, // Default to creator's branch if none provided
      firstName,
      lastName,
      email,
      passwordHash,
      role: role || 'cashier',
    }).returning();

    // 5. Initial Audit Logging for Staff Creation
    await db.insert(schema.auditLogs).values({
      tenantId,
      branchId: req.user.branchId,
      userId: adminId,
      action: 'CREATE',
      recordType: 'USER',
      recordId: newUser[0].id,
      newValues: { firstName, lastName, email, role },
      reason: 'New staff onboarding via HRM',
    });

    // 6. Remove password hash from response for security
    const { passwordHash: _, ...safeUser } = newUser[0];

    return res.status(201).json(safeUser);
  } catch (error: any) {
    console.error('Create staff error:', error);
    return res.status(500).json({ error: error.message || 'Failed to create staff' });
  }
}