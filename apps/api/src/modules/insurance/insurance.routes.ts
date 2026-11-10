import { Router, Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc } from 'drizzle-orm';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const providers = await db.select()
      .from(schema.insuranceProviders)
      .where(eq(schema.insuranceProviders.tenantId, tenantId))
      .orderBy(desc(schema.insuranceProviders.providerName));

    return res.json(providers);
  } catch (error) {
    console.error('Error fetching insurance providers:', error);
    return res.status(500).json({ error: 'Failed to fetch insurance providers' });
  }
});

export default router;