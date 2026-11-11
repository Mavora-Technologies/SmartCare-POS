// audits.controller.ts
import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc } from 'drizzle-orm';

export async function getAudits(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    // Leveraging audit_logs structured for physical stocktakes
    const audits = await db.select()
      .from(schema.auditLogs)
      .where(eq(schema.auditLogs.tenantId, tenantId))
      .orderBy(desc(schema.auditLogs.createdAt))
      .limit(50);

    return res.json(audits);
  } catch (error) {
    console.error('Error fetching audits:', error);
    return res.status(500).json({ error: 'Failed to fetch audit logs' });
  }
}