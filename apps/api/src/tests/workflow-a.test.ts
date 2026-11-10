import request from 'supertest';
import express from 'express';
import app from '../index'; 
// FIXED: Points to the consolidated secure database connection
import { db } from '../config/db'; 
import { medicineBatches, inventoryBalances } from '../db/schema';
import { eq } from 'drizzle-orm';

const TENANT_HEADERS = { 'Authorization': 'Bearer test-token' };

describe('Workflow A: End-to-End Medicine Setup and Sale', () => {
  let createdMedicineId: number;
  const mockBatchNumber = `TEST-BATCH-${Date.now()}`;
  const initialQuantity = 100;
  const saleQuantity = 2;

  it('Step 1: Create Medicine & Set Price', async () => {
    const response = await request(app)
      .post('/api/medicines')
      .set(TENANT_HEADERS)
      .send({
        medicineName: 'E2E Test Amoxicillin 500mg',
        dosageForm: 'capsule',
        unitSellingPrice: 50.00,
        packSize: 100
      });

    expect(response.status).toBe(201);
    expect(response.body.data.id).toBeDefined();
    createdMedicineId = response.body.data.id;
  });

  it('Step 2: Receive Batch & Record Expiry', async () => {
    const response = await request(app)
      .post('/api/inventory/receive')
      .set(TENANT_HEADERS)
      .send({
        medicineId: createdMedicineId,
        batchNumber: mockBatchNumber,
        expiryDate: '2028-12-31', 
        quantity: initialQuantity,
        reference: 'PO-TEST-001'
      });

    expect(response.status).toBe(201);
  });

  it('Step 3: Process POS Checkout (M-Pesa Mock)', async () => {
    const batchRecord = await db.select().from(medicineBatches).where(eq(medicineBatches.batchNumber, mockBatchNumber));
    const batchId = batchRecord[0].id;

    const response = await request(app)
      .post('/api/pos/sales')
      .set(TENANT_HEADERS)
      .send({
        paymentMethod: 'mpesa',
        mpesaReference: 'OQ89TESTX', 
        items: [{
          medicineId: createdMedicineId,
          batchId: batchId,
          quantity: saleQuantity,
          unitPrice: 50.00
        }]
      });

    expect(response.status).toBe(201);
    expect(response.body.message).toBe('Checkout completed securely.');
  });

  it('Step 4: Verify Exact Batch Deduction & Inventory Update', async () => {
    const batchRecord = await db.select().from(medicineBatches).where(eq(medicineBatches.batchNumber, mockBatchNumber));
    expect(batchRecord[0].currentQuantity).toBe(initialQuantity - saleQuantity);
  });
});