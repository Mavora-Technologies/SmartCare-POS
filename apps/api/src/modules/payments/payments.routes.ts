import { Router, Request, Response } from 'express';
import { db } from '../../config/db'; 
import * as schema from '../../db/schema';
import { sql, desc, eq } from 'drizzle-orm';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const payments = await db.select({
      id: schema.payments.id,
      saleId: schema.payments.saleId,
      paymentMethod: schema.payments.paymentMethod,
      amount: schema.payments.amount,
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

export default router;