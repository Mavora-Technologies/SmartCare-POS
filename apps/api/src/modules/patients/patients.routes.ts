import { Router, Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq } from 'drizzle-orm';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

// GET /api/patients - Dynamically merges patients and customers into a unified list
router.get('/', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || Number(req.headers['x-tenant-id']);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized' });

    const patientsList = await db.select()
      .from(schema.patients)
      .where(eq(schema.patients.tenantId, tenantId));

    const customersList = await db.select()
      .from(schema.customers)
      .where(eq(schema.customers.tenantId, tenantId));

    // Map customers safely supporting both fullName and name schema definitions
    const mappedCustomers = customersList.map((c: any) => ({
      id: c.id,
      name: c.fullName || c.name || 'Customer',
      phone: c.phone,
      isCustomerRecord: true
    }));

    const unifiedDirectory = [...patientsList, ...mappedCustomers];

    return res.json(unifiedDirectory);
  } catch (error) {
    console.error('Unified patient fetch error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
});

export default router;