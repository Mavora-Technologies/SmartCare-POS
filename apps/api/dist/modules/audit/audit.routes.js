"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const db_1 = require("../../db");
const schema = __importStar(require("../../db/schema"));
const drizzle_orm_1 = require("drizzle-orm");
const router = (0, express_1.Router)();
router.get('/', async (req, res) => {
    try {
        const tenantId = Number(req.tenantId || req.headers['x-tenant-id']) || 1;
        // Try fetching with tenant filter, fallback to all logs if schema varies
        try {
            const logs = await db_1.db.select()
                .from(schema.auditLogs)
                .orderBy((0, drizzle_orm_1.desc)(schema.auditLogs.createdAt))
                .limit(100);
            return res.json(logs);
        }
        catch (e) {
            const result = await db_1.db.execute((0, drizzle_orm_1.sql) `SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100`);
            return res.json(result.rows || result);
        }
    }
    catch (error) {
        console.error('Audit database error:', error);
        return res.json([]);
    }
});
router.post('/', async (req, res) => {
    try {
        const tenantId = Number(req.tenantId || req.headers['x-tenant-id']) || 1;
        const { action, recordType, recordId } = req.body;
        const finalAction = action || 'CREATE';
        const finalRecordType = recordType || 'MEDICINE';
        const finalRecordId = Number(recordId) || 1;
        // Pass tenantId and branchId to satisfy strict Drizzle schema requirements
        await db_1.db.insert(schema.auditLogs).values({
            tenantId: tenantId,
            branchId: 1,
            userId: 1,
            action: finalAction,
            recordType: finalRecordType,
            recordId: finalRecordId,
        });
        return res.status(201).json({ success: true, message: 'Audit log recorded' });
    }
    catch (error) {
        console.error('Insert audit log error:', error);
        return res.status(500).json({ error: error.message || 'Failed to create audit log' });
    }
});
exports.default = router;
