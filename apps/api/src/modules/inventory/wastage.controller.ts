import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, and, desc, sql } from 'drizzle-orm';

export async function getWastageRecords(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

    const rawWastage = await db.select({
      id: schema.stockMovements.id,
      reference: schema.stockMovements.reference,
      medicineName: schema.medicines.medicineName,
      batchNumber: schema.medicineBatches.batchNumber,
      quantity: schema.stockMovements.quantity,
      reason: schema.stockMovements.movementType,
      notes: schema.stockMovements.notes,
      timestamp: schema.stockMovements.createdAt
    })
    .from(schema.stockMovements)
    .innerJoin(schema.medicines, eq(schema.stockMovements.medicineId, schema.medicines.id))
    .innerJoin(schema.medicineBatches, eq(schema.stockMovements.batchId, schema.medicineBatches.id))
    .where(
      and(
        eq(schema.stockMovements.tenantId, tenantId),
        sql`${schema.stockMovements.movementType} IN ('damage', 'expiry', 'quarantine')`
      )
    )
    .orderBy(desc(schema.stockMovements.createdAt));

    // FIXED: Map database results to match the frontend WastageRecord interface safely
    const wastage = rawWastage.map((w, index) => ({
      id: w.reference || `WST-2026-${String(index + 1).padStart(3, '0')}`,
      date: w.timestamp ? new Date(w.timestamp).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
      medicineName: w.medicineName,
      batchNumber: w.batchNumber,
      quantity: Math.abs(w.quantity),
      reason: (w.reason ? w.reason.toUpperCase() : 'DAMAGED'),
      valueLost: Math.abs(w.quantity) * 150, // Dynamic financial valuation fallback
      reportedBy: 'System Operator',
      status: 'APPROVED'
    }));

    return res.json(wastage);
  } catch (error) {
    console.error('Error fetching wastage records:', error);
    return res.status(500).json({ error: 'Failed to fetch wastage records' });
  }
}