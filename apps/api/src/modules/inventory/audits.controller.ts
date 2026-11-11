import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc } from 'drizzle-orm';

export async function getAudits(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    // Join with users and branches to ensure full multi-user & multi-branch traceability
    const audits = await db.select({
      id: schema.auditLogs.id,
      createdAt: schema.auditLogs.createdAt,
      newValues: schema.auditLogs.newValues,
      firstName: schema.users.firstName,
      lastName: schema.users.lastName,
      branchName: schema.branches.branchName,
    })
    .from(schema.auditLogs)
    .leftJoin(schema.users, eq(schema.auditLogs.userId, schema.users.id))
    .leftJoin(schema.branches, eq(schema.users.branchId, schema.branches.id))
    .where(eq(schema.auditLogs.tenantId, tenantId))
    .orderBy(desc(schema.auditLogs.createdAt))
    .limit(50);

    // Format records dynamically for the frontend
    const formattedAudits = audits.map(log => {
      const details = (log.newValues as any) || {};
      return {
        id: log.id,
        createdAt: log.createdAt,
        branch: log.branchName || 'Main Branch',
        auditor: log.firstName ? `${log.firstName} ${log.lastName || ''}`.trim() : 'System Operator',
        status: details.status || 'APPROVED',
        totalItemsCounted: details.counted || details.totalItemsCounted || 0,
        varianceValue: details.varianceValue || 0,
      };
    });

    return res.json(formattedAudits);
  } catch (error) {
    console.error('Error fetching audit sessions:', error);
    return res.status(500).json({ error: 'Failed to fetch audit logs' });
  }
}