"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getShifts = getShifts;
exports.startShift = startShift;
exports.endShift = endShift;
const db_1 = require("../../config/db");
const shifts_schema_1 = require("./shifts.schema");
const drizzle_orm_1 = require("drizzle-orm");
async function getShifts(req, res) {
    try {
        const tenantId = parseInt(req.body.tenantId);
        const data = await db_1.db.select().from(shifts_schema_1.cashierShifts).where((0, drizzle_orm_1.eq)(shifts_schema_1.cashierShifts.tenantId, tenantId));
        return res.status(200).json(data);
    }
    catch (error) {
        return res.status(500).json({ error: 'Internal Server Error' });
    }
}
async function startShift(req, res) {
    try {
        const tenantId = parseInt(req.body.tenantId);
        const payload = { ...req.body, tenantId };
        const newShift = await db_1.db.insert(shifts_schema_1.cashierShifts).values(payload).returning();
        return res.status(201).json(newShift[0]);
    }
    catch (error) {
        return res.status(500).json({ error: 'Internal Server Error' });
    }
}
async function endShift(req, res) {
    try {
        const tenantId = parseInt(req.body.tenantId);
        const shiftId = parseInt(req.params.id);
        const { actualCash } = req.body;
        const updatedShift = await db_1.db.update(shifts_schema_1.cashierShifts)
            .set({
            endTime: new Date(),
            actualCash: actualCash ? actualCash.toString() : "0",
            status: 'closed'
        })
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(shifts_schema_1.cashierShifts.id, shiftId), (0, drizzle_orm_1.eq)(shifts_schema_1.cashierShifts.tenantId, tenantId)))
            .returning();
        return res.status(200).json(updatedShift[0]);
    }
    catch (error) {
        return res.status(500).json({ error: 'Internal Server Error' });
    }
}
