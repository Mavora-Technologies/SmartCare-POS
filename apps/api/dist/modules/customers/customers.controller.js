"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCustomers = getCustomers;
exports.createCustomer = createCustomer;
const db_1 = require("../../config/db");
const customers_schema_1 = require("./customers.schema");
const drizzle_orm_1 = require("drizzle-orm");
async function getCustomers(req, res) {
    try {
        const tenantId = parseInt(req.body.tenantId);
        const data = await db_1.db.select().from(customers_schema_1.customers).where((0, drizzle_orm_1.eq)(customers_schema_1.customers.tenantId, tenantId));
        return res.status(200).json(data);
    }
    catch (error) {
        return res.status(500).json({ error: 'Internal Server Error' });
    }
}
async function createCustomer(req, res) {
    try {
        const tenantId = parseInt(req.body.tenantId);
        const payload = { ...req.body, tenantId };
        const newCustomer = await db_1.db.insert(customers_schema_1.customers).values(payload).returning();
        return res.status(201).json(newCustomer[0]);
    }
    catch (error) {
        return res.status(500).json({ error: 'Internal Server Error' });
    }
}
