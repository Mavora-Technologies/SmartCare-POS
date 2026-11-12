import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, desc } from 'drizzle-orm';
import { recordAuditLog } from '../../utils/audit.logger';

export async function getCustomers(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || Number(req.headers['x-tenant-id']);
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const data = await db.select()
      .from(schema.customers)
      .where(eq(schema.customers.tenantId, tenantId))
      .orderBy(desc(schema.customers.createdAt));

    // Map rows to normalize property names for the frontend if needed
    const normalizedData = data.map((c: any) => ({
      ...c,
      fullName: c.name || c.fullName, // Support both for safety
    }));

    return res.status(200).json(normalizedData);
  } catch (error: any) {
    console.error('Get customers error:', error);
    return res.status(500).json({ error: 'Internal Server Error' });
  }
}

export async function createCustomer(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId || Number(req.headers['x-tenant-id']);
    const userId = req.user?.userId || 1;
    const branchId = req.user?.branchId || Number(req.headers['x-branch-id']) || 1;

    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const { fullName, phone, email } = req.body;
    if (!fullName || !phone) {
      return res.status(400).json({ error: 'Full name and phone number are required.' });
    }

    let newCustomer: any;

    // Use a database transaction to dynamically bridge Customer and Patient records simultaneously
    await db.transaction(async (tx) => {
      // 1. Insert into customers table (using exact schema property: `name`)
      const customerInsert = await tx.insert(schema.customers).values({
        tenantId,
        name: fullName,
        phone,
        email: email || '',
        customerType: 'patient-retail'
      } as any).returning();
      
      newCustomer = customerInsert[0];
      // Normalize response object for frontend consumption
      newCustomer.fullName = newCustomer.name || fullName;

      // 2. Dynamically mirror/connect to the patients table so they are unified entities
      try {
        await tx.insert(schema.patients).values({
          tenantId,
          name: fullName,
          phone,
          patientIdentifier: `PAT-CUST-${newCustomer.id}`
        } as any);
      } catch (patientErr) {
        console.warn('Patient sync mirror note (non-fatal):', patientErr);
      }

      // 3. Record audit trail entry
      await recordAuditLog({
        tenantId,
        branchId,
        userId: Number(userId),
        action: 'CREATE',
        recordType: 'CUSTOMER_PATIENT',
        recordId: newCustomer.id,
        details: { fullName, phone, email }
      });
    });
    
    return res.status(201).json(newCustomer);
  } catch (error: any) {
    console.error('Error creating customer/patient bridge:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
}