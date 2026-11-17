import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sql } from 'drizzle-orm';

export async function getComplianceEvents(req: Request, res: Response) {
  try {
    // STRICT ZERO-TRUST: Extract exclusively from verified JWT payload
    const userPayload = req.user as any;
    const tenantId = userPayload?.tenantId || userPayload?.tenant_id;
    
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized: Enterprise context missing from secure token' });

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