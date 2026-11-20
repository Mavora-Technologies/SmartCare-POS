import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc } from 'drizzle-orm';

function resolveOrderContext(req: Request) {
  const user = (req as any).user || {};
  const tenantId = Number(
    user?.tenantId ?? user?.tenant_id ?? req.headers['x-tenant-id'] ?? req.body?.tenantId ?? 0
  );
  const branchId = Number(
    user?.branchId ?? user?.branch_id ?? req.headers['x-branch-id'] ?? req.body?.branchId ?? 1
  );
  const userId = Number(user?.userId ?? user?.id ?? req.body?.userId ?? 1);
  return {
    tenantId: !isNaN(tenantId) && tenantId > 0 ? tenantId : 0,
    branchId: !isNaN(branchId) && branchId > 0 ? branchId : 1,
    userId: !isNaN(userId) && userId > 0 ? userId : 1,
  };
}

export async function getPurchaseOrders(req: Request, res: Response) {
  try {
    const { tenantId } = resolveOrderContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

    const orders = await db
      .select({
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

    const mappedOrders = orders.map((o) => {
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
    const { tenantId, branchId, userId } = resolveOrderContext(req);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

    const { supplierId, expectedDeliveryDate, items } = req.body;

    if (!supplierId || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Supplier and line items are required.' });
    }

    const poNumber = `PO-2026-${Math.floor(100000 + Math.random() * 900000)}`;

    let totalCost = 0;
    items.forEach((item: any) => {
      totalCost += (Number(item.quantity) || 1) * (Number(item.unitCost) || 0);
    });

    const formattedDeliveryDate = expectedDeliveryDate
      ? new Date(expectedDeliveryDate).toISOString().slice(0, 10)
      : null;

    const [newPo] = await db
      .insert(schema.purchaseOrders)
      .values({
        tenantId,
        branchId,
        supplierId: Number(supplierId),
        poNumber,
        status: 'draft',
        expectedDeliveryDate: formattedDeliveryDate,
        totalExpectedCost: totalCost.toFixed(2),
        createdBy: userId,
      })
      .returning();

    for (const item of items) {
      if (item.medicineId) {
        await db.insert(schema.purchaseOrderItems).values({
          purchaseOrderId: newPo.id,
          medicineId: Number(item.medicineId),
          expectedQuantity: Number(item.quantity) || 1,
          expectedUnitCost: (Number(item.unitCost) || 0).toFixed(2),
        });
      }
    }

    return res
      .status(201)
      .json({ success: true, message: 'Draft purchase order created successfully.', newPo });
  } catch (error: any) {
    console.error('Error creating purchase order:', error.message);
    return res.status(500).json({ error: error.message || 'Internal Server Error' });
  }
}