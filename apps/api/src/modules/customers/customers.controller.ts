import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq } from 'drizzle-orm';

export async function getCustomers(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const data = await db.select().from(schema.customers).where(eq(schema.customers.tenantId, tenantId));
    return res.status(200).json(data);
  } catch (error) {
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}

export async function createCustomer(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const payload = { ...req.body, tenantId };
    const newCustomer = await db.insert(schema.customers).values(payload).returning();
    
    return res.status(201).json(newCustomer[0]);
  } catch (error) {
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}