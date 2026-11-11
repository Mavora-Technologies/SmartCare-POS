import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, and, desc } from 'drizzle-orm';

// --- 1. REORDER SUGGESTIONS ---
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

    if (!medicineId || !quantity) return res.status(400).json({ error: 'Medicine ID and quantity are required.' });

    const existingPOs = await db.select().from(schema.purchaseOrders).where(eq(schema.purchaseOrders.tenantId, tenantId));
    const duplicate = existingPOs.find((po: any) => po.status === 'PENDING' && po.branchId === branchId);

    if (duplicate) {
      const existingItems = await db.select().from(schema.purchaseOrderItems).where(eq(schema.purchaseOrderItems.purchaseOrderId, duplicate.id as number));
      if (existingItems.some((item: any) => item.medicineId === medicineId)) {
        return res.status(400).json({ error: 'A pending purchase request already exists for this medicine.' });
      }
    }

    const [newPO] = await db.insert(schema.purchaseOrders).values({
      tenantId,
      branchId,
      supplierId: supplierId || null,
      status: 'PENDING',
      createdAt: new Date(), // <-- Fixed schema property
      notes: notes || 'System-generated reorder request',
    } as any).returning();

    await db.insert(schema.purchaseOrderItems).values({
      purchaseOrderId: newPO.id,
      medicineId: medicineId,
      expectedQuantity: Number(quantity),
      expectedUnitCost: '0' 
    } as any);

    return res.status(201).json({ success: true, purchaseOrderId: newPO.id });
  } catch (error: any) {
    return res.status(500).json({ error: `Backend crash: ${error.message}` });
  }
}

// --- 3. GET PURCHASE REQUESTS & ORDERS ---
export async function getPurchaseOrders(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

    const branchIdRaw = req.headers['x-branch-id'];
    const branchId = branchIdRaw ? Number(branchIdRaw) : 1;

    const orders = await db.select().from(schema.purchaseOrders)
      .where(and(eq(schema.purchaseOrders.tenantId, tenantId), eq(schema.purchaseOrders.branchId, branchId)))
      .orderBy(desc(schema.purchaseOrders.createdAt)); // <-- Fixed schema property

    const orderItems = await db.select().from(schema.purchaseOrderItems);
    const medicines = await db.select().from(schema.medicines).where(eq(schema.medicines.tenantId, tenantId));

    const enrichedOrders = orders.map((po: any) => {
      const items = orderItems
        .filter((item: any) => item.purchaseOrderId === po.id)
        .map((item: any) => {
          const med = medicines.find((m: any) => m.id === item.medicineId) as any;
          return {
            ...item,
            medicineName: med?.medicineName || med?.name || 'Unknown Medicine'
          };
        });
      return { ...po, items };
    });

    return res.json(enrichedOrders);
  } catch (error: any) {
    return res.status(500).json({ error: `Backend crash: ${error.message}` });
  }
}

// --- 4. APPROVE REQUEST TO ORDER ---
export async function updateOrderStatus(req: Request, res: Response) {
  try {
    const { id } = req.params;
    const { status } = req.body;
    
    await db.update(schema.purchaseOrders)
      .set({ status } as any)
      .where(eq(schema.purchaseOrders.id, Number(id)));

    return res.json({ success: true, status });
  } catch (error: any) {
    return res.status(500).json({ error: `Backend crash: ${error.message}` });
  }
}

// --- 5. GOODS INWARD: RECEIVE & CREATE BATCHES ---
export async function receiveGoods(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

    const { id } = req.params;
    const { items } = req.body; 
    const branchId = req.headers['x-branch-id'] ? Number(req.headers['x-branch-id']) : 1;

    let allReceived = true;

    for (const data of items) {
      const poItems = await db.select().from(schema.purchaseOrderItems).where(eq(schema.purchaseOrderItems.id, Number(data.itemId)));
      const poItem = poItems[0] as any;
      if (!poItem) continue;

      const newReceivedTotal = Number(poItem.receivedQuantity || 0) + Number(data.receivedQuantity);
      
      await db.update(schema.purchaseOrderItems)
        .set({ receivedQuantity: newReceivedTotal } as any)
        .where(eq(schema.purchaseOrderItems.id, poItem.id));

      if (newReceivedTotal < Number(poItem.expectedQuantity)) allReceived = false;

      if (Number(data.receivedQuantity) > 0) {
        await db.insert(schema.medicineBatches).values({
          tenantId,
          branchId,
          medicineId: poItem.medicineId,
          batchNumber: data.batchNumber || `PO-${id}-${Date.now()}`,
          quantity: Number(data.receivedQuantity),
          currentQuantity: Number(data.receivedQuantity),
          expiryDate: data.expiryDate ? new Date(data.expiryDate) : null,
          supplierId: poItem.supplierId || null,
        } as any);
      }
    }

    await db.update(schema.purchaseOrders)
      .set({ status: allReceived ? 'RECEIVED' : 'PARTIALLY_RECEIVED' } as any)
      .where(eq(schema.purchaseOrders.id, Number(id)));

    return res.json({ success: true });
  } catch (error: any) {
    return res.status(500).json({ error: `Backend crash: ${error.message}` });
  }
}