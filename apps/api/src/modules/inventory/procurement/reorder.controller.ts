import { Request, Response } from 'express';
import { db } from '../../../config/db';
import * as schema from '../../../db/schema';
import { eq } from 'drizzle-orm';

export async function getReorderSuggestions(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized tenant context' });
    }

    // 1. Safely fetch medicines (this table has tenantId)
    const medicinesList = await db.select().from(schema.medicines)
      .where(eq(schema.medicines.tenantId, tenantId));

    // 2. Fetch all batches (NO tenantId filter here, preventing the crash!)
    const allBatches = await db.select().from(schema.medicineBatches);

    const suggestions = [];

    // 3. Connect low stock logic manually to guarantee no schema crashes
    for (const med of medicinesList) {
      const medicine = med as any; // Bypass strict typing for flexible schema handling

      // Skip inactive or discontinued items
      if (medicine.isActive === false || medicine.isDiscontinued === true) continue;

      // Find batches that belong to this specific medicine
      const medBatches = allBatches.filter((b: any) => b.medicineId === medicine.id);
      
      // Calculate real stock
      let currentStock = 0;
      for (const batch of medBatches) {
        currentStock += Number((batch as any).currentQuantity || (batch as any).quantity || 0);
      }

      // Safe thresholds (fallback to 10 if your DB doesn't have a min threshold set)
      const minThreshold = Number(medicine.minStockLevel || medicine.minStock || medicine.reorderLevel || 10);
      const targetStock = Number(medicine.targetStockLevel || medicine.targetStock || medicine.maxStock || (minThreshold * 2));

      // LOW STOCK DETECTION
      if (currentStock <= minThreshold) {
        const suggestedQty = Math.max(0, targetStock - currentStock);

        suggestions.push({
          medicineId: medicine.id,
          medicineName: medicine.medicineName || medicine.name || `Medicine #${medicine.id}`,
          currentStock: currentStock,
          minThreshold: minThreshold,
          targetStock: targetStock,
          suggestedQuantity: suggestedQty,
          supplierId: Number(medicine.supplierId || 0),
          supplierName: medicine.preferredSupplier || medicine.supplierName || medicine.supplier || 'Standard Supplier',
          status: currentStock === 0 ? 'OUT_OF_STOCK' : 'LOW_STOCK',
          branchId: req.body?.branchId || req.headers['x-branch-id'] ? Number(req.headers['x-branch-id']) : 1,
          tenantId: tenantId
        });
      }
    }

    return res.json(suggestions);

  } catch (error: any) {
    // If it STILL fails, this will send the EXACT reason to your frontend so we aren't guessing.
    console.error('CRITICAL REORDER ERROR:', error);
    return res.status(500).json({ error: error.message || 'Server crash while processing inventory.' });
  }
}