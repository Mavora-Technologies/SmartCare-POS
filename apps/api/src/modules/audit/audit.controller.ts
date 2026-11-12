import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, and, desc } from 'drizzle-orm';

export async function getAuditLogs(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });

    const branchIdRaw = req.headers['x-branch-id'];
    const branchId = branchIdRaw ? Number(branchIdRaw) : null;

    // Filter by tenant and optionally by branch for granular multi-branch auditing
    const logs = await db.select()
      .from(schema.auditLogs)
      .where(
        branchId 
          ? and(eq(schema.auditLogs.tenantId, tenantId), eq(schema.auditLogs.branchId, branchId))
          : eq(schema.auditLogs.tenantId, tenantId)
      )
      .orderBy(desc(schema.auditLogs.createdAt))
      .limit(150);

    return res.json(logs);
  } catch (error: any) {
    console.error('AUDIT FETCH ERROR:', error);
    return res.status(500).json({ error: `Backend crash: ${error.message}` });
  }
}