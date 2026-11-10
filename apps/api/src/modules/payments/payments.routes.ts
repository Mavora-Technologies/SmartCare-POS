import { Router, Request, Response } from 'express';
// FIXED IMPORT PATH: Points to the consolidated config/db.ts
import { db } from '../../config/db'; 
import * as schema from '../../db/schema';
import { sql, desc, eq } from 'drizzle-orm';

const router = Router();

// GET all payments (isolated by tenant via sales join)
router.get('/', async (req: Request, res: Response) => {
  try {
    const tenantId = Number((req as any).user?.tenantId || req.headers['x-tenant-id']);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized tenant context' });
    }

    const payments = await db.select({
      id: schema.payments.id,
      saleId: schema.payments.saleId,
      paymentMethod: schema.payments.paymentMethod,
      amount: schema.payments.amount,
      providerReference: schema.payments.providerReference,
      status: schema.payments.status,
      createdAt: schema.payments.createdAt
    })
      .from(schema.payments)
      .innerJoin(schema.sales, eq(schema.payments.saleId, schema.sales.id))
      .where(eq(schema.sales.tenantId, tenantId))
      .orderBy(desc(schema.payments.createdAt));

    return res.json(payments);
  } catch (error) {
    console.error('Database get error:', error);
    return res.json([]);
  }
});

// POST route using raw SQL matching the exact database columns
router.post('/', async (req: Request, res: Response) => {
  try {
    const tenantId = Number((req as any).user?.tenantId || req.headers['x-tenant-id']);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized tenant context' });
    }

    let { totalAmount, paymentMethod, status } = req.body;

    const finalStatus = status || 'completed';
    const finalMethod = paymentMethod || 'Cash';
    const finalAmount = Number(totalAmount) || 0;

    await db.execute(
      sql`INSERT INTO payments (sale_id, amount, payment_method, status) 
          VALUES (1, ${finalAmount.toString()}, ${finalMethod}, ${finalStatus})`
    );

    return res.status(201).json({ success: true, message: 'Payment recorded successfully' });
  } catch (error: any) {
    console.error('Insert payment error:', error);
    return res.status(500).json({ error: error.message || 'Failed to save payment' });
  }
});

export default router;