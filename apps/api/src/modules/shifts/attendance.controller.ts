import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc, and } from 'drizzle-orm';
import { recordAuditLog } from '../../utils/audit.logger';

export async function getAttendanceLogs(req: Request, res: Response) {
  try {
    const { tenantId, branchId } = req.body;
    
    const logs = await db.select({
      id: schema.attendanceLogs.id,
      clockInTime: schema.attendanceLogs.clockInTime,
      clockOutTime: schema.attendanceLogs.clockOutTime,
      isLate: schema.attendanceLogs.isLate,
      isEarlyLeave: schema.attendanceLogs.isEarlyLeave,
      firstName: schema.employees.firstName,
      lastName: schema.employees.lastName,
      jobTitle: schema.employees.jobTitle,
      employeeIdentifier: schema.employees.employeeIdentifier
    })
    .from(schema.attendanceLogs)
    .innerJoin(schema.employees, eq(schema.attendanceLogs.employeeId, schema.employees.id))
    .where(and(eq(schema.attendanceLogs.tenantId, tenantId), eq(schema.attendanceLogs.branchId, branchId)))
    .orderBy(desc(schema.attendanceLogs.clockInTime));

    return res.json({ logs });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch attendance logs' });
  }
}

export async function clockIn(req: Request, res: Response) {
  try {
    const { tenantId, branchId, userId, employeeId, isLate } = req.body;
    
    const [log] = await db.insert(schema.attendanceLogs).values({
      tenantId, branchId, employeeId,
      clockInTime: new Date(),
      isLate: isLate || false
    }).returning();

    await recordAuditLog({
      tenantId, branchId, userId, action: 'CREATE', recordType: 'ATTENDANCE_LOG', recordId: log.id, details: { event: 'Clock-In' }
    } as any);

    return res.status(201).json({ success: true, log });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to clock in' });
  }
}

export async function clockOut(req: Request, res: Response) {
  try {
    const { tenantId, branchId, userId, isEarlyLeave } = req.body;
    const { id } = req.params;

    const [log] = await db.update(schema.attendanceLogs)
      .set({ clockOutTime: new Date(), isEarlyLeave: isEarlyLeave || false })
      .where(and(eq(schema.attendanceLogs.id, Number(id)), eq(schema.attendanceLogs.tenantId, tenantId)))
      .returning();

    await recordAuditLog({
      tenantId, branchId, userId, action: 'UPDATE', recordType: 'ATTENDANCE_LOG', recordId: log.id, details: { event: 'Clock-Out' }
    } as any);

    return res.json({ success: true, log });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to clock out' });
  }
}