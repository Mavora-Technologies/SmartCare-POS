import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc } from 'drizzle-orm';
import { recordAuditLog } from '../../utils/audit.logger';

export async function getPatients(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || Number(req.headers['x-tenant-id']);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });

    const patientsList = await db.select()
      .from(schema.patients)
      .where(eq(schema.patients.tenantId, tenantId))
      .orderBy(desc(schema.patients.createdAt));

    return res.json(patientsList);
  } catch (error: any) {
    console.error('FETCH PATIENTS ERROR:', error);
    return res.status(500).json({ error: 'Failed to fetch patients.' });
  }
}

export async function createPatient(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || Number(req.headers['x-tenant-id']);
    const userId = req.user?.userId || 1;
    const branchId = req.user?.branchId || Number(req.headers['x-branch-id']) || 1;

    const { name, phone, identifier } = req.body;
    if (!name) return res.status(400).json({ error: 'Patient name is required' });

    // Using exact database schema columns to prevent Drizzle mismatch crashes
    const patientPayload: Record<string, any> = {
      tenantId,
      name,
      phone: phone || null,
      identifier: identifier || `PAT-${Date.now().toString().slice(-6)}`,
    };

    const [newPat] = await db.insert(schema.patients).values(patientPayload as any).returning();

    await recordAuditLog({
      tenantId,
      branchId,
      userId: Number(userId),
      action: 'CREATE',
      recordType: 'PATIENT',
      recordId: newPat.id,
      details: { name, phone, identifier: patientPayload.identifier }
    });

    return res.status(201).json({ success: true, patient: newPat });
  } catch (error: any) {
    console.error('CREATE PATIENT ERROR:', error);
    return res.status(500).json({ error: 'Failed to create patient record.' });
  }
}

export async function updatePatient(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || Number(req.headers['x-tenant-id']);
    const userId = req.user?.userId || 1;
    const branchId = req.user?.branchId || 1;
    const { id } = req.params;
    const { name, phone, identifier } = req.body;

    const updatePayload: Record<string, any> = { name, phone, identifier };

    await db.update(schema.patients)
      .set(updatePayload as any)
      .where(eq(schema.patients.id, Number(id)));

    await recordAuditLog({
      tenantId,
      branchId,
      userId: Number(userId),
      action: 'UPDATE',
      recordType: 'PATIENT',
      recordId: Number(id),
      details: { name, phone }
    });

    return res.json({ success: true, message: 'Patient updated successfully' });
  } catch (error: any) {
    console.error('UPDATE PATIENT ERROR:', error);
    return res.status(500).json({ error: 'Failed to update patient.' });
  }
}

export async function deletePatient(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || Number(req.headers['x-tenant-id']);
    const userId = req.user?.userId || 1;
    const branchId = req.user?.branchId || 1;
    const { id } = req.params;

    // Check if patient has prescriptions (Prevent deletion if linked)
    const existingRx = await db.select().from(schema.prescriptions).where(eq(schema.prescriptions.patientId, Number(id)));
    
    if (existingRx.length > 0) {
      return res.status(400).json({ message: "Action Denied: This patient has active prescriptions and cannot be deleted." });
    }

    await db.delete(schema.patients).where(eq(schema.patients.id, Number(id)));

    await recordAuditLog({
      tenantId,
      branchId,
      userId: Number(userId),
      action: 'DELETE',
      recordType: 'PATIENT',
      recordId: Number(id),
      details: { actionType: 'Permanent deletion' }
    });

    return res.json({ success: true, message: 'Patient deleted permanently' });
  } catch (error: any) {
    console.error('DELETE PATIENT ERROR:', error);
    return res.status(500).json({ error: 'Failed to delete patient.' });
  }
}