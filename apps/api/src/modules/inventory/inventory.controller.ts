import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq } from 'drizzle-orm';

export async function getBatches(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const data = await db.select()
      .from(schema.medicineBatches)
      .where(eq(schema.medicineBatches.tenantId, tenantId));

    return res.status(200).json(data);
  } catch (error) {
    console.error('Get batches error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}

export async function createBatch(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    const branchId = req.user?.branchId || 1;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const body = req.body;
    
    const payload = {
      tenantId: tenantId,
      branchId: branchId,
      medicineId: Number(body.medicineId),
      batchNumber: body.batchNumber,
      supplierId: body.supplierId ? Number(body.supplierId) : null,
      expiryDate: body.expiryDate,
      initialQuantity: Number(body.initialQuantity || body.quantityReceived || 0),
      currentQuantity: Number(body.currentQuantity || body.quantityReceived || 0),
      isQuarantined: Boolean(body.isQuarantined || false),
    };

    const newBatch = await db.insert(schema.medicineBatches).values(payload).returning();
    return res.status(201).json(newBatch[0]);
  } catch (error: any) {
    console.error('Create batch error:', error);
    return res.status(500).json({ error: error.message || 'Internal Server Error' });
  }
}