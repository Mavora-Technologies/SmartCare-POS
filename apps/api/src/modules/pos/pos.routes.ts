import { Router } from 'express';
import { db } from '../../config/db'; 
import * as schema from '../../db/schema';
import { sql } from 'drizzle-orm';
import { requireEnterpriseContext } from '../../middleware/auth/rbac'; 

const router = Router();

router.post('/sales', requireEnterpriseContext, async (req, res) => {
  const { tenantId, branchId, terminalId, userId, receiptNumber, totalAmount, paymentMethod, items } = req.body;

  try {
    await db.transaction(async (tx) => {
      const [newSale] = await tx.insert(schema.sales).values({
        tenantId,
        branchId,
        terminalId: terminalId || 1, 
        cashierId: userId || 1,      
        receiptNumber,
        subtotal: totalAmount.toString(),
        total: totalAmount.toString(),
        paymentStatus: 'completed'
      }).returning();

      const saleIdNum = Number(newSale.id);

      for (const item of items) {
        await tx.insert(schema.saleItems).values({
          saleId: saleIdNum,
          medicineId: item.medicineId,
          batchId: item.batchId,
          quantity: item.quantity,
          unitSellingPrice: item.unitPrice.toString(),
          subtotal: item.subtotal.toString(),
        });

        await tx.execute(
          sql`UPDATE medicine_batches 
              SET current_quantity = current_quantity - ${item.quantity} 
              WHERE id = ${item.batchId} AND tenant_id = ${tenantId}` 
        );
      }

      await tx.insert(schema.payments).values({
        saleId: saleIdNum,
        paymentMethod: paymentMethod,
        amount: totalAmount.toString(),
        status: 'completed'
      });
    });

    res.status(201).json({ success: true, message: 'Checkout successful' });
  } catch (error: any) {
    console.error('Checkout error:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;