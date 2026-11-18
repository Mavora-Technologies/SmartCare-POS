import { Router, Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc, and } from 'drizzle-orm';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

// GET all active/filtered suppliers for the current tenant
router.get('/', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    const tenantId = req.body.tenantId || (req as any).user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

    const tenantSuppliers = await db.select()
      .from(schema.suppliers)
      .where(eq(schema.suppliers.tenantId, tenantId))
      .orderBy(desc(schema.suppliers.createdAt));

    return res.json(tenantSuppliers);
  } catch (error) {
    console.error('Error fetching suppliers:', error);
    return res.status(500).json({ error: 'Failed to fetch suppliers' });
  }
});

// POST register a new supplier
router.post('/', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    const tenantId = req.body.tenantId || (req as any).user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized context' });

    const { companyName, contactPerson, phone, email, taxPin, paymentTerms } = req.body;

    const newSupplier = await db.insert(schema.suppliers).values({
      tenantId,
      companyName,
      contactPerson,
      phone,
      email,
      taxPin,
      paymentTerms: paymentTerms || 'Net 30',
      isActive: true,
    }).returning();

    return res.status(201).json(newSupplier[0]);
  } catch (error: any) {
    console.error('Error creating supplier:', error.message);
    return res.status(500).json({ error: 'Failed to register supplier' });
  }
});

export default router;