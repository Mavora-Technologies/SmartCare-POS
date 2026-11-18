import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc } from 'drizzle-orm';

export async function getBatches(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized tenant context' });
    }

    // Safely query ONLY the fields that actually exist in your schema.ts
    const batchesData = await db.select({
      id: schema.medicineBatches.id,
      batchNumber: schema.medicineBatches.batchNumber,
      expiryDate: schema.medicineBatches.expiryDate,
      currentQuantity: schema.medicineBatches.currentQuantity,
      initialQuantity: schema.medicineBatches.initialQuantity,
      isQuarantined: schema.medicineBatches.isQuarantined,
      
      medicineName: schema.medicines.medicineName, 
      sku: schema.medicines.sku,
    })
    .from(schema.medicineBatches)
    .leftJoin(schema.medicines, eq(schema.medicineBatches.medicineId, schema.medicines.id))
    .where(eq(schema.medicineBatches.tenantId, tenantId))
    .orderBy(desc(schema.medicineBatches.receivedDate)); // Using receivedDate as defined in your schema

    return res.status(200).json(batchesData);
  } catch (error: any) {
    console.error('Failed to fetch batches:', error.message);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}