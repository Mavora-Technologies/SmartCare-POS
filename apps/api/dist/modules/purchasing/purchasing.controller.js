"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSuppliers = getSuppliers;
exports.createSupplier = createSupplier;
const db_1 = require("../../config/db");
const purchasing_schema_1 = require("./purchasing.schema");
const drizzle_orm_1 = require("drizzle-orm");
async function getSuppliers(req, res) {
    try {
        const tenantId = parseInt(req.body.tenantId);
        const data = await db_1.db.select().from(purchasing_schema_1.suppliers).where((0, drizzle_orm_1.eq)(purchasing_schema_1.suppliers.tenantId, tenantId));
        return res.status(200).json(data);
    }
    catch (error) {
        return res.status(500).json({ error: 'Internal Server Error' });
    }
}
async function createSupplier(req, res) {
    try {
        const tenantId = parseInt(req.body.tenantId);
        const payload = { ...req.body, tenantId };
        const newSupplier = await db_1.db.insert(purchasing_schema_1.suppliers).values(payload).returning();
        return res.status(201).json(newSupplier[0]);
    }
    catch (error) {
        return res.status(500).json({ error: 'Internal Server Error' });
    }
}
