import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, and, desc } from 'drizzle-orm';

export async function getShifts(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

    // Join with users table so we can get the cashier's real name dynamically
    const data = await db.select({
      id: schema.cashierShifts.id,
      cashierId: schema.cashierShifts.cashierId,
      firstName: schema.users.firstName,
      lastName: schema.users.lastName,
      branchId: schema.cashierShifts.branchId,
      openedAt: schema.cashierShifts.openedAt,
      closedAt: schema.cashierShifts.closedAt,
      status: schema.cashierShifts.status,
      openingCashBalance: schema.cashierShifts.openingCashBalance
    })
    .from(schema.cashierShifts)
    .leftJoin(schema.users, eq(schema.cashierShifts.cashierId, schema.users.id))
    .where(eq(schema.cashierShifts.tenantId, tenantId))
    .orderBy(desc(schema.cashierShifts.openedAt));

    return res.status(200).json(data);
  } catch (error) {
    console.error('Fetch shifts error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}

export async function startShift(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    // Default to the logged in user if they don't explicitly pass a userId (e.g. self clock-in)
    const cashierId = req.body.userId || req.user?.userId; 
    const branchId = req.body.branchId || req.user?.branchId || 1;

    if (!tenantId || !cashierId) return res.status(401).json({ error: 'Unauthorized context' });

    // Ensure the cashier doesn't already have an open shift
    const existingShift = await db.select().from(schema.cashierShifts)
      .where(
        and(
          eq(schema.cashierShifts.tenantId, tenantId), 
          eq(schema.cashierShifts.cashierId, cashierId), 
          eq(schema.cashierShifts.status, 'open')
        )
      );

    if (existingShift.length > 0) {
      return res.status(403).json({ error: 'Security Alert: This employee already has an active shift.' });
    }

    const [newShift] = await db.insert(schema.cashierShifts).values({
      tenantId,
      branchId,
      cashierId,
      openingCashBalance: req.body.openingCash || '0.00',
      status: 'open'
    }).returning();

    return res.status(201).json(newShift);
  } catch (error) {
    console.error('Start shift error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}