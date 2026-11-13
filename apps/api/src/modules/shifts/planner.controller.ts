import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc, and } from 'drizzle-orm';
import { recordAuditLog } from '../../utils/audit.logger';

export async function getSchedules(req: Request, res: Response) {
  try {
    const tenantId = req.body.tenantId;
    const branchId = req.body.branchId;

    // Fetch schedules fully joined with real employee names
    const schedules = await db.select({
      id: schema.shiftSchedules.id,
      employeeId: schema.shiftSchedules.employeeId,
      shiftDate: schema.shiftSchedules.shiftDate,
      startTime: schema.shiftSchedules.startTime,
      endTime: schema.shiftSchedules.endTime,
      status: schema.shiftSchedules.status,
      notes: schema.shiftSchedules.notes,
      firstName: schema.employees.firstName,
      lastName: schema.employees.lastName,
      jobTitle: schema.employees.jobTitle,
    })
    .from(schema.shiftSchedules)
    .innerJoin(schema.employees, eq(schema.shiftSchedules.employeeId, schema.employees.id))
    .where(and(eq(schema.shiftSchedules.tenantId, tenantId), eq(schema.shiftSchedules.branchId, branchId)))
    .orderBy(desc(schema.shiftSchedules.shiftDate));

    return res.json({ schedules });
  } catch (error) {
    console.error('FETCH SCHEDULES ERROR:', error);
    return res.status(500).json({ error: 'Failed to fetch shift schedules.' });
  }
}

export async function createSchedule(req: Request, res: Response) {
  try {
    const { tenantId, branchId, userId, employeeId, shiftDate, startTime, endTime, notes } = req.body;

    const [newSchedule] = await db.insert(schema.shiftSchedules).values({
      tenantId, branchId, employeeId, 
      shiftDate, 
      startTime: new Date(startTime), 
      endTime: new Date(endTime), 
      notes
    }).returning();

    await recordAuditLog({
      tenantId, branchId, userId,
      action: 'CREATE', recordType: 'SHIFT_SCHEDULE', recordId: newSchedule.id,
      details: { shiftDate }
    } as any);

    return res.status(201).json({ success: true, schedule: newSchedule });
  } catch (error) {
    console.error('CREATE SCHEDULE ERROR:', error);
    return res.status(500).json({ error: 'Failed to create shift schedule.' });
  }
}

export async function deleteSchedule(req: Request, res: Response) {
  try {
    const { id } = req.params;
    const { tenantId, branchId, userId } = req.body;

    await db.delete(schema.shiftSchedules).where(and(eq(schema.shiftSchedules.id, Number(id)), eq(schema.shiftSchedules.tenantId, tenantId)));

    await recordAuditLog({
      tenantId, branchId, userId,
      action: 'DELETE', recordType: 'SHIFT_SCHEDULE', recordId: Number(id),
      details: { message: 'Shift schedule removed' }
    } as any);

    return res.json({ success: true });
  } catch (error) {
    console.error('DELETE SCHEDULE ERROR:', error);
    return res.status(500).json({ error: 'Failed to delete schedule.' });
  }
}