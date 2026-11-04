import { Request, Response } from 'express';
import { db } from '../../config/db';
import { medicineBatches } from './inventory.schema'; // Restored original local path
import { eq, and } from 'drizzle-orm';

export async function getBatches(req: Request, res: Response) {
  try {
    const { tenantId, branchId } = req.body;

    const data = await db.select()
      .from(medicineBatches)
      .where(
        and(
          eq(medicineBatches.tenantId, tenantId),
          eq(medicineBatches.branchId, branchId)
        )
      );

    return res.status(200).json(data);
  } catch (error) {
    console.error('Get batches error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}

export async function createBatch(req: Request, res: Response) {
  try {
    const payload = { ...req.body }; 
    
    const newBatch = await db.insert(medicineBatches).values(payload).returning();
    return res.status(201).json(newBatch[0]);
  } catch (error) {
    console.error('Create batch error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}