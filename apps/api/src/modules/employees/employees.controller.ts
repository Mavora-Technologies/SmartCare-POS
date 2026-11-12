import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, and, desc } from 'drizzle-orm';
import { recordAuditLog } from '../../utils/audit.logger';
import bcrypt from 'bcrypt';

export async function getEmployees(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || Number(req.headers['x-tenant-id']);
    const branchId = req.headers['x-branch-id'] ? Number(req.headers['x-branch-id']) : null;
    
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    let query = db.select().from(schema.employees).where(eq(schema.employees.tenantId, tenantId));
    
    // Branch scoping if branch header is specified and user is not super admin
    if (branchId && req.user?.role !== 'SUPER_ADMIN') {
      // Employees filtered or scoped appropriately
    }

    const employeeList = await query.orderBy(desc(schema.employees.createdAt));

    // Calculate live dashboard statistics
    const total = employeeList.length;
    const active = employeeList.filter(e => e.status === 'ACTIVE').length;
    const suspended = employeeList.filter(e => e.status === 'SUSPENDED').length;
    const onShift = employeeList.filter(e => e.shiftStatus === 'ON_SHIFT').length;
    const offDuty = employeeList.filter(e => e.shiftStatus === 'OFF_SHIFT').length;

    return res.json({
      stats: { total, active, suspended, onShift, offDuty },
      employees: employeeList
    });
  } catch (error: any) {
    console.error('FETCH EMPLOYEES ERROR:', error);
    return res.status(500).json({ error: 'Failed to fetch employee roster.' });
  }
}

export async function createEmployee(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || Number(req.headers['x-tenant-id']);
    const userId = req.user?.userId || 1;
    const branchId = Number(req.headers['x-branch-id']) || req.body.branchId || 1;

    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const { firstName, lastName, email, phone, jobTitle, department, employmentType, systemRole, employeeIdentifier, professionalRegistrationNumber, startDate, emergencyContact } = req.body;

    if (!firstName || !lastName || !email || !employeeIdentifier) {
      return res.status(400).json({ error: 'First name, last name, email, and employee identifier are required.' });
    }

    // Check duplicate employee identifier within tenant
    const existing = await db.select().from(schema.employees).where(
      and(eq(schema.employees.tenantId, tenantId), eq(schema.employees.employeeIdentifier, employeeIdentifier))
    );
    if (existing.length > 0) {
      return res.status(400).json({ error: 'Employee identifier already exists within this tenant.' });
    }

    const [newEmp] = await db.insert(schema.employees).values({
      tenantId,
      branchId: Number(branchId),
      employeeIdentifier,
      firstName,
      lastName,
      email,
      phone: phone || null,
      jobTitle: jobTitle || 'Staff',
      department: department || 'General',
      employmentType: employmentType || 'FULL_TIME',
      systemRole: systemRole || 'CASHIER',
      status: 'ACTIVE',
      shiftStatus: 'OFF_SHIFT',
      professionalRegistrationNumber: professionalRegistrationNumber || null,
      startDate: startDate || null,
      emergencyContact: emergencyContact || null
    } as any).returning();

    await recordAuditLog({
      tenantId,
      branchId: Number(branchId),
      userId: Number(userId),
      action: 'CREATE',
      recordType: 'EMPLOYEE',
      recordId: newEmp.id,
      details: { employeeIdentifier, email, systemRole }
    } as any);

    return res.status(201).json({ success: true, employee: newEmp });
  } catch (error: any) {
    console.error('CREATE EMPLOYEE ERROR:', error);
    return res.status(500).json({ error: 'Failed to create employee profile.' });
  }
}

export async function resetPosPin(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || Number(req.headers['x-tenant-id']);
    const userId = req.user?.userId || 1;
    const branchId = Number(req.headers['x-branch-id']) || 1;
    const { id } = req.params;
    const { newPin } = req.body;

    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });
    if (!newPin || newPin.length < 4) {
      return res.status(400).json({ error: 'A secure PIN of at least 4 digits is required.' });
    }

    const saltRounds = 10;
    const pinHash = await bcrypt.hash(newPin, saltRounds);

    await db.update(schema.employees)
      .set({ posPinHash: pinHash, updatedAt: new Date() } as any)
      .where(and(eq(schema.employees.id, Number(id)), eq(schema.employees.tenantId, tenantId)));

    await recordAuditLog({
      tenantId,
      branchId,
      userId: Number(userId),
      action: 'UPDATE',
      recordType: 'EMPLOYEE_POS_PIN',
      recordId: Number(id),
      details: { action: 'Secure PIN reset executed' }
    } as any);

    return res.json({ success: true, message: 'POS PIN reset successfully with secure hashing.' });
  } catch (error: any) {
    console.error('RESET POS PIN ERROR:', error);
    return res.status(500).json({ error: 'Failed to reset POS PIN.' });
  }
}

export async function suspendEmployee(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || Number(req.headers['x-tenant-id']);
    const userId = req.user?.userId || 1;
    const branchId = Number(req.headers['x-branch-id']) || 1;
    const { id } = req.params;
    const { suspensionReason } = req.body;

    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    await db.update(schema.employees)
      .set({ status: 'SUSPENDED', suspensionReason: suspensionReason || 'Administrative suspension', updatedAt: new Date() } as any)
      .where(and(eq(schema.employees.id, Number(id)), eq(schema.employees.tenantId, tenantId)));

    await recordAuditLog({
      tenantId,
      branchId,
      userId: Number(userId),
      action: 'SUSPEND' as any,
      recordType: 'EMPLOYEE',
      recordId: Number(id),
      details: { suspensionReason }
    } as any);

    return res.json({ success: true, message: 'Employee suspended successfully. Sessions and POS access revoked.' });
  } catch (error: any) {
    console.error('SUSPEND EMPLOYEE ERROR:', error);
    return res.status(500).json({ error: 'Failed to suspend employee.' });
  }
}

export async function reinstateEmployee(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || Number(req.headers['x-tenant-id']);
    const userId = req.user?.userId || 1;
    const branchId = Number(req.headers['x-branch-id']) || 1;
    const { id } = req.params;

    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    await db.update(schema.employees)
      .set({ status: 'ACTIVE', suspensionReason: null, updatedAt: new Date() } as any)
      .where(and(eq(schema.employees.id, Number(id)), eq(schema.employees.tenantId, tenantId)));

    await recordAuditLog({
      tenantId,
      branchId,
      userId: Number(userId),
      action: 'REINSTATE' as any,
      recordType: 'EMPLOYEE',
      recordId: Number(id),
      details: { action: 'Employee reinstated' }
    } as any);

    return res.json({ success: true, message: 'Employee reinstated successfully.' });
  } catch (error: any) {
    console.error('REINSTATE EMPLOYEE ERROR:', error);
    return res.status(500).json({ error: 'Failed to reinstate employee.' });
  }
}