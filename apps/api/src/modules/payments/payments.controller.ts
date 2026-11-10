import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc } from 'drizzle-orm';

export async function getPayments(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const data = await db.select().from(schema.payments)
      .where(eq(schema.payments.saleId, tenantId)) // Note: Needs proper join based on your schema structure
      .orderBy(desc(schema.payments.createdAt));
    return res.status(200).json(data);
  } catch (error) {
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}

export async function processPayment(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const payload = { ...req.body, tenantId };
    const newPayment = await db.insert(schema.payments).values(payload).returning();
    return res.status(201).json(newPayment[0]);
  } catch (error) {
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}