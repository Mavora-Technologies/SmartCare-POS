import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc } from 'drizzle-orm';

export async function getPrescriptions(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });

    // 1. Fetch headers and items safely
    const allPrescriptions = await db.select().from(schema.prescriptions)
      .where(eq(schema.prescriptions.tenantId, tenantId))
      .orderBy(desc(schema.prescriptions.createdAt));

    const allItems = await db.select().from(schema.prescriptionItems);

    // 2. Stitch items to their parent prescriptions in-memory to prevent complex JOIN crashes
    const enrichedPrescriptions = allPrescriptions.map((rx: any) => {
      const items = allItems.filter((item: any) => item.prescriptionId === rx.id);
      return {
        ...rx,
        items
      };
    });

    return res.json(enrichedPrescriptions);
  } catch (error: any) {
    console.error('PRESCRIPTIONS FETCH ERROR:', error);
    return res.status(500).json({ error: `Backend crash: ${error.message}` });
  }
}

export async function dispensePrescription(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });

    const { id } = req.params;

    // Update status to DISPENSED
    await db.update(schema.prescriptions)
      .set({ status: 'DISPENSED' } as any)
      .where(eq(schema.prescriptions.id, Number(id)));

    return res.json({ success: true, status: 'DISPENSED' });
  } catch (error: any) {
    console.error('PRESCRIPTION DISPENSE ERROR:', error);
    return res.status(500).json({ error: `Backend crash: ${error.message}` });
  }
}