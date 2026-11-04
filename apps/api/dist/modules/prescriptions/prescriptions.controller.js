"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPrescriptions = getPrescriptions;
exports.createPrescription = createPrescription;
const db_1 = require("../../config/db");
const prescriptions_schema_1 = require("./prescriptions.schema");
const drizzle_orm_1 = require("drizzle-orm");
async function getPrescriptions(req, res) {
    try {
        const tenantId = parseInt(req.body.tenantId);
        const data = await db_1.db.select().from(prescriptions_schema_1.prescriptions).where((0, drizzle_orm_1.eq)(prescriptions_schema_1.prescriptions.tenantId, tenantId));
        return res.status(200).json(data);
    }
    catch (error) {
        return res.status(500).json({ error: 'Internal Server Error' });
    }
}
async function createPrescription(req, res) {
    try {
        const tenantId = parseInt(req.body.tenantId);
        const { patientId, prescriberName, facility, items } = req.body;
        const newPrescription = await db_1.db.insert(prescriptions_schema_1.prescriptions).values({
            tenantId,
            patientId,
            prescriberName,
            facility
        }).returning();
        if (items && items.length > 0) {
            const pItemsData = items.map((item) => ({
                ...item,
                prescriptionId: newPrescription[0].id
            }));
            await db_1.db.insert(prescriptions_schema_1.prescriptionItems).values(pItemsData);
        }
        return res.status(201).json(newPrescription[0]);
    }
    catch (error) {
        return res.status(500).json({ error: 'Internal Server Error' });
    }
}
