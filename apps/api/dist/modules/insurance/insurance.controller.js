"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getProviders = getProviders;
exports.createProvider = createProvider;
const db_1 = require("../../config/db");
const insurance_schema_1 = require("./insurance.schema");
const drizzle_orm_1 = require("drizzle-orm");
async function getProviders(req, res) {
    try {
        const tenantId = parseInt(req.body.tenantId);
        const data = await db_1.db.select().from(insurance_schema_1.insuranceProviders).where((0, drizzle_orm_1.eq)(insurance_schema_1.insuranceProviders.tenantId, tenantId));
        return res.status(200).json(data);
    }
    catch (error) {
        return res.status(500).json({ error: 'Internal Server Error' });
    }
}
async function createProvider(req, res) {
    try {
        const tenantId = parseInt(req.body.tenantId);
        const payload = { ...req.body, tenantId };
        const newProvider = await db_1.db.insert(insurance_schema_1.insuranceProviders).values(payload).returning();
        return res.status(201).json(newProvider[0]);
    }
    catch (error) {
        return res.status(500).json({ error: 'Internal Server Error' });
    }
}
