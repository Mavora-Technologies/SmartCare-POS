import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq } from 'drizzle-orm';

export async function getProviders(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const data = await db.select().from(schema.insuranceProviders).where(eq(schema.insuranceProviders.tenantId, tenantId));
    return res.status(200).json(data);
  } catch (error) {
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}

export async function createProvider(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const payload = { ...req.body, tenantId };
    const newProvider = await db.insert(schema.insuranceProviders).values(payload).returning();
    return res.status(201).json(newProvider[0]);
  } catch (error) {
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}