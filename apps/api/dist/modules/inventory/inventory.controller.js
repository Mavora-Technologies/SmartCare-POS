"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getBatches = getBatches;
exports.createBatch = createBatch;
const db_1 = require("../../config/db");
const inventory_schema_1 = require("./inventory.schema"); // Restored original local path
const drizzle_orm_1 = require("drizzle-orm");
async function getBatches(req, res) {
    try {
        const { tenantId, branchId } = req.body;
        const data = await db_1.db.select()
            .from(inventory_schema_1.medicineBatches)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(inventory_schema_1.medicineBatches.tenantId, tenantId), (0, drizzle_orm_1.eq)(inventory_schema_1.medicineBatches.branchId, branchId)));
        return res.status(200).json(data);
    }
    catch (error) {
        console.error('Get batches error:', error);
        return res.status(500).json({ error: 'Internal Server Error' });
    }
}
async function createBatch(req, res) {
    try {
        const payload = { ...req.body };
        const newBatch = await db_1.db.insert(inventory_schema_1.medicineBatches).values(payload).returning();
        return res.status(201).json(newBatch[0]);
    }
    catch (error) {
        console.error('Create batch error:', error);
        return res.status(500).json({ error: 'Internal Server Error' });
    }
}
