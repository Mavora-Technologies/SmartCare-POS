import { Router, Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    // Assuming a compliance_events table exists in the future. For now, returning empty array to avoid data hallucination, but keeping route secure.
    const eventsResult = await db.execute(sql`SELECT * FROM audit_logs WHERE tenant_id = ${tenantId} AND record_type = 'COMPLIANCE' ORDER BY created_at DESC LIMIT 10`);
    
    return res.json((eventsResult.rows || eventsResult));
  } catch (error) {
    console.error('Error fetching compliance events:', error);
    return res.json([]);
  }
});

export default router;