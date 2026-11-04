"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPayments = getPayments;
exports.processPayment = processPayment;
const db_1 = require("../../config/db");
const payments_schema_1 = require("./payments.schema");
const drizzle_orm_1 = require("drizzle-orm");
async function getPayments(req, res) {
    try {
        const tenantId = parseInt(req.body.tenantId);
        const data = await db_1.db.select().from(payments_schema_1.paymentTransactions)
            .where((0, drizzle_orm_1.eq)(payments_schema_1.paymentTransactions.tenantId, tenantId))
            .orderBy((0, drizzle_orm_1.desc)(payments_schema_1.paymentTransactions.createdAt));
        return res.status(200).json(data);
    }
    catch (error) {
        return res.status(500).json({ error: 'Internal Server Error' });
    }
}
async function processPayment(req, res) {
    try {
        const tenantId = parseInt(req.body.tenantId);
        const payload = { ...req.body, tenantId };
        const newPayment = await db_1.db.insert(payments_schema_1.paymentTransactions).values(payload).returning();
        return res.status(201).json(newPayment[0]);
    }
    catch (error) {
        return res.status(500).json({ error: 'Internal Server Error' });
    }
}
