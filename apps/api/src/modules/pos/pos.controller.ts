import { Request, Response } from 'express';
import { db } from '../../config/db';
import { sales, saleItems } from './pos.schema'; // Restored original local path
import { eq, and } from 'drizzle-orm';

export async function getSales(req: Request, res: Response) {
  try {
    const { tenantId, branchId } = req.body;
    
    const data = await db.select()
      .from(sales)
      .where(
        and(
          eq(sales.tenantId, tenantId),
          eq(sales.branchId, branchId)
        )
      );
      
    return res.status(200).json(data);
  } catch (error) {
    console.error('Get sales error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}

export async function createSale(req: Request, res: Response) {
  try {
    const { 
      tenantId, 
      branchId, 
      terminalId, 
      userId,     
      receiptNumber, 
      totalAmount, 
      items 
    } = req.body;

    if (!terminalId) {
      return res.status(400).json({ error: 'Terminal ID is required for POS transactions.' });
    }

    const newSale = await db.insert(sales).values({
      tenantId,
      branchId,
      terminalId,
      cashierId: userId,
      receiptNumber,
      subtotal: totalAmount.toString(), 
      total: totalAmount.toString(),
      paymentStatus: 'completed'
    }).returning();
    
    if (items && items.length > 0) {
      const saleItemsData = items.map((item: any) => ({
        saleId: newSale[0].id,
        medicineId: item.medicineId,
        batchId: item.batchId,
        quantity: item.quantity,
        unitSellingPrice: item.unitPrice.toString(),
        subtotal: item.subtotal.toString()
      }));
      await db.insert(saleItems).values(saleItemsData);
    }
    
    return res.status(201).json(newSale[0]);
  } catch (error) {
    console.error('Create sale error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}