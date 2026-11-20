import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc } from 'drizzle-orm';

function resolveSupplierTenantId(req: Request): number {
  const user = (req as any).user || {};
  const raw = Number(
    user?.tenantId ?? user?.tenant_id ?? req.headers['x-tenant-id'] ?? req.body?.tenantId ?? 0
  );
  return !isNaN(raw) && raw > 0 ? raw : 0;
}

export async function getSuppliers(req: Request, res: Response) {
  try {
    const tenantId = resolveSupplierTenantId(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized tenant context' });
    }

    const tenantSuppliers = await db
      .select()
      .from(schema.suppliers)
      .where(eq(schema.suppliers.tenantId, tenantId))
      .orderBy(desc(schema.suppliers.createdAt));

    return res.status(200).json(tenantSuppliers);
  } catch (error: any) {
    console.error('Error fetching suppliers:', error.message);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}

export async function createSupplier(req: Request, res: Response) {
  try {
    const tenantId = resolveSupplierTenantId(req);
    if (!tenantId) {
      return res.status(401).json({ error: 'Unauthorized tenant context' });
    }

    const { companyName, contactPerson, phone, email, taxPin, paymentTerms } = req.body;

    const newSupplier = await db
      .insert(schema.suppliers)
      .values({
        tenantId,
        companyName,
        contactPerson,
        phone,
        email,
        taxPin,
        paymentTerms: paymentTerms || 'Net 30',
        isActive: true,
      })
      .returning();

    return res.status(201).json(newSupplier[0]);
  } catch (error: any) {
    console.error('Error creating supplier:', error.message);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}