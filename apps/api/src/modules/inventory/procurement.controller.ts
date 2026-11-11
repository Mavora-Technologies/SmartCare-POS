import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq } from 'drizzle-orm';

// --- 1. GET REORDER SUGGESTIONS ---
export async function getReorderSuggestions(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });

    const allMedicines = await db.select().from(schema.medicines).where(eq(schema.medicines.tenantId, tenantId));
    const allBatches = await db.select().from(schema.medicineBatches);

    const suggestions = [];

    for (const med of allMedicines) {
      const medicine = med as any; 
      
      if (medicine.isActive === false || medicine.isDiscontinued === true) continue;

      const medBatches = allBatches.filter((b: any) => b.medicineId === medicine.id);
      const currentStock = medBatches.reduce((acc, b: any) => acc + Number(b.currentQuantity || b.quantity || 0), 0);

      const minThreshold = Number(medicine.minStockLevel || medicine.minStock || 15);
      const targetStock = Number(medicine.targetStockLevel || medicine.targetStock || (minThreshold * 2));

      if (currentStock <= minThreshold) {
        const branchIdRaw = req.body?.branchId || req.headers['x-branch-id'];
        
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
          branchId: branchIdRaw ? Number(branchIdRaw) : 1,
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

// --- 2. CREATE PURCHASE REQUEST ---
export async function createPurchaseRequest(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });

    const { medicineId, quantity, supplierId, notes } = req.body;
    
    const branchIdRaw = req.body?.branchId || req.headers['x-branch-id'];
    const branchId = branchIdRaw ? Number(branchIdRaw) : 1;

    if (!medicineId || !quantity) {
      return res.status(400).json({ error: 'Medicine ID and quantity are required.' });
    }

    // Prevent duplicate requests: Check if a PENDING purchase order already exists
    const existingPOs = await db.select().from(schema.purchaseOrders)
      .where(eq(schema.purchaseOrders.tenantId, tenantId));
    
    const duplicate = existingPOs.find((po: any) => 
      po.status === 'PENDING' && 
      po.branchId === branchId 
    );

    if (duplicate) {
      const existingItems = await db.select().from(schema.purchaseOrderItems)
        .where(eq(schema.purchaseOrderItems.purchaseOrderId, duplicate.id as number));
        
      if (existingItems.some((item: any) => item.medicineId === medicineId)) {
        return res.status(400).json({ error: 'A pending purchase request already exists for this medicine.' });
      }
    }

    // Create the Purchase Order header
    const [newPO] = await db.insert(schema.purchaseOrders).values({
      tenantId,
      branchId,
      supplierId: supplierId || null,
      status: 'PENDING',
      orderDate: new Date(),
      notes: notes || 'System-generated reorder request',
    } as any).returning();

    // Attach the requested medicine item using the exact schema names Drizzle expects
    await db.insert(schema.purchaseOrderItems).values({
      purchaseOrderId: newPO.id,
      medicineId: medicineId,
      expectedQuantity: Number(quantity),
      expectedUnitCost: '0' 
    } as any);

    return res.status(201).json({ success: true, purchaseOrderId: newPO.id });

  } catch (error: any) {
    console.error('FAILED TO CREATE PURCHASE REQUEST:', error);
    return res.status(500).json({ error: `Backend crash: ${error.message}` });
  }
}