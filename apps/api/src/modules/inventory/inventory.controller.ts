import { Request, Response } from 'express';
import { db } from '../../config/db';
import { medicineBatches } from './inventory.schema';
import { eq, and } from 'drizzle-orm';

export async function getBatches(req: Request, res: Response) {
  try {
    const tenantId = Number(req.headers['x-tenant-id']) || 1;
    const data = await db.select()
      .from(medicineBatches)
      .where(eq(medicineBatches.tenantId, tenantId));

    return res.status(200).json(data);
  } catch (error) {
    console.error('Get batches error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}

export async function createBatch(req: Request, res: Response) {
  try {
    const body = req.body;
    
    const payload = {
      tenantId: Number(body.tenantId || req.headers['x-tenant-id'] || 1),
      branchId: Number(body.branchId || 1),
      medicineId: Number(body.medicineId),
      batchNumber: body.batchNumber,
      supplierId: body.supplierId ? Number(body.supplierId) : null,
      expiryDate: body.expiryDate,
      initialQuantity: Number(body.initialQuantity || body.quantityReceived || 0),
      currentQuantity: Number(body.currentQuantity || body.quantityReceived || 0),
      isQuarantined: Boolean(body.isQuarantined || false),
    };

    const newBatch = await db.insert(medicineBatches).values(payload).returning();
    return res.status(201).json(newBatch[0]);
  } catch (error: any) {
    console.error('Create batch error:', error);
    return res.status(500).json({ error: error.message || 'Internal Server Error' });
  }
}