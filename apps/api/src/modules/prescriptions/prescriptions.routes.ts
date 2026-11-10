import { Router, Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, and, desc } from 'drizzle-orm';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const tenantPrescriptions = await db.select()
      .from(schema.prescriptions)
      .where(eq(schema.prescriptions.tenantId, tenantId))
      .orderBy(desc(schema.prescriptions.createdAt));

    return res.json(tenantPrescriptions);
  } catch (error) {
    console.error('Error fetching prescriptions:', error);
    return res.status(500).json({ error: 'Failed to fetch prescriptions' });
  }
});

router.post('/', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const branchId = req.user?.branchId || 1;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

    const { patientId, notes } = req.body;

    const [newRx] = await db.insert(schema.prescriptions).values({
      tenantId,
      branchId,
      patientId: patientId || 1, // Requires real patient ID from DB in production
      notes: notes || '',
      verificationStatus: 'pending',
      dispensingStatus: 'pending'
    }).returning();

    return res.status(201).json(newRx);
  } catch (error) {
    console.error('Error creating prescription:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/:id/dispense', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    // FIXED: Explicitly cast req.params.id as string and define base 10 for parseInt
    const rxId = parseInt(req.params.id as string, 10);

    const [updatedRx] = await db.update(schema.prescriptions)
      .set({ dispensingStatus: 'dispensed' })
      .where(and(eq(schema.prescriptions.id, rxId), eq(schema.prescriptions.tenantId, tenantId)))
      .returning();

    if (!updatedRx) return res.status(404).json({ error: 'Prescription not found.' });

    return res.json(updatedRx);
  } catch (error) {
    console.error('Error dispensing prescription:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;