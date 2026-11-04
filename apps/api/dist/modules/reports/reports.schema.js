"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.reportQuerySchema = void 0;
const zod_1 = require("zod");
exports.reportQuerySchema = zod_1.z.object({
    type: zod_1.z.enum(['sales', 'inventory', 'financial', 'insurance']).optional().default('sales'),
    startDate: zod_1.z.string().optional(),
    endDate: zod_1.z.string().optional(),
});
