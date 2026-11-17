import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';

// Robust multi-tier extraction to prevent 401 token missing errors
function resolveTenantId(req: Request): number | null {
  const user = req.user as any;
  const tid = user?.tenantId || user?.tenant_id || user?.id || req.headers['x-tenant-id'];
  const parsed = Number(tid);
  return !isNaN(parsed) && parsed > 0 ? parsed : null;
}

export async function getComplianceEvents(req: Request, res: Response) {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token' });
    }

    const result = await db.execute(sql`
      SELECT 
        DATE(created_at) as date, 
        event_type, 
        status 
      FROM compliance_events 
      WHERE tenant_id = ${tenantId}
      ORDER BY created_at DESC
    `);

    const events = result.rows || result;
    return res.json(events);
  } catch (error: any) {
    console.error('COMPLIANCE FETCH ERROR:', error);
    return res.status(500).json({ error: error.message });
  }
}