"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const db_1 = require("../../db");
const schema = __importStar(require("../../db/schema"));
const drizzle_orm_1 = require("drizzle-orm");
const router = (0, express_1.Router)();
router.post('/sales', async (req, res) => {
    const tenantId = parseInt(req.headers['x-tenant-id']) || 1;
    const { receiptNumber, totalAmount, paymentMethod, items } = req.body;
    try {
        await db_1.db.transaction(async (tx) => {
            // 1. Create the main Sale record and capture its generated ID
            const [newSale] = await tx.insert(schema.sales).values({
                tenantId,
                branchId: 1,
                cashierId: 1,
                receiptNumber,
                subtotal: totalAmount.toString(),
                total: totalAmount.toString(),
                paymentStatus: 'completed'
            }).returning();
            const saleIdNum = Number(newSale.id);
            // 2. Insert Sale Items & Deduct Inventory Batches
            for (const item of items) {
                await tx.insert(schema.saleItems).values({
                    saleId: saleIdNum,
                    medicineId: item.medicineId,
                    batchId: item.batchId,
                    quantity: item.quantity,
                    unitSellingPrice: item.unitPrice.toString(),
                    subtotal: item.subtotal.toString(),
                });
                await tx.execute((0, drizzle_orm_1.sql) `UPDATE medicine_batches 
              SET current_quantity = current_quantity - ${item.quantity} 
              WHERE id = ${item.batchId}`);
            }
            // 3. Record the Payment matching the strict schema properties only
            await tx.insert(schema.payments).values({
                saleId: saleIdNum,
                paymentMethod: paymentMethod,
                amount: totalAmount.toString(),
                status: 'completed'
            });
        });
        res.status(201).json({ success: true, message: 'Checkout successful' });
    }
    catch (error) {
        console.error('Checkout error:', error);
        res.status(500).json({ error: error.message });
    }
});
exports.default = router;
