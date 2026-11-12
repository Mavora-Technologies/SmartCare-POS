import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc, sql } from 'drizzle-orm';
import { recordAuditLog } from '../../utils/audit.logger';

export async function getPrescriptions(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || Number(req.headers['x-tenant-id']);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });

    // Bypass TS strictness on patients table columns
    const patientsTable = schema.patients as any;

    const allPrescriptions = await db.select({
      id: schema.prescriptions.id,
      patientId: schema.prescriptions.patientId,
      // Safely coalesce standard name columns if they exist
      patientName: sql`COALESCE(${patientsTable.firstName} || ' ' || ${patientsTable.lastName}, ${patientsTable.fullName}, ${patientsTable.name}, 'Unknown Patient')`,
      prescriberName: schema.prescriptions.prescriberName,
      facility: schema.prescriptions.facility,
      status: schema.prescriptions.status,
      createdAt: schema.prescriptions.createdAt,
    })
    .from(schema.prescriptions)
    .leftJoin(schema.patients, eq(schema.prescriptions.patientId, schema.patients.id))
    .where(eq(schema.prescriptions.tenantId, tenantId))
    .orderBy(desc(schema.prescriptions.createdAt));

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
      return {
        ...rx,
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

    await db.transaction(async (tx) => {
      // 1. Resolve Patient
      if (isNewPatient) {
        const names = (patientName || 'Unknown Patient').split(' ');
        const [newPat] = await tx.insert(schema.patients).values({
          tenantId,
          // Bypassing strict schema type constraints for insertion
          firstName: names[0],
          lastName: names.slice(1).join(' ') || ' ',
        } as any).returning();
        finalPatientId = newPat.id;
      }

      // 2. Create Prescription
      const [newRx] = await tx.insert(schema.prescriptions).values({
        tenantId,
        patientId: Number(finalPatientId),
        prescriberName,
        facility,
        status: 'PENDING_VERIFICATION'
      } as any).returning();

      // 3. Attach Items
      if (items && items.length > 0) {
        const rxItems = items.map((item: any) => ({
          prescriptionId: newRx.id,
          medicineId: Number(item.medicineId),
          prescribedQuantity: Number(item.prescribedQuantity),
          directions: item.directions
        }));
        await tx.insert(schema.prescriptionItems).values(rxItems);
      }

      // 4. Record Audit creation
      await recordAuditLog({
        tenantId,
        branchId,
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
      // 1. Verify Status and Lock Row
      const rxQuery = await tx.execute(sql`SELECT status FROM prescriptions WHERE id = ${rxId} AND tenant_id = ${tenantId} FOR UPDATE`);
      const rx = rxQuery.rows[0] as any;
      
      if (!rx) throw new Error('Prescription not found');
      if (rx.status === 'DISPENSED') throw new Error('Prescription has already been dispensed.');

      // 2. Fetch Prescribed Items
      const itemsQuery = await tx.execute(sql`SELECT medicine_id, prescribed_quantity FROM prescription_items WHERE prescription_id = ${rxId}`);
      const items = itemsQuery.rows as any[];

      // 3. Deduct Global Branch Stock
      for (const item of items) {
        await tx.execute(sql`
          UPDATE inventory_balances 
          SET total_quantity = total_quantity - ${item.prescribed_quantity} 
          WHERE medicine_id = ${item.medicine_id} AND tenant_id = ${tenantId} AND branch_id = ${branchId}
        `);
      }

      // 4. Update Status to Dispensed
      await tx.update(schema.prescriptions)
        .set({ status: 'DISPENSED' } as any)
        .where(eq(schema.prescriptions.id, rxId));

      // 5. Explicit Dispense Audit Tracking
      await recordAuditLog({
        tenantId,
        branchId,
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