import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq } from 'drizzle-orm';

export async function getSuppliers(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const data = await db.select().from(schema.suppliers).where(eq(schema.suppliers.tenantId, tenantId));
    return res.status(200).json(data);
  } catch (error) {
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}

export async function createSupplier(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const payload = { ...req.body, tenantId };
    const newSupplier = await db.insert(schema.suppliers).values(payload).returning();
    return res.status(201).json(newSupplier[0]);
  } catch (error) {
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}