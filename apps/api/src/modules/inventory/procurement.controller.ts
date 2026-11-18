import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc, and } from 'drizzle-orm';

export async function getPurchaseRequests(req: Request, res: Response) {
  try {
    const tenantId = req.body.tenantId || (req as any).user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

    // Fetch purchase orders / requests for the tenant
    const requests = await db.select({
      id: schema.purchaseOrders.id,
      poNumber: schema.purchaseOrders.poNumber,
      status: schema.purchaseOrders.status,
      expectedDeliveryDate: schema.purchaseOrders.expectedDeliveryDate,
      totalCost: schema.purchaseOrders.totalExpectedCost,
      createdAt: schema.purchaseOrders.createdAt,
      supplierName: schema.suppliers.companyName,
    })
    .from(schema.purchaseOrders)
    .leftJoin(schema.suppliers, eq(schema.purchaseOrders.supplierId, schema.suppliers.id))
    .where(eq(schema.purchaseOrders.tenantId, tenantId))
    .orderBy(desc(schema.purchaseOrders.createdAt));

    return res.json(requests);
  } catch (error: any) {
    console.error('Error fetching purchase requests:', error.message);
    return res.status(500).json({ error: 'Failed to fetch purchase requests' });
  }
}

export async function createPurchaseRequest(req: Request, res: Response) {
  try {
    const tenantId = req.body.tenantId || (req as any).user?.tenantId;
    const userId = req.body.userId || 1;
    const branchId = req.body.branchId || 1;

    if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

    const { targetDepartment, priority, items, notes } = req.body;

    // Generate unique PO / Requisition number
    const poNumber = `PR-2026-${Math.floor(1000 + Math.random() * 9000)}`;

    // Default to first available supplier if none provided
    const [defaultSupplier] = await db.select()
      .from(schema.suppliers)
      .where(eq(schema.suppliers.tenantId, tenantId))
      .limit(1);

    if (!defaultSupplier) {
      return res.status(400).json({ error: 'Please register at least one supplier before submitting requisitions.' });
    }

    // Insert purchase order header
    const [newPo] = await db.insert(schema.purchaseOrders).values({
      tenantId,
      branchId,
      supplierId: defaultSupplier.id,
      poNumber,
      status: 'pending',
      totalExpectedCost: '0.00', // Will calculate or accept from items
      createdBy: userId,
    }).returning();

    return res.status(201).json({ success: true, message: 'Purchase requisition submitted successfully.', newPo });
  } catch (error: any) {
    console.error('Error creating purchase requisition:', error.message);
    return res.status(500).json({ error: error.message || 'Internal Server Error' });
  }
}