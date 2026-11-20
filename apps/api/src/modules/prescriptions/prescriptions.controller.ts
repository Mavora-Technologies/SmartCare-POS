import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, and, desc, sql } from 'drizzle-orm';
import { recordAuditLog } from '../../utils/audit.logger';

let rxColumnsReady = false;

async function ensurePrescriptionColumns() {
  if (rxColumnsReady) return;
  try {
    await db.execute(sql`
      ALTER TABLE prescriptions ADD COLUMN IF NOT EXISTS patient_name VARCHAR(255);
      ALTER TABLE prescriptions ADD COLUMN IF NOT EXISTS prescriber_name VARCHAR(255);
      ALTER TABLE prescriptions ADD COLUMN IF NOT EXISTS facility VARCHAR(255);
      ALTER TABLE prescriptions ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'PENDING_VERIFICATION';
      ALTER TABLE prescriptions ADD COLUMN IF NOT EXISTS verification_status VARCHAR(50) DEFAULT 'PENDING';
      ALTER TABLE prescriptions ADD COLUMN IF NOT EXISTS dispensing_status VARCHAR(50) DEFAULT 'PENDING';
      ALTER TABLE prescription_items ADD COLUMN IF NOT EXISTS medicine_name VARCHAR(255);
      ALTER TABLE prescription_items ADD COLUMN IF NOT EXISTS directions TEXT;
    `);
  } catch {
    // Non-blocking if managed externally
  }
  rxColumnsReady = true;
}

function resolveTenantId(req: Request): number {
  const raw = Number((req as any).user?.tenantId ?? (req as any).user?.tenant_id ?? req.headers['x-tenant-id'] ?? 0);
  return !isNaN(raw) && raw > 0 ? raw : 0;
}

async function resolveValidBranchId(tenantId: number, requestedBranchId: number | null): Promise<number> {
  if (requestedBranchId && requestedBranchId > 0) {
    const check = await db.execute(sql`
      SELECT id FROM branches WHERE id = ${requestedBranchId} AND tenant_id = ${tenantId} LIMIT 1;
    `);
    if ((((check as any).rows || check || []) as any[]).length > 0) {
      return requestedBranchId;
    }
  }
  const fallback = await db.execute(sql`
    SELECT id FROM branches WHERE tenant_id = ${tenantId} ORDER BY id ASC LIMIT 1;
  `);
  const row = (((fallback as any).rows || fallback || []) as any[])[0];
  if (!row) throw new Error('No active branch found for this pharmacy tenant.');
  return Number(row.id);
}

export async function getPrescriptions(req: Request, res: Response) {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });
    await ensurePrescriptionColumns();

    const allPrescriptions = await db
      .select()
      .from(schema.prescriptions)
      .where(eq(schema.prescriptions.tenantId, tenantId))
      .orderBy(desc(schema.prescriptions.createdAt));

    const allPatients = await db.select().from(schema.patients).where(eq(schema.patients.tenantId, tenantId));
    const allCustomers = await db.select().from(schema.customers).where(eq(schema.customers.tenantId, tenantId));

    const allItems = await db
      .select({
        id: schema.prescriptionItems.id,
        prescriptionId: schema.prescriptionItems.prescriptionId,
        medicineId: schema.prescriptionItems.medicineId,
        medicineName: schema.medicines.medicineName,
        prescribedQuantity: schema.prescriptionItems.prescribedQuantity,
        directions: schema.prescriptionItems.directions,
      })
      .from(schema.prescriptionItems)
      .leftJoin(schema.medicines, eq(schema.prescriptionItems.medicineId, schema.medicines.id));

    const enrichedPrescriptions = allPrescriptions.map((rx: any) => {
      const items = allItems.filter((item: any) => item.prescriptionId === rx.id);

      const rawPatient = allPatients.find((p: any) => p.id === rx.patientId);
      const rawCustomer = allCustomers.find((c: any) => c.id === rx.patientId);

      let pName = rx.patientName || 'Unknown Patient';
      if (rawPatient) {
        const p = rawPatient as Record<string, any>;
        pName = p.name || p.fullName || 'Patient';
      } else if (rawCustomer) {
        const c = rawCustomer as Record<string, any>;
        pName = c.name || c.fullName || 'Customer';
      }

      return {
        ...rx,
        patientName: pName,
        items,
      };
    });

    return res.json(enrichedPrescriptions);
  } catch (error: any) {
    console.error('PRESCRIPTIONS FETCH ERROR:', error);
    return res.status(500).json({ error: `Backend crash: ${error.message}` });
  }
}

export async function createPrescription(req: Request, res: Response) {
  try {
    const tenantId = resolveTenantId(req);
    const userId = Number((req as any).user?.userId ?? (req as any).user?.id ?? 0);
    const rawBranch = Number((req as any).user?.branchId ?? (req as any).user?.branch_id ?? req.headers['x-branch-id'] ?? 0);

    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });
    await ensurePrescriptionColumns();

    const branchId = await resolveValidBranchId(tenantId, !isNaN(rawBranch) && rawBranch > 0 ? rawBranch : null);

    const { patientId, patientName, prescriberName, facility, items, isNewPatient } = req.body;

    let finalPatientId = patientId && !isNaN(Number(patientId)) ? Number(patientId) : null;
    const resolvedPatientName = String(patientName || '').trim() || 'Walk-in Patient';

    let createdRxId = 0;

    await db.transaction(async (tx) => {
      if (!isNewPatient && finalPatientId) {
        const patCheck = await tx.execute(sql`
          SELECT id FROM patients WHERE id = ${finalPatientId} AND tenant_id = ${tenantId} LIMIT 1;
        `);
        if ((((patCheck as any).rows || patCheck || []) as any[]).length === 0) {
          finalPatientId = null;
        }
      }

      if (isNewPatient || !finalPatientId) {
        const [newPat] = await tx
          .insert(schema.patients)
          .values({
            tenantId,
            name: resolvedPatientName,
            identifier: `PAT-${Date.now().toString().slice(-6)}`,
          })
          .returning();

        finalPatientId = newPat.id;

        if (isNewPatient) {
          try {
            await tx.insert(schema.customers).values({
              tenantId,
              name: resolvedPatientName,
              phone: '',
              customerType: 'patient-retail',
            });
          } catch {
            // Optional mirror into customers
          }
        }
      }

      const [newRx] = await tx
        .insert(schema.prescriptions)
        .values({
          tenantId,
          branchId,
          patientId: finalPatientId,
          patientName: resolvedPatientName,
          prescriberName: prescriberName || 'System / Unassigned',
          facility: facility || 'Internal Clinic',
          status: 'PENDING_VERIFICATION',
          verificationStatus: 'PENDING',
          dispensingStatus: 'PENDING',
        })
        .returning();

      createdRxId = newRx.id;

      if (Array.isArray(items) && items.length > 0) {
        const rxItems = items.map((item: any) => ({
          prescriptionId: newRx.id,
          medicineId: Number(item.medicineId),
          prescribedQuantity: Number(item.prescribedQuantity || 1),
          directions: item.directions || '',
          instructions: item.directions || '',
        }));
        await tx.insert(schema.prescriptionItems).values(rxItems);
      }

      if (userId > 0) {
        await recordAuditLog({
          tenantId,
          branchId,
          userId,
          action: 'CREATE',
          recordType: 'PRESCRIPTION',
          recordId: newRx.id,
          details: { patientId: finalPatientId, prescriberName, itemsCount: items?.length || 0 },
        });
      }
    });

    return res.status(201).json({
      success: true,
      id: createdRxId,
      message: 'Prescription captured securely.',
    });
  } catch (error: any) {
    console.error('CREATE PRESCRIPTION ERROR:', error);
    return res.status(500).json({ error: `Failed to capture prescription: ${error.message}` });
  }
}

export async function updatePrescription(req: Request, res: Response) {
  try {
    const tenantId = resolveTenantId(req);
    const userId = Number((req as any).user?.userId ?? (req as any).user?.id ?? 0);
    const rawBranch = Number((req as any).user?.branchId ?? (req as any).user?.branch_id ?? req.headers['x-branch-id'] ?? 0);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });

    const rxId = Number(req.params.id);
    if (isNaN(rxId) || rxId <= 0) return res.status(400).json({ error: 'Invalid prescription ID.' });

    const { patientName, prescriberName, facility, status } = req.body;
    const normalizedStatus = String(status || 'PENDING_VERIFICATION').trim().toUpperCase();
    const dispensingStatus = normalizedStatus === 'DISPENSED' ? 'dispensed' : 'pending';
    const verificationStatus = normalizedStatus === 'VERIFIED' || normalizedStatus === 'DISPENSED' ? 'verified' : 'pending';

    const updated = await db
      .update(schema.prescriptions)
      .set({
        patientName: String(patientName || '').trim() || undefined,
        prescriberName: String(prescriberName || '').trim() || undefined,
        facility: String(facility || '').trim() || undefined,
        status: normalizedStatus,
        verificationStatus,
        dispensingStatus,
      })
      .where(and(eq(schema.prescriptions.id, rxId), eq(schema.prescriptions.tenantId, tenantId)))
      .returning();

    if (updated.length === 0) {
      return res.status(404).json({ error: 'Prescription not found for this pharmacy tenant.' });
    }

    if (userId > 0) {
      const branchId = await resolveValidBranchId(tenantId, !isNaN(rawBranch) && rawBranch > 0 ? rawBranch : null);
      await recordAuditLog({
        tenantId,
        branchId,
        userId,
        action: 'UPDATE',
        recordType: 'PRESCRIPTION',
        recordId: rxId,
        details: { patientName, prescriberName, facility, status: normalizedStatus },
      });
    }

    return res.status(200).json({ success: true, prescription: updated[0] });
  } catch (error: any) {
    console.error('UPDATE PRESCRIPTION ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to update prescription.' });
  }
}

export async function deletePrescription(req: Request, res: Response) {
  try {
    const tenantId = resolveTenantId(req);
    const userId = Number((req as any).user?.userId ?? (req as any).user?.id ?? 0);
    const rawBranch = Number((req as any).user?.branchId ?? (req as any).user?.branch_id ?? req.headers['x-branch-id'] ?? 0);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });

    const rxId = Number(req.params.id);
    if (isNaN(rxId) || rxId <= 0) return res.status(400).json({ error: 'Invalid prescription ID.' });

    await db.transaction(async (tx) => {
      const exists = await tx.execute(sql`
        SELECT id FROM prescriptions WHERE id = ${rxId} AND tenant_id = ${tenantId} LIMIT 1;
      `);
      if ((((exists as any).rows || exists || []) as any[]).length === 0) {
        throw new Error('Prescription not found for this pharmacy tenant.');
      }

      // Clean up child records in FK order
      await tx.execute(sql`
        DELETE FROM dispensing_items
        WHERE dispensing_record_id IN (
          SELECT id FROM dispensing_records WHERE prescription_id = ${rxId} AND tenant_id = ${tenantId}
        );
      `);
      await tx.execute(sql`
        DELETE FROM dispensing_records WHERE prescription_id = ${rxId} AND tenant_id = ${tenantId};
      `);
      await tx.execute(sql`
        DELETE FROM prescription_items WHERE prescription_id = ${rxId};
      `);
      await tx.execute(sql`
        DELETE FROM prescriptions WHERE id = ${rxId} AND tenant_id = ${tenantId};
      `);
    });

    if (userId > 0) {
      const branchId = await resolveValidBranchId(tenantId, !isNaN(rawBranch) && rawBranch > 0 ? rawBranch : null);
      await recordAuditLog({
        tenantId,
        branchId,
        userId,
        action: 'DELETE',
        recordType: 'PRESCRIPTION',
        recordId: rxId,
        details: { deletedPrescriptionId: rxId },
      });
    }

    return res.status(200).json({ success: true, message: `Prescription #${rxId} deleted.` });
  } catch (error: any) {
    console.error('DELETE PRESCRIPTION ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to delete prescription.' });
  }
}

export async function dispensePrescription(req: Request, res: Response) {
  try {
    const tenantId = resolveTenantId(req);
    const userId = Number((req as any).user?.userId ?? (req as any).user?.id ?? 0);
    const rawBranch = Number((req as any).user?.branchId ?? (req as any).user?.branch_id ?? req.headers['x-branch-id'] ?? 0);

    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });
    const branchId = await resolveValidBranchId(tenantId, !isNaN(rawBranch) && rawBranch > 0 ? rawBranch : null);

    const rxId = Number(req.params.id);

    await db.transaction(async (tx) => {
      const rxQuery = await tx.execute(
        sql`SELECT status FROM prescriptions WHERE id = ${rxId} AND tenant_id = ${tenantId} FOR UPDATE`
      );
      const rx = rxQuery.rows[0] as any;

      if (!rx) throw new Error('Prescription not found');
      if (rx.status === 'DISPENSED') throw new Error('Prescription has already been dispensed.');

      const itemsQuery = await tx.execute(
        sql`SELECT medicine_id, prescribed_quantity FROM prescription_items WHERE prescription_id = ${rxId}`
      );
      const items = itemsQuery.rows as any[];

      for (const item of items) {
        await tx.execute(sql`
          UPDATE inventory_balances 
          SET total_quantity = total_quantity - ${item.prescribed_quantity} 
          WHERE medicine_id = ${item.medicine_id} AND tenant_id = ${tenantId} AND branch_id = ${branchId}
        `);
      }

      await tx
        .update(schema.prescriptions)
        .set({ status: 'DISPENSED', dispensingStatus: 'DISPENSED' })
        .where(and(eq(schema.prescriptions.id, rxId), eq(schema.prescriptions.tenantId, tenantId)));

      if (userId > 0) {
        await recordAuditLog({
          tenantId,
          branchId,
          userId,
          action: 'DISPENSE',
          recordType: 'PRESCRIPTION',
          recordId: rxId,
          details: { status: 'DISPENSED', itemsDispensed: items.length },
        });
      }
    });

    return res.json({ success: true, status: 'DISPENSED' });
  } catch (error: any) {
    console.error('PRESCRIPTION DISPENSE ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to dispense prescription securely.' });
  }
}

export async function getPrescribers(req: Request, res: Response) {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });

    const allPrescribers = await db
      .select()
      .from(schema.prescribers)
      .where(eq(schema.prescribers.tenantId, tenantId));

    return res.json(allPrescribers);
  } catch (error: any) {
    console.error('PRESCRIBERS FETCH ERROR:', error);
    return res.status(500).json({ error: `Backend crash: ${error.message}` });
  }
}

export async function getFacilities(req: Request, res: Response) {
  try {
    const tenantId = resolveTenantId(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });

    const allFacilities = await db
      .select()
      .from(schema.facilities)
      .where(eq(schema.facilities.tenantId, tenantId));

    return res.json(allFacilities);
  } catch (error: any) {
    console.error('FACILITIES FETCH ERROR:', error);
    return res.status(500).json({ error: `Backend crash: ${error.message}` });
  }
}