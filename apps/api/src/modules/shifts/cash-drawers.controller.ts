import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc, and } from 'drizzle-orm';

export async function getDrawers(req: Request, res: Response) {
  try {
    const { tenantId, branchId } = req.body;
    const drawers = await db.select({
      id: schema.cashierShifts.id,
      openedAt: schema.cashierShifts.openedAt,
      closedAt: schema.cashierShifts.closedAt,
      openingBalance: schema.cashierShifts.openingCashBalance,
      actualBalance: schema.cashierShifts.actualCashAmount,
      status: schema.cashierShifts.status,
      variance: schema.cashierShifts.variance,
      firstName: schema.users.firstName,
      lastName: schema.users.lastName,
      terminalName: schema.terminals.terminalName
    })
    .from(schema.cashierShifts)
    .innerJoin(schema.users, eq(schema.cashierShifts.cashierId, schema.users.id))
    .innerJoin(schema.terminals, eq(schema.cashierShifts.terminalId, schema.terminals.id))
    .where(and(eq(schema.cashierShifts.tenantId, tenantId), eq(schema.cashierShifts.branchId, branchId)))
    .orderBy(desc(schema.cashierShifts.openedAt));
    
    return res.json({ drawers });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch cash drawers' });
  }
}

export async function openDrawer(req: Request, res: Response) {
  try {
    const { tenantId, branchId, userId, terminalId, openingCashBalance } = req.body;
    const [drawer] = await db.insert(schema.cashierShifts).values({
      tenantId, 
      branchId, 
      cashierId: userId, 
      terminalId: Number(terminalId), 
      openingCashBalance: String(openingCashBalance) // Cast to string for Drizzle decimal
    }).returning();
    
    return res.status(201).json({ success: true, drawer });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to open drawer' });
  }
}

export async function closeDrawer(req: Request, res: Response) {
  try {
    const { tenantId, actualCashAmount, expectedCashAmount, reconciliationNotes } = req.body;
    const { id } = req.params;
    
    const variance = Number(actualCashAmount) - Number(expectedCashAmount);

    const [drawer] = await db.update(schema.cashierShifts).set({
      closedAt: new Date(), 
      status: 'closed', 
      actualCashAmount: String(actualCashAmount), // Cast to string for Drizzle decimal
      expectedCashAmount: String(expectedCashAmount), // Cast to string for Drizzle decimal
      variance: String(variance), // Cast calculated number to string
      reconciliationNotes
    })
    .where(and(eq(schema.cashierShifts.id, Number(id)), eq(schema.cashierShifts.tenantId, tenantId)))
    .returning();
    
    return res.json({ success: true, drawer });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to close drawer' });
  }
}