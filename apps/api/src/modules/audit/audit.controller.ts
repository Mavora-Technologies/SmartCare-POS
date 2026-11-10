import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc } from 'drizzle-orm';

export async function getAuditLogs(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const data = await db.select().from(schema.auditLogs)
      .where(eq(schema.auditLogs.tenantId, tenantId))
      .orderBy(desc(schema.auditLogs.createdAt));
      
    return res.status(200).json(data);
  } catch (error) {
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}