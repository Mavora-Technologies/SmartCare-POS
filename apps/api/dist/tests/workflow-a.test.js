"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const supertest_1 = __importDefault(require("supertest"));
// Import your configured Express app and database connection
const index_1 = __importDefault(require("../index"));
const index_2 = require("../db/index"); // <-- Add /index here
const schema_1 = require("../db/schema");
const drizzle_orm_1 = require("drizzle-orm");
// Mock authentication/tenant middleware for testing
const TENANT_HEADERS = { 'x-tenant-id': '1', 'Authorization': 'Bearer test-token' };
describe('Workflow A: End-to-End Medicine Setup and Sale', () => {
    let createdMedicineId;
    const mockBatchNumber = `TEST-BATCH-${Date.now()}`;
    const initialQuantity = 100;
    const saleQuantity = 2;
    it('Step 1: Create Medicine & Set Price', async () => {
        const response = await (0, supertest_1.default)(index_1.default)
            .post('/api/medicines')
            .set(TENANT_HEADERS)
            .send({
            tenantId: 1,
            medicineName: 'E2E Test Amoxicillin 500mg',
            dosageForm: 'capsule',
            unitSellingPrice: 50.00,
            packSize: 100
        });
        expect(response.status).toBe(201);
        expect(response.body.id).toBeDefined();
        createdMedicineId = response.body.id;
    });
    it('Step 2: Receive Batch & Record Expiry', async () => {
        const response = await (0, supertest_1.default)(index_1.default)
            .post('/api/inventory/receive')
            .set(TENANT_HEADERS)
            .send({
            tenantId: 1,
            branchId: 1,
            medicineId: createdMedicineId,
            batchNumber: mockBatchNumber,
            expiryDate: '2028-12-31', // Valid future expiry
            quantity: initialQuantity,
            reference: 'PO-TEST-001'
        });
        expect(response.status).toBe(201);
    });
    it('Step 3: Process POS Checkout (M-Pesa Mock)', async () => {
        // Retrieve the generated batch ID
        const batchRecord = await index_2.db.select().from(schema_1.medicineBatches).where((0, drizzle_orm_1.eq)(schema_1.medicineBatches.batchNumber, mockBatchNumber));
        const batchId = batchRecord[0].id;
        const response = await (0, supertest_1.default)(index_1.default)
            .post('/api/pos/checkout')
            .set(TENANT_HEADERS)
            .send({
            tenantId: 1,
            branchId: 1,
            paymentMethod: 'mpesa',
            mpesaReference: 'OQ89TESTX', // Mocked provider reference
            items: [{
                    medicineId: createdMedicineId,
                    batchId: batchId,
                    quantity: saleQuantity,
                    unitSellingPrice: 50.00
                }]
        });
        expect(response.status).toBe(201);
        expect(response.body.message).toBe('Transaction successful');
    });
    it('Step 4: Verify Exact Batch Deduction & Inventory Update', async () => {
        // Verify specific batch quantity
        const batchRecord = await index_2.db.select().from(schema_1.medicineBatches).where((0, drizzle_orm_1.eq)(schema_1.medicineBatches.batchNumber, mockBatchNumber));
        expect(batchRecord[0].currentQuantity).toBe(initialQuantity - saleQuantity);
        // Verify branch inventory balance
        const inventoryRecord = await index_2.db.select().from(schema_1.inventoryBalances).where((0, drizzle_orm_1.eq)(schema_1.inventoryBalances.medicineId, createdMedicineId));
        expect(inventoryRecord[0].totalQuantity).toBe(initialQuantity - saleQuantity);
    });
});
