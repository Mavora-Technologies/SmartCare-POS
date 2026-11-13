import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq } from 'drizzle-orm';

export async function getPrescribers(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || Number(req.headers['x-tenant-id']) || 1;
    const data = await db.select().from(schema.prescribers).where(eq(schema.prescribers.tenantId, tenantId));
    return res.json(data);
  } catch (error: any) {
    console.error('PRESCRIBERS FETCH ERROR:', error);
    return res.status(500).json({ error: error.message });
  }
}