import { Router, Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, and, desc } from 'drizzle-orm';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

    const tenantShifts = await db.select()
      .from(schema.cashierShifts)
      .where(eq(schema.cashierShifts.tenantId, tenantId))
      .orderBy(desc(schema.cashierShifts.openedAt));
      
    return res.json(tenantShifts);
  } catch (error) {
    console.error('Error fetching shifts:', error);
    return res.status(500).json({ error: 'Failed to fetch shifts' });
  }
});

router.post('/start', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    const userId = req.user?.userId;
    const branchId = req.user?.branchId || 1;
    const { openingCash } = req.body;

    if (!tenantId || !userId) return res.status(401).json({ error: 'Unauthorized context' });

    const existingShift = await db.select().from(schema.cashierShifts)
      .where(and(eq(schema.cashierShifts.tenantId, tenantId), eq(schema.cashierShifts.cashierId, userId), eq(schema.cashierShifts.status, 'open')));

    if (existingShift.length > 0) {
      return res.status(403).json({ error: 'Security Alert: You have an active shift. Close it before starting a new one.' });
    }

    const [newShift] = await db.insert(schema.cashierShifts).values({
      tenantId,
      branchId,
      cashierId: userId,
      openingCashBalance: openingCash.toString(),
      status: 'open'
    }).returning();

    return res.status(201).json(newShift);
  } catch (error) {
    console.error('Error starting shift:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;