import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, and, desc, inArray } from 'drizzle-orm';

export async function getWastageRecords(req: Request, res: Response) {
  try {
    // FIX: Pull tenantId from req.body to match your app.ts requireEnterpriseContext middleware
    const tenantId = req.body.tenantId || (req as any).user?.tenantId;
    
    if (!tenantId) {
      console.error('Wastage API Error: Missing Tenant ID. Middleware failed to set req.body.tenantId');
      return res.status(401).json({ error: 'Unauthorized context' });
    }

    const rawWastage = await db.select({
      id: schema.stockMovements.id,
      reference: schema.stockMovements.reference,
      medicineName: schema.medicines.medicineName,
      sku: schema.medicines.sku,
      batchNumber: schema.medicineBatches.batchNumber,
      unitCost: schema.medicinePrices.unitPurchaseCost, 
      quantity: schema.stockMovements.quantity,
      reason: schema.stockMovements.movementType,
      notes: schema.stockMovements.notes,
      timestamp: schema.stockMovements.createdAt,
      reportedByEmail: schema.users.email,
    })
    .from(schema.stockMovements)
    .innerJoin(schema.medicines, eq(schema.stockMovements.medicineId, schema.medicines.id))
    .innerJoin(schema.medicineBatches, eq(schema.stockMovements.batchId, schema.medicineBatches.id))
    .innerJoin(schema.users, eq(schema.stockMovements.userId, schema.users.id))
    .leftJoin(schema.medicinePrices, eq(schema.medicines.id, schema.medicinePrices.medicineId)) 
    .where(
      and(
        eq(schema.stockMovements.tenantId, tenantId),
        inArray(schema.stockMovements.movementType, ['damage', 'expiry', 'quarantine', 'recall'])
      )
    )
    .orderBy(desc(schema.stockMovements.createdAt));

    const wastage = rawWastage.map((w, index) => ({
      id: w.reference || `WST-2026-${String(index + 1).padStart(4, '0')}`,
      date: w.timestamp,
      medicineName: w.medicineName,
      sku: w.sku || 'NO-SKU',
      batchNumber: w.batchNumber,
      quantity: Math.abs(w.quantity),
      reason: w.reason ? w.reason.toUpperCase() : 'DAMAGED',
      unitCost: Number(w.unitCost || 0),
      valueLost: Math.abs(w.quantity) * Number(w.unitCost || 0),
      reportedBy: w.reportedByEmail || 'System Operator',
      notes: w.notes || '-',
      costCenter: 'Pharmacy Dispensary'
    }));

    return res.json(wastage);
  } catch (error: any) {
    console.error('Error fetching wastage records:', error.message);
    return res.status(500).json({ error: 'Failed to fetch wastage records' });
  }
}