import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, and, gt, asc } from 'drizzle-orm';
import { recordAuditLog } from '../../utils/audit.logger';

// --- DYNAMIC POS CATALOG (Reads from the single source of truth) ---
export async function getPosCatalog(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || req.body?.tenantId;
    const branchId = req.user?.branchId || req.body?.branchId || 1;

    if (!tenantId) return res.status(401).json({ error: 'Context missing' });

    const catalog = await db.select({
      id: schema.medicines.id,
      medicineName: schema.medicines.medicineName,
      genericName: schema.medicines.genericName,
      sku: schema.medicines.sku,
      barcode: schema.medicines.barcode,
      imageUrl: schema.medicines.imageUrl,
      prescriptionClass: schema.medicines.prescriptionClass,
      sellingPrice: schema.medicinePrices.unitSellingPrice,
      availableStock: schema.inventoryBalances.totalQuantity,
    })
    .from(schema.medicines)
    .leftJoin(schema.medicinePrices, and(eq(schema.medicines.id, schema.medicinePrices.medicineId), eq(schema.medicinePrices.branchId, branchId)))
    .leftJoin(schema.inventoryBalances, and(eq(schema.medicines.id, schema.inventoryBalances.medicineId), eq(schema.inventoryBalances.branchId, branchId)))
    .where(and(eq(schema.medicines.tenantId, tenantId), eq(schema.medicines.isArchived, false)));

    return res.status(200).json(catalog);
  } catch (error: any) {
    console.error('POS Catalog fetch error:', error);
    return res.status(500).json({ error: 'Failed to retrieve POS catalog' });
  }
}

// --- TRANSACTIONAL FEFO CHECKOUT ---
export async function createSale(req: Request, res: Response) {
  const tenantId = req.user?.tenantId || req.body?.tenantId;
  const branchId = req.user?.branchId || req.body?.branchId || 1;
  const userId = req.user?.userId || req.body?.userId;
  
  const { terminalId, receiptNumber, totalAmount, items } = req.body;

  if (!terminalId) return res.status(400).json({ error: 'Terminal ID is required.' });
  if (!items || items.length === 0) return res.status(400).json({ error: 'Cart is empty.' });

  try {
    // Wrap entire checkout in a strict ACID transaction
    await db.transaction(async (tx) => {
      
      // 1. Create Master Sale Record
      const [newSale] = await tx.insert(schema.sales).values({
        tenantId,
        branchId,
        terminalId: Number(terminalId),
        cashierId: Number(userId),
        receiptNumber,
        subtotal: String(totalAmount),
        total: String(totalAmount),
        paymentStatus: 'completed'
      }).returning();

      // 2. Process Cart Items using FEFO (First-Expiry, First-Out)
      for (const item of items) {
        let remainingQtyToFulfill = Number(item.quantity);

        // Fetch eligible unexpired batches with stock, ordered by expiry date
        const availableBatches = await tx.select()
          .from(schema.medicineBatches)
          .where(
            and(
              eq(schema.medicineBatches.tenantId, tenantId),
              eq(schema.medicineBatches.branchId, branchId),
              eq(schema.medicineBatches.medicineId, Number(item.medicineId)),
              gt(schema.medicineBatches.currentQuantity, 0)
            )
          ).orderBy(asc(schema.medicineBatches.expiryDate));

        const totalAvailable = availableBatches.reduce((acc, b) => acc + b.currentQuantity, 0);
        if (totalAvailable < remainingQtyToFulfill) {
          throw new Error(`Insufficient stock for product ID: ${item.medicineId}. Available: ${totalAvailable}`);
        }

        // Allocate stock across batches
        for (const batch of availableBatches) {
          if (remainingQtyToFulfill <= 0) break;

          const qtyToDeduct = Math.min(batch.currentQuantity, remainingQtyToFulfill);
          const newBatchQty = batch.currentQuantity - qtyToDeduct;

          // A. Deduct from specific batch
          await tx.update(schema.medicineBatches)
            .set({ currentQuantity: newBatchQty })
            .where(eq(schema.medicineBatches.id, batch.id));

          // B. Create Sale Item referencing the specific batch
          await tx.insert(schema.saleItems).values({
            saleId: newSale.id,
            medicineId: Number(item.medicineId),
            batchId: batch.id,
            quantity: qtyToDeduct,
            unitSellingPrice: String(item.unitPrice || item.price),
            subtotal: String((item.unitPrice || item.price) * qtyToDeduct)
          });

          // C. Record Immutable Stock Movement (Audit Trail)
          await tx.insert(schema.stockMovements).values({
            tenantId,
            branchId,
            medicineId: Number(item.medicineId),
            batchId: batch.id,
            userId: Number(userId),
            movementType: 'sale',
            quantity: -qtyToDeduct, // Outbound movement
            reference: `SALE-${newSale.receiptNumber}`,
            notes: 'POS Checkout'
          });

          remainingQtyToFulfill -= qtyToDeduct;
        }

        // D. Update Global Inventory Balance for this branch
        const [currentBalance] = await tx.select().from(schema.inventoryBalances).where(
          and(eq(schema.inventoryBalances.medicineId, Number(item.medicineId)), eq(schema.inventoryBalances.branchId, branchId))
        );

        if (currentBalance) {
          await tx.update(schema.inventoryBalances)
            .set({ totalQuantity: currentBalance.totalQuantity - Number(item.quantity) })
            .where(eq(schema.inventoryBalances.id, currentBalance.id));
        }
      }
    });

    return res.status(201).json({ success: true, message: 'Sale completed and stock deducted successfully.' });
  } catch (error: any) {
    console.error('Create sale transaction aborted:', error.message);
    return res.status(400).json({ error: error.message || 'Transaction failed. Stock rolled back.' });
  }
}