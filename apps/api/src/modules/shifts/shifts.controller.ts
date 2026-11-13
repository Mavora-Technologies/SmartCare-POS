import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, and, desc } from 'drizzle-orm';

export async function getShifts(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || req.body?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

    const data = await db.select({
      id: schema.cashierShifts.id,
      cashierId: schema.cashierShifts.cashierId,
      firstName: schema.users.firstName,
      lastName: schema.users.lastName,
      branchId: schema.cashierShifts.branchId,
      openedAt: schema.cashierShifts.openedAt,
      closedAt: schema.cashierShifts.closedAt,
      status: schema.cashierShifts.status,
      openingCashBalance: schema.cashierShifts.openingCashBalance,
      actualCashAmount: schema.cashierShifts.actualCashAmount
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
    const tenantId = req.user?.tenantId || req.body?.tenantId;
    const cashierId = req.body.userId || req.user?.userId; 
    const branchId = req.body.branchId || req.user?.branchId || 1;
    // Extract terminalId from enterprise context body
    const terminalId = req.body.terminalId || 1; 

    if (!tenantId || !cashierId) return res.status(401).json({ error: 'Unauthorized context' });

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

    const openingFloat = req.body.openingCash !== undefined ? String(req.body.openingCash) : '0.00';

    const [newShift] = await db.insert(schema.cashierShifts).values({
      tenantId,
      branchId,
      terminalId: Number(terminalId), // Map the missing required column
      cashierId,
      openingCashBalance: openingFloat,
      status: 'open'
    }).returning();

    return res.status(201).json(newShift);
  } catch (error) {
    console.error('Start shift error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}

export async function endShift(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || req.body?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

    // Explicitly coerce req.params.id to a string to satisfy TypeScript parameter expectations
    const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const shiftId = parseInt(String(rawId), 10);
    
    if (isNaN(shiftId)) {
      return res.status(400).json({ error: 'Invalid shift ID provided' });
    }

    const { actualCash } = req.body;

    const updatedShift = await db.update(schema.cashierShifts)
      .set({
        closedAt: new Date(),
        actualCashAmount: actualCash !== undefined ? String(actualCash) : '0.00',
        status: 'closed'
      })
      .where(and(eq(schema.cashierShifts.id, shiftId), eq(schema.cashierShifts.tenantId, tenantId)))
      .returning();

    if (!updatedShift || updatedShift.length === 0) {
      return res.status(404).json({ error: 'Active shift not found' });
    }

    return res.status(200).json(updatedShift[0]);
  } catch (error) {
    console.error('End shift error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}