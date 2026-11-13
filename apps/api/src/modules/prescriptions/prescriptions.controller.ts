import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc, sql } from 'drizzle-orm';
import { recordAuditLog } from '../../utils/audit.logger';

export async function getPrescriptions(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || Number(req.headers['x-tenant-id']);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });

    const allPrescriptions = await db.select()
      .from(schema.prescriptions)
      .where(eq(schema.prescriptions.tenantId, tenantId))
      .orderBy(desc(schema.prescriptions.createdAt));

    const allPatients = await db.select().from(schema.patients).where(eq(schema.patients.tenantId, tenantId));
    const allCustomers = await db.select().from(schema.customers).where(eq(schema.customers.tenantId, tenantId));

    const allItems = await db.select({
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
        pName = c.fullName || c.name || 'Customer';
      }

      return {
        ...rx,
        patientName: pName,
        items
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
    const tenantId = req.user?.tenantId || Number(req.headers['x-tenant-id']);
    const userId = req.user?.userId || 1;
    const branchId = req.user?.branchId || Number(req.headers['x-branch-id']) || 1;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });

    const { patientId, patientName, prescriberName, facility, items, isNewPatient } = req.body;
    
    let finalPatientId = patientId;
    let resolvedPatientName = patientName || 'Walk-in Patient';

    await db.transaction(async (tx) => {
      if (isNewPatient) {
        const [newPat] = await tx.insert(schema.patients).values({
          tenantId,
          name: resolvedPatientName,
          patientIdentifier: `PAT-${Date.now().toString().slice(-6)}`
        } as any).returning();

        await tx.insert(schema.customers).values({
          tenantId,
          fullName: resolvedPatientName,
          phone: '',
          customerType: 'patient-retail'
        } as any);

        finalPatientId = newPat.id;
      }

      const [newRx] = await tx.insert(schema.prescriptions).values({
        tenantId,
        branchId: Number(branchId),
        patientId: Number(finalPatientId),
        patientName: resolvedPatientName,
        prescriberName,
        facility,
        status: 'PENDING_VERIFICATION',
        verificationStatus: 'PENDING',
        dispensingStatus: 'PENDING'
      } as any).returning();

      if (items && items.length > 0) {
        const rxItems = items.map((item: any) => ({
          prescriptionId: newRx.id,
          medicineId: Number(item.medicineId),
          prescribedQuantity: Number(item.prescribedQuantity),
          directions: item.directions
        }));
        await tx.insert(schema.prescriptionItems).values(rxItems);
      }

      await recordAuditLog({
        tenantId,
        branchId: Number(branchId),
        userId: Number(userId),
        action: 'CREATE',
        recordType: 'PRESCRIPTION',
        recordId: newRx.id,
        details: { patientId: finalPatientId, prescriberName, itemsCount: items?.length }
      });
    });

    return res.status(201).json({ success: true, message: 'Prescription captured securely.' });
  } catch (error: any) {
    console.error('CREATE PRESCRIPTION ERROR:', error);
    return res.status(500).json({ error: `Failed to capture prescription: ${error.message}` });
  }
}

export async function dispensePrescription(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || Number(req.headers['x-tenant-id']);
    const userId = req.user?.userId || 1;
    const branchId = req.user?.branchId || Number(req.headers['x-branch-id']) || 1;
    
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });

    const { id } = req.params;
    const rxId = Number(id);

    await db.transaction(async (tx) => {
      const rxQuery = await tx.execute(sql`SELECT status FROM prescriptions WHERE id = ${rxId} AND tenant_id = ${tenantId} FOR UPDATE`);
      const rx = rxQuery.rows[0] as any;
      
      if (!rx) throw new Error('Prescription not found');
      if (rx.status === 'DISPENSED') throw new Error('Prescription has already been dispensed.');

      const itemsQuery = await tx.execute(sql`SELECT medicine_id, prescribed_quantity FROM prescription_items WHERE prescription_id = ${rxId}`);
      const items = itemsQuery.rows as any[];

      for (const item of items) {
        await tx.execute(sql`
          UPDATE inventory_balances 
          SET total_quantity = total_quantity - ${item.prescribed_quantity} 
          WHERE medicine_id = ${item.medicine_id} AND tenant_id = ${tenantId} AND branch_id = ${branchId}
        `);
      }

      await tx.update(schema.prescriptions)
        .set({ status: 'DISPENSED', dispensingStatus: 'DISPENSED' } as any)
        .where(eq(schema.prescriptions.id, rxId));

      await recordAuditLog({
        tenantId,
        branchId: Number(branchId),
        userId: Number(userId),
        action: 'DISPENSE',
        recordType: 'PRESCRIPTION',
        recordId: rxId,
        details: { status: 'DISPENSED', itemsDispensed: items.length }
      });
    });

    return res.json({ success: true, status: 'DISPENSED' });
  } catch (error: any) {
    console.error('PRESCRIPTION DISPENSE ERROR:', error);
    return res.status(500).json({ error: error.message || 'Failed to dispense prescription securely.' });
  }
}

export async function getPrescribers(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || Number(req.headers['x-tenant-id']);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });

    const allPrescribers = await db.select()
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
    const tenantId = req.user?.tenantId || Number(req.headers['x-tenant-id']);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });

    const allFacilities = await db.select()
      .from(schema.facilities)
      .where(eq(schema.facilities.tenantId, tenantId));

    return res.json(allFacilities);
  } catch (error: any) {
    console.error('FACILITIES FETCH ERROR:', error);
    return res.status(500).json({ error: `Backend crash: ${error.message}` });
  }
}