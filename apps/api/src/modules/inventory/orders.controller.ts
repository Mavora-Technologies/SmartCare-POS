import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc } from 'drizzle-orm';

export async function getPurchaseOrders(req: Request, res: Response) {
  try {
    const tenantId = req.body.tenantId || (req as any).user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

    const orders = await db.select({
      id: schema.purchaseOrders.id,
      poNumber: schema.purchaseOrders.poNumber,
      status: schema.purchaseOrders.status,
      expectedDeliveryDate: schema.purchaseOrders.expectedDeliveryDate,
      totalExpectedCost: schema.purchaseOrders.totalExpectedCost,
      createdAt: schema.purchaseOrders.createdAt,
      supplierName: schema.suppliers.companyName,
      paymentTerms: schema.suppliers.paymentTerms,
    })
    .from(schema.purchaseOrders)
    .leftJoin(schema.suppliers, eq(schema.purchaseOrders.supplierId, schema.suppliers.id))
    .where(eq(schema.purchaseOrders.tenantId, tenantId))
    .orderBy(desc(schema.purchaseOrders.createdAt));

    // Map data to include calculated VAT (16%) for pharmacy compliance
    const mappedOrders = orders.map(o => {
      const subtotal = Number(o.totalExpectedCost || 0);
      const vat = subtotal * 0.16;
      return {
        ...o,
        vatTax: vat.toFixed(2),
        grandTotal: (subtotal + vat).toFixed(2),
        paymentTerms: o.paymentTerms || 'NET 30',
      };
    });

    return res.json(mappedOrders);
  } catch (error: any) {
    console.error('Error fetching purchase orders:', error.message);
    return res.status(500).json({ error: 'Failed to fetch purchase orders' });
  }
}

export async function createPurchaseOrder(req: Request, res: Response) {
  try {
    const tenantId = req.body.tenantId || (req as any).user?.tenantId;
    const userId = req.body.userId || 1;
    const branchId = req.body.branchId || 1;

    if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

    const { supplierId, expectedDeliveryDate, items, deliveryInstructions } = req.body;

    if (!supplierId || !items || items.length === 0) {
      return res.status(400).json({ error: 'Supplier and line items are required.' });
    }

    const poNumber = `PO-2026-${Math.floor(100000 + Math.random() * 900000)}`;

    // Calculate total expected cost from items
    let totalCost = 0;
    items.forEach((item: any) => {
      totalCost += (Number(item.quantity) || 1) * (Number(item.unitCost) || 0);
    });

    // FIX: Format expectedDeliveryDate as string to match schema definition cleanly
    const formattedDeliveryDate = expectedDeliveryDate ? new Date(expectedDeliveryDate).toISOString().slice(0, 10) : null;

    // Insert Purchase Order Header
    const [newPo] = await db.insert(schema.purchaseOrders).values({
      tenantId,
      branchId,
      supplierId: parseInt(supplierId, 10),
      poNumber,
      status: 'draft',
      expectedDeliveryDate: formattedDeliveryDate,
      totalExpectedCost: totalCost.toFixed(2),
      createdBy: userId,
    } as any).returning();

    // Insert Purchase Order Line Items
    for (const item of items) {
      await db.insert(schema.purchaseOrderItems).values({
        purchaseOrderId: newPo.id,
        medicineId: parseInt(item.medicineId, 10),
        expectedQuantity: parseInt(item.quantity, 10) || 1,
        expectedUnitCost: (Number(item.unitCost) || 0).toFixed(2),
      });
    }

    return res.status(201).json({ success: true, message: 'Draft purchase order created successfully.', newPo });
  } catch (error: any) {
    console.error('Error creating purchase order:', error.message);
    return res.status(500).json({ error: error.message || 'Internal Server Error' });
  }
}