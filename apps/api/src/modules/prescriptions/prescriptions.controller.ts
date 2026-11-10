import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq } from 'drizzle-orm';

export async function getPrescriptions(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

    const data = await db.select().from(schema.prescriptions).where(eq(schema.prescriptions.tenantId, tenantId));
    return res.status(200).json(data);
  } catch (error) {
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}

export async function createPrescription(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    const branchId = req.user?.branchId || 1;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

    const { patientId, prescriberName, facility, items } = req.body;
    
    const newPrescription = await db.insert(schema.prescriptions).values({
      tenantId,
      branchId,
      patientId,
      prescriberId: 1, // Will require prescriber resolution logic
      notes: facility
    }).returning();
    
    if (items && items.length > 0) {
      const pItemsData = items.map((item: any) => ({
        ...item,
        prescriptionId: newPrescription[0].id
      }));
      await db.insert(schema.prescriptionItems).values(pItemsData);
    }
    
    return res.status(201).json(newPrescription[0]);
  } catch (error) {
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}