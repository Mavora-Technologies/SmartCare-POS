import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq } from 'drizzle-orm';

export async function getReorderSuggestions(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });

    // 1. Safely fetch live data using Drizzle ORM to prevent SQL column crashes
    const allMedicines = await db.select().from(schema.medicines).where(eq(schema.medicines.tenantId, tenantId));
    
    // Fetch all batches (no tenantId filter applied directly to batches to prevent schema mismatch crashes)
    const allBatches = await db.select().from(schema.medicineBatches);

    const suggestions = [];

    // 2. Map through inventory to detect low stock
    for (const med of allMedicines) {
      const medicine = med as any; 
      
      if (medicine.isActive === false || medicine.isDiscontinued === true) continue;

      const medBatches = allBatches.filter((b: any) => b.medicineId === medicine.id);
      const currentStock = medBatches.reduce((acc, b: any) => acc + Number(b.currentQuantity || b.quantity || 0), 0);

      const minThreshold = Number(medicine.minStockLevel || medicine.minStock || 15);
      const targetStock = Number(medicine.targetStockLevel || medicine.targetStock || (minThreshold * 2));

      // 3. Low stock detection
      if (currentStock <= minThreshold) {
        suggestions.push({
          medicineId: medicine.id,
          medicineName: medicine.medicineName || medicine.name || 'Unknown Medicine',
          currentStock: currentStock,
          minThreshold: minThreshold,
          targetStock: targetStock,
          suggestedQuantity: Math.max(0, targetStock - currentStock),
          supplierId: Number(medicine.supplierId || 0),
          supplierName: medicine.preferredSupplier || medicine.supplier || 'Standard Supplier',
          status: currentStock === 0 ? 'OUT_OF_STOCK' : 'LOW_STOCK',
          branchId: req.body?.branchId || req.headers['x-branch-id'] ? Number(req.headers['x-branch-id']) : 1,
          tenantId: tenantId
        });
      }
    }

    return res.json(suggestions);

  } catch (error: any) {
    console.error('REORDER CRASH:', error);
    return res.status(500).json({ error: `Backend crash: ${error.message}` });
  }
}