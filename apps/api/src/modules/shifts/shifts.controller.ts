import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc } from 'drizzle-orm';

export async function getEmployees(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || Number(req.headers['x-tenant-id']);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });

    const data = await db.select().from(schema.employees).where(eq(schema.employees.tenantId, tenantId));
    return res.json(data);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
}

export async function getRoles(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || Number(req.headers['x-tenant-id']);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });

    const data = await db.select().from(schema.roles).where(eq(schema.roles.tenantId, tenantId));
    return res.json(data);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
}

export async function getShiftSchedules(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || Number(req.headers['x-tenant-id']);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });

    const data = await db.select().from(schema.shiftSchedules).where(eq(schema.shiftSchedules.tenantId, tenantId));
    return res.json(data);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
}

export async function getAttendanceLogs(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || Number(req.headers['x-tenant-id']);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });

    const data = await db.select().from(schema.attendanceLogs).where(eq(schema.attendanceLogs.tenantId, tenantId));
    return res.json(data);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
}

export async function getShiftHandovers(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || Number(req.headers['x-tenant-id']);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });

    const data = await db.select().from(schema.shiftHandovers).where(eq(schema.shiftHandovers.tenantId, tenantId));
    return res.json(data);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
}

export async function getCashierShifts(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || Number(req.headers['x-tenant-id']);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });

    const data = await db.select().from(schema.cashierShifts).where(eq(schema.cashierShifts.tenantId, tenantId));
    return res.json(data);
  } catch (error: any) {
    return res.status(500).json({ error: error.message });
  }
}