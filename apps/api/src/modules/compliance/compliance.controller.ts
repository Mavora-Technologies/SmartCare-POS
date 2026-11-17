import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';

export async function getComplianceEvents(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || Number(req.headers['x-tenant-id']);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized: Enterprise context missing' });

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