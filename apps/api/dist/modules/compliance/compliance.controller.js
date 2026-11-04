"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getComplianceEvents = getComplianceEvents;
const db_1 = require("../../config/db");
const compliance_schema_1 = require("./compliance.schema");
const drizzle_orm_1 = require("drizzle-orm");
async function getComplianceEvents(req, res) {
    try {
        const tenantId = parseInt(req.body.tenantId);
        const data = await db_1.db.select().from(compliance_schema_1.complianceEvents)
            .where((0, drizzle_orm_1.eq)(compliance_schema_1.complianceEvents.tenantId, tenantId))
            .orderBy((0, drizzle_orm_1.desc)(compliance_schema_1.complianceEvents.createdAt));
        return res.status(200).json(data);
    }
    catch (error) {
        return res.status(500).json({ error: 'Internal Server Error' });
    }
}
