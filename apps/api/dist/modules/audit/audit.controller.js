"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAuditLogs = getAuditLogs;
const db_1 = require("../../config/db");
const audit_schema_1 = require("./audit.schema");
const drizzle_orm_1 = require("drizzle-orm");
async function getAuditLogs(req, res) {
    try {
        const tenantId = parseInt(req.body.tenantId);
        const data = await db_1.db.select().from(audit_schema_1.auditLogs)
            .where((0, drizzle_orm_1.eq)(audit_schema_1.auditLogs.tenantId, tenantId))
            .orderBy((0, drizzle_orm_1.desc)(audit_schema_1.auditLogs.createdAt));
        return res.status(200).json(data);
    }
    catch (error) {
        return res.status(500).json({ error: 'Internal Server Error' });
    }
}
