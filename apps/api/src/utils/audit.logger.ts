import { db } from '../config/db';
import * as schema from '../db/schema';

interface AuditLogParams {
  tenantId: number;
  branchId?: number;
  userId: number;
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'LOGIN' | 'DISPENSE';
  recordType: string;
  recordId?: number | null;
  details?: Record<string, any>;
}

export async function recordAuditLog({
  tenantId,
  branchId = 1,
  userId,
  action,
  recordType,
  recordId = null,
  details = {}
}: AuditLogParams) {
  try {
    await db.insert(schema.auditLogs).values({
      tenantId,
      branchId,
      userId,
      action,
      recordType,
      recordId,
      details,
      createdAt: new Date()
    } as any);
  } catch (error) {
    console.error('CRITICAL: Failed to record audit log:', error);
  }
}