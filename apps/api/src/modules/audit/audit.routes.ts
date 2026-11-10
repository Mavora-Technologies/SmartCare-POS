import { Router, Request, Response } from 'express';
// FIXED IMPORT PATH: Points to the consolidated config/db.ts
import { db } from '../../config/db'; 
import * as schema from '../../db/schema';
import { desc, eq, sql } from 'drizzle-orm';

const router = Router();

router.get('/', async (req: Request, res: Response) => {
  try {
    // SECURE: Use verified token tenantId from req.user or fallback to safe rejection
    const tenantId = Number((req as any).user?.tenantId || (req as any).tenantId);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized tenant context' });
    }

    try {
      const logs = await db.select()
        .from(schema.auditLogs)
        .where(eq(schema.auditLogs.tenantId, tenantId))
        .orderBy(desc(schema.auditLogs.createdAt))
        .limit(100);
      return res.json(logs);
    } catch (e) {
      const result = await db.execute(sql`SELECT * FROM audit_logs WHERE tenant_id = ${tenantId} ORDER BY created_at DESC LIMIT 100`);
      return res.json((result as any).rows || result);
    }
  } catch (error) {
    console.error('Audit database error:', error);
    return res.json([]);
  }
});

router.post('/', async (req: Request, res: Response) => {
  try {
    const tenantId = Number((req as any).user?.tenantId || (req as any).tenantId);
    const userId = Number((req as any).user?.userId || 1);
    const branchId = Number((req as any).user?.branchId || 1);

    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized tenant context' });
    }

    const { action, recordType, recordId } = req.body;

    const finalAction = action || 'CREATE';
    const finalRecordType = recordType || 'MEDICINE';
    const finalRecordId = Number(recordId) || 1;

    await db.insert(schema.auditLogs).values({
      tenantId: tenantId,
      branchId: branchId,
      userId: userId,
      action: finalAction,
      recordType: finalRecordType,
      recordId: finalRecordId,
    });

    return res.status(201).json({ success: true, message: 'Audit log recorded' });
  } catch (error: any) {
    console.error('Insert audit log error:', error);
    return res.status(500).json({ error: error.message || 'Failed to create audit log' });
  }
});

export default router;