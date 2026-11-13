import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, and } from 'drizzle-orm';
import { recordAuditLog } from '../../utils/audit.logger';

export async function getBatches(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || req.body?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const data = await db.select()
      .from(schema.medicineBatches)
      .where(eq(schema.medicineBatches.tenantId, tenantId));

    return res.status(200).json(data);
  } catch (error) {
    console.error('Get batches error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}

export async function createBatch(req: Request, res: Response) {
  const tenantId = req.user?.tenantId || req.body?.tenantId;
  const branchId = req.user?.branchId || req.body?.branchId || 1;
  const userId = req.user?.userId || req.body?.userId;
  const body = req.body;

  if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

  try {
    // Transaction ensures batch, audit movement, and global balance update simultaneously
    const newBatch = await db.transaction(async (tx) => {
      const initialQty = Number(body.initialQuantity || body.quantityReceived || 0);
      
      // 1. Insert new batch
      const [insertedBatch] = await tx.insert(schema.medicineBatches).values({
        tenantId,
        branchId,
        medicineId: Number(body.medicineId),
        batchNumber: body.batchNumber,
        supplierId: body.supplierId ? Number(body.supplierId) : null,
        expiryDate: body.expiryDate,
        manufacturingDate: body.manufacturingDate || null,
        initialQuantity: initialQty,
        currentQuantity: initialQty,
        isQuarantined: Boolean(body.isQuarantined || false),
      }).returning();

      // 2. Record Stock Movement
      await tx.insert(schema.stockMovements).values({
        tenantId,
        branchId,
        medicineId: Number(body.medicineId),
        batchId: insertedBatch.id,
        userId: Number(userId),
        movementType: 'purchase_receipt',
        quantity: initialQty,
        reference: `PO-${body.purchaseOrderId || 'DIRECT'}`,
        notes: body.notes || 'Direct Stock Receipt',
      });

      // 3. Update or Insert Central Inventory Balance
      const existingBalance = await tx.select().from(schema.inventoryBalances).where(
        and(eq(schema.inventoryBalances.medicineId, Number(body.medicineId)), eq(schema.inventoryBalances.branchId, branchId))
      );

      if (existingBalance.length > 0) {
        await tx.update(schema.inventoryBalances)
          .set({ totalQuantity: existingBalance[0].totalQuantity + initialQty })
          .where(eq(schema.inventoryBalances.id, existingBalance[0].id));
      } else {
        await tx.insert(schema.inventoryBalances).values({
          tenantId,
          branchId,
          medicineId: Number(body.medicineId),
          totalQuantity: initialQty,
        });
      }

      return insertedBatch;
    });

    return res.status(201).json(newBatch);
  } catch (error: any) {
    console.error('Create batch transaction failed:', error);
    return res.status(500).json({ error: error.message || 'Internal Server Error' });
  }
}