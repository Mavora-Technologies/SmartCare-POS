"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSales = getSales;
exports.createSale = createSale;
const db_1 = require("../../config/db");
const pos_schema_1 = require("./pos.schema"); // Restored original local path
const drizzle_orm_1 = require("drizzle-orm");
async function getSales(req, res) {
    try {
        const { tenantId, branchId } = req.body;
        const data = await db_1.db.select()
            .from(pos_schema_1.sales)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(pos_schema_1.sales.tenantId, tenantId), (0, drizzle_orm_1.eq)(pos_schema_1.sales.branchId, branchId)));
        return res.status(200).json(data);
    }
    catch (error) {
        console.error('Get sales error:', error);
        return res.status(500).json({ error: 'Internal Server Error' });
    }
}
async function createSale(req, res) {
    try {
        const { tenantId, branchId, terminalId, userId, receiptNumber, totalAmount, items } = req.body;
        if (!terminalId) {
            return res.status(400).json({ error: 'Terminal ID is required for POS transactions.' });
        }
        const newSale = await db_1.db.insert(pos_schema_1.sales).values({
            tenantId,
            branchId,
            terminalId,
            cashierId: userId,
            receiptNumber,
            subtotal: totalAmount.toString(),
            total: totalAmount.toString(),
            paymentStatus: 'completed'
        }).returning();
        if (items && items.length > 0) {
            const saleItemsData = items.map((item) => ({
                saleId: newSale[0].id,
                medicineId: item.medicineId,
                batchId: item.batchId,
                quantity: item.quantity,
                unitSellingPrice: item.unitPrice.toString(),
                subtotal: item.subtotal.toString()
            }));
            await db_1.db.insert(pos_schema_1.saleItems).values(saleItemsData);
        }
        return res.status(201).json(newSale[0]);
    }
    catch (error) {
        console.error('Create sale error:', error);
        return res.status(500).json({ error: 'Internal Server Error' });
    }
}
