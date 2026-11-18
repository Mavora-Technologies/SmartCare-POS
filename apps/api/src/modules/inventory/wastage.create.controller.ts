import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, and } from 'drizzle-orm';

export async function logStockWastage(req: Request, res: Response) {
  try {
    const tenantId = req.body.tenantId || (req as any).user?.tenantId;
    const branchId = req.body.branchId || 1;
    const userId = req.body.userId || 1;

    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized context' });
    }

    const { batchId, quantity, reason, remarks } = req.body;

    if (!batchId || !quantity || !reason) {
      return res.status(400).json({ error: 'Missing required wastage fields (batchId, quantity, reason).' });
    }

    const qtyNumber = parseInt(quantity, 10);

    // 1. Fetch the batch to verify existence and stock
    const [batch] = await db.select()
      .from(schema.medicineBatches)
      .where(eq(schema.medicineBatches.id, parseInt(batchId, 10)));

    if (!batch) {
      return res.status(404).json({ error: 'Selected batch not found.' });
    }

    if (batch.currentQuantity < qtyNumber) {
      return res.status(400).json({ error: 'Error: Wasted quantity exceeds available batch balance.' });
    }

    // 2. Insert immutable stock movement audit trail
    const reference = `WST-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    
    await db.insert(schema.stockMovements).values({
      tenantId,
      branchId,
      medicineId: batch.medicineId,
      batchId: batch.id,
      userId,
      movementType: reason.toLowerCase() as any, // 'damage', 'expiry', 'quarantine', 'recall'
      quantity: -qtyNumber, // Negative to deduct
      reference,
      notes: remarks || 'Logged via Wastage & Spoilage portal',
    });

    // 3. Deduct from the specific Medicine Batch quantity
    await db.update(schema.medicineBatches)
      .set({ currentQuantity: batch.currentQuantity - qtyNumber })
      .where(eq(schema.medicineBatches.id, batch.id));

    // 4. Deduct from the main Branch Inventory Balances total quantity
    const [existingBalance] = await db.select()
      .from(schema.inventoryBalances)
      .where(
        and(
          eq(schema.inventoryBalances.tenantId, tenantId),
          eq(schema.inventoryBalances.branchId, branchId),
          eq(schema.inventoryBalances.medicineId, batch.medicineId)
        )
      );

    if (existingBalance) {
      const newTotal = Math.max(0, existingBalance.totalQuantity - qtyNumber);
      await db.update(schema.inventoryBalances)
        .set({ totalQuantity: newTotal })
        .where(eq(schema.inventoryBalances.id, existingBalance.id));
    } else {
      // Create balance record if it didn't exist yet
      await db.insert(schema.inventoryBalances).values({
        tenantId,
        branchId,
        medicineId: batch.medicineId,
        totalQuantity: Math.max(0, batch.currentQuantity - qtyNumber),
      });
    }

    return res.status(201).json({ success: true, message: 'Stock wastage logged and stock deducted successfully.', reference });
  } catch (error: any) {
    console.error('Failed to log wastage & deduct stock:', error.message);
    return res.status(500).json({ error: error.message || 'Internal Server Error' });
  }
}