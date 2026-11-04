"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.analyticsQuerySchema = void 0;
const zod_1 = require("zod");
exports.analyticsQuerySchema = zod_1.z.object({
    period: zod_1.z.enum(['day', 'week', 'month', 'year']).optional().default('week'),
});
