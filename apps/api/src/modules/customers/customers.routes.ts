import { Router, Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc } from 'drizzle-orm';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const tenantCustomers = await db.select()
      .from(schema.customers)
      .where(eq(schema.customers.tenantId, tenantId))
      .orderBy(desc(schema.customers.createdAt));

    return res.json(tenantCustomers);
  } catch (error) {
    console.error('Error fetching customers:', error);
    return res.status(500).json({ error: 'Failed to fetch customers' });
  }
});

router.post('/', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const { fullName, phone, email } = req.body;
    if (!fullName || !phone) return res.status(400).json({ error: 'Name and phone required.' });

    const [newCustomer] = await db.insert(schema.customers).values({
      tenantId,
      name: fullName,
      phone,
      email: email || '',
      customerType: 'retail'
    }).returning();

    return res.status(201).json(newCustomer);
  } catch (error) {
    console.error('Error creating customer:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;