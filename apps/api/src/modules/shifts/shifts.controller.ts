import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, and } from 'drizzle-orm';

export async function getShifts(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

    const data = await db.select().from(schema.cashierShifts).where(eq(schema.cashierShifts.tenantId, tenantId));
    return res.status(200).json(data);
  } catch (error) {
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}

export async function startShift(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

    const payload = { ...req.body, tenantId, cashierId: req.user?.userId || 1 };
    const newShift = await db.insert(schema.cashierShifts).values(payload).returning();
    return res.status(201).json(newShift[0]);
  } catch (error) {
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}

export async function endShift(req: Request<{ id: string }>, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

    const shiftId = parseInt(req.params.id);
    const { actualCash } = req.body;

    const updatedShift = await db.update(schema.cashierShifts)
      .set({
        closedAt: new Date(),
        actualCashAmount: actualCash ? actualCash.toString() : "0",
        status: 'closed'
      })
      .where(and(eq(schema.cashierShifts.id, shiftId), eq(schema.cashierShifts.tenantId, tenantId)))
      .returning();

    return res.status(200).json(updatedShift[0]);
  } catch (error) {
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}