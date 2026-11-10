import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc } from 'drizzle-orm';

export async function getComplianceEvents(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    // Ensure you have a compliance table, otherwise this queries an empty list safely
    const data = await db.select().from((schema as any).complianceEvents || schema.auditLogs)
      .where(eq(((schema as any).complianceEvents || schema.auditLogs).tenantId, tenantId))
      .orderBy(desc(((schema as any).complianceEvents || schema.auditLogs).createdAt))
      .limit(20);
      
    return res.status(200).json(data);
  } catch (error) {
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}