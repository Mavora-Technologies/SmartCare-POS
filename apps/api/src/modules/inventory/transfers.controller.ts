import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc } from 'drizzle-orm';

// Fetch all Stock Transport Orders & Consignments for the authenticated tenant
export async function getStockTransportOrders(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized tenant context' });
    }

    // Fetch from stock_transport_orders table ensuring tenant isolation
    const orders = await db.select()
      .from(schema.stockTransportOrders)
      .where(eq(schema.stockTransportOrders.tenantId, tenantId))
      .orderBy(desc(schema.stockTransportOrders.dispatchedDate));

    return res.status(200).json(orders);
  } catch (error) {
    console.error('Failed to fetch STO consignments:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}

// Create a new Stock Transport Order securely
export async function createStockTransportOrder(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    const userId = req.user?.userId;

    if (!tenantId || !userId) {
      return res.status(401).json({ error: 'Unauthorized enterprise context' });
    }

    const { sourceBranch, destinationBranch, items, logisticsRef } = req.body;
    
    if (!sourceBranch || !destinationBranch || !items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Missing required STO routing or transfer items.' });
    }

    const stoNumber = `STO-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const valuation = items.reduce((acc, item) => acc + (Number(item.qty || 20) * 250), 0);

    const [newOrder] = await db.insert(schema.stockTransportOrders).values({
      tenantId,
      stoNumber,
      originBranch: sourceBranch,
      destinationBranch: destinationBranch,
      carrierFleet: 'KDA 412X',
      driverName: 'Fredrick Omondi',
      transferValuation: valuation.toString(),
      lossValuation: '0.00',
      status: 'PENDING',
      dispatchedDate: new Date(),
    } as any).returning();

    return res.status(201).json({ success: true, data: newOrder, message: 'Stock Transport Order raised successfully.' });
  } catch (error: any) {
    console.error('Create STO error:', error);
    return res.status(500).json({ error: error.message || 'Failed to create Stock Transport Order.' });
  }
}