import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq } from 'drizzle-orm';

export async function getBranches(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

    const branchesList = await db.select()
      .from(schema.branches)
      .where(eq(schema.branches.tenantId, tenantId));
      
    return res.status(200).json(branchesList);
  } catch (error) {
    console.error('Fetch branches error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}

export async function createBranch(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

    const { branchName, location, isActive } = req.body;

    const newBranch = await db.insert(schema.branches).values({
      tenantId,
      branchName,
      location,
      isActive: isActive !== undefined ? isActive : true
    }).returning();

    return res.status(201).json(newBranch[0]);
  } catch (error: any) {
    console.error('Create branch error:', error);
    return res.status(500).json({ error: error.message || 'Failed to create branch' });
  }
}