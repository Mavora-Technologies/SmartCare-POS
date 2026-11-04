"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getMedicines = getMedicines;
const db_1 = require("../../config/db");
const medicines_schema_1 = require("./medicines.schema");
const drizzle_orm_1 = require("drizzle-orm");
async function getMedicines(req, res) {
    try {
        const tenantIdHeader = req.headers['x-tenant-id'];
        const tenantId = parseInt(tenantIdHeader || req.body.tenantId || '1');
        // Fix: Safely normalize req.query.status whether it's a string, array, or undefined
        const rawStatus = req.query.status;
        const statusQuery = typeof rawStatus === 'string'
            ? rawStatus
            : Array.isArray(rawStatus) && typeof rawStatus[0] === 'string'
                ? rawStatus[0]
                : 'ACTIVE';
        const data = await db_1.db.select()
            .from(medicines_schema_1.medicines)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(medicines_schema_1.medicines.tenantId, tenantId), (0, drizzle_orm_1.eq)(medicines_schema_1.medicines.status, statusQuery)));
        return res.status(200).json(data);
    }
    catch (error) {
        console.error('Get medicines error:', error);
        return res.status(500).json({ error: 'Internal Server Error' });
    }
}
