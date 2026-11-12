import { Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { eq, and, desc } from 'drizzle-orm';

// --- 1. GET ALL CLAIMS ---
export async function getClaims(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });

    // Join claims with patients and providers to return the string names for the frontend
    const claims = await db.select({
      id: schema.insuranceClaims.id,
      patientName: schema.patients.name,
      insuranceProvider: schema.insuranceProviders.providerName,
      policyNumber: schema.insuranceClaims.policyNumber,
      claimAmount: schema.insuranceClaims.claimAmount,
      status: schema.insuranceClaims.status,
      submittedAt: schema.insuranceClaims.createdAt,
    })
    .from(schema.insuranceClaims)
    .leftJoin(schema.patients, eq(schema.insuranceClaims.patientId, schema.patients.id))
    .leftJoin(schema.insuranceProviders, eq(schema.insuranceClaims.providerId, schema.insuranceProviders.id))
    .where(eq(schema.insuranceClaims.tenantId, tenantId))
    .orderBy(desc(schema.insuranceClaims.createdAt));

    return res.json(claims);
  } catch (error: any) {
    console.error('CLAIMS FETCH ERROR:', error);
    return res.status(500).json({ error: `Backend crash: ${error.message}` });
  }
}

// --- 2. SUBMIT NEW CLAIM ---
export async function createClaim(req: Request, res: Response) {
  try {
    const tenantId = req.user?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized enterprise context' });

    const branchIdRaw = req.headers['x-branch-id'];
    const branchId = branchIdRaw ? Number(branchIdRaw) : 1;

    const { patientName, insuranceProvider, policyNumber, claimAmount } = req.body;

    if (!patientName || !insuranceProvider || !policyNumber || !claimAmount) {
      return res.status(400).json({ error: 'All fields are required.' });
    }

    // 1. Smart lookup: Find or Create Patient
    let patientId;
    const existingPatients = await db.select().from(schema.patients)
      .where(and(eq(schema.patients.tenantId, tenantId), eq(schema.patients.name, patientName)));
    
    if (existingPatients.length > 0) {
      patientId = existingPatients[0].id;
    } else {
      const [newPatient] = await db.insert(schema.patients).values({
        tenantId, name: patientName
      }).returning();
      patientId = newPatient.id;
    }

    // 2. Smart lookup: Find or Create Provider
    let providerId;
    const existingProviders = await db.select().from(schema.insuranceProviders)
      .where(and(eq(schema.insuranceProviders.tenantId, tenantId), eq(schema.insuranceProviders.providerName, insuranceProvider)));
    
    if (existingProviders.length > 0) {
      providerId = existingProviders[0].id;
    } else {
      const [newProvider] = await db.insert(schema.insuranceProviders).values({
        tenantId, providerName: insuranceProvider
      }).returning();
      providerId = newProvider.id;
    }

    // 3. Insert Claim linking the strict IDs
    const [newClaim] = await db.insert(schema.insuranceClaims).values({
      tenantId,
      branchId,
      providerId,
      patientId,
      policyNumber,
      claimAmount: String(claimAmount),
      status: 'PENDING'
    } as any).returning();

    return res.status(201).json(newClaim);
  } catch (error: any) {
    console.error('CLAIM CREATE ERROR:', error);
    return res.status(500).json({ error: `Backend crash: ${error.message}` });
  }
}