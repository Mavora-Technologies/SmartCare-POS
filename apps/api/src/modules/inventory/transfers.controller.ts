import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc, sql } from 'drizzle-orm';

export async function getBranchTransfers(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    // Fetch stock movements categorized as branch transfers or query branch_transfers table if it exists
    const transfers = await db.select({
      id: schema.stockMovements.id,
      reference: schema.stockMovements.reference,
      createdAt: schema.stockMovements.createdAt,
      quantity: schema.stockMovements.quantity,
      medicineName: schema.medicines.medicineName,
      batchNumber: schema.medicineBatches.batchNumber,
      branchName: schema.branches.branchName,
    })
    .from(schema.stockMovements)
    .leftJoin(schema.medicines, eq(schema.stockMovements.medicineId, schema.medicines.id))
    .leftJoin(schema.medicineBatches, eq(schema.stockMovements.batchId, schema.medicineBatches.id))
    .leftJoin(schema.branches, eq(schema.stockMovements.branchId, schema.branches.id))
    .where(eq(schema.stockMovements.tenantId, tenantId))
    .orderBy(desc(schema.stockMovements.createdAt))
    .limit(50);

    const formatted = transfers.map(t => ({
      id: t.id,
      transferId: `TRF-${t.id}`,
      date: t.createdAt,
      routeFrom: 'Central Store',
      routeTo: t.branchName || 'Main Branch',
      medicineName: t.medicineName || 'Unknown Medicine',
      batchNumber: t.batchNumber || 'N/A',
      quantity: Math.abs(t.quantity),
      status: 'COMPLETED'
    }));

    return res.json(formatted);
  } catch (error) {
    console.error('Error fetching branch transfers:', error);
    return res.status(500).json({ error: 'Failed to fetch branch transfers' });
  }
}

export async function createBranchTransfer(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    const userId = req.user?.userId;
    const branchId = req.user?.branchId || 1;

    if (!tenantId || !userId) {
      return res.status(401).json({ error: 'Unauthorized enterprise context' });
    }

    const { batchId, medicineId, quantity, destinationBranchId, remarks } = req.body;
    if (!batchId || !medicineId || !quantity) {
      return res.status(400).json({ error: 'Transfer requires batch, medicine, and quantity.' });
    }

    const qty = Number(quantity);

    await db.transaction(async (tx) => {
      // 1. Deduct quantity from origin batch
      await tx.execute(
        sql`UPDATE medicine_batches SET current_quantity = current_quantity - ${qty} WHERE id = ${batchId} AND tenant_id = ${tenantId}`
      );

      // 2. Log transfer out in stock movements
      await tx.insert(schema.stockMovements).values({
        tenantId,
        branchId,
        medicineId,
        batchId,
        userId,
        movementType: 'branch_transfer',
        quantity: -qty,
        reference: `TRF-${Date.now()}`,
        notes: remarks ? `Transfer out: ${remarks}` : 'Internal branch stock transfer'
      } as any);
    });

    return res.status(201).json({ success: true, message: 'Branch transfer initiated successfully.' });
  } catch (error: any) {
    console.error('Create transfer error:', error);
    return res.status(500).json({ error: error.message || 'Failed to process transfer.' });
  }
}