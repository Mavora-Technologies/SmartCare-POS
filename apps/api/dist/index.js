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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const helmet_1 = __importDefault(require("helmet"));
const dotenv = __importStar(require("dotenv"));
const dashboard_routes_1 = __importDefault(require("./modules/dashboard/dashboard.routes"));
const auth_routes_1 = __importDefault(require("./modules/auth/auth.routes"));
const medicines_routes_1 = __importDefault(require("./modules/medicines/medicines.routes"));
const inventory_routes_1 = __importDefault(require("./modules/inventory/inventory.routes"));
const pos_routes_1 = __importDefault(require("./modules/pos/pos.routes"));
const prescriptions_routes_1 = __importDefault(require("./modules/prescriptions/prescriptions.routes"));
const purchasing_routes_1 = __importDefault(require("./modules/purchasing/purchasing.routes"));
const insurance_routes_1 = __importDefault(require("./modules/insurance/insurance.routes"));
const shifts_routes_1 = __importDefault(require("./modules/shifts/shifts.routes"));
const reports_routes_1 = __importDefault(require("./modules/reports/reports.routes"));
const ai_routes_1 = __importDefault(require("./modules/ai/ai.routes"));
const customers_routes_1 = __importDefault(require("./modules/customers/customers.routes"));
const payments_routes_1 = __importDefault(require("./modules/payments/payments.routes"));
const audit_routes_1 = __importDefault(require("./modules/audit/audit.routes"));
const compliance_routes_1 = __importDefault(require("./modules/compliance/compliance.routes"));
const analytics_routes_1 = __importDefault(require("./modules/analytics/analytics.routes"));
const settings_routes_1 = __importDefault(require("./modules/settings/settings.routes"));
dotenv.config();
const app = (0, express_1.default)();
const PORT = process.env.PORT || 5000;
// 1. Parse JSON body FIRST so req.body is available for all subsequent middleware/routes
app.use(express_1.default.json());
app.use((0, helmet_1.default)({
    crossOriginResourcePolicy: { policy: "cross-origin" }
}));
// Fully open CORS to prevent any origin mismatch errors across Cloudflare previews and Vercel
app.use((0, cors_1.default)({
    origin: '*',
    credentials: false,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-tenant-id', 'x-branch-id', 'x-terminal-id', 'X-Requested-With', 'x-user-role']
}));
app.get('/', (req, res) => {
    res.status(200).json({ message: 'SmartCare POS API is running successfully' });
});
app.use('/api/auth', auth_routes_1.default);
app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', service: 'SmartCare POS API', timestamp: new Date() });
});
// Enterprise Middleware for Tenant -> Branch -> Terminal hierarchy
const requireEnterpriseContext = (req, res, next) => {
    const tenantId = req.headers['x-tenant-id'];
    const branchId = req.headers['x-branch-id'];
    if (!tenantId)
        return res.status(403).json({ error: 'Corporate tenant context missing.' });
    // For testing purposes during migration, default to branch 1 if frontend hasn't been updated yet
    if (!branchId)
        req.headers['x-branch-id'] = '1';
    if (!req.body)
        req.body = {};
    req.body.tenantId = parseInt(tenantId);
    req.body.branchId = parseInt(req.headers['x-branch-id'] || '1');
    if (req.headers['x-terminal-id']) {
        req.body.terminalId = parseInt(req.headers['x-terminal-id']);
    }
    else {
        req.body.terminalId = 1; // Default terminal for testing
    }
    // Default user ID for testing until auth is fully implemented
    req.body.userId = 1;
    next();
};
app.use('/api/dashboard', dashboard_routes_1.default);
app.use('/api/medicines', requireEnterpriseContext, medicines_routes_1.default);
app.use('/api/inventory', requireEnterpriseContext, inventory_routes_1.default);
app.use('/api/pos', requireEnterpriseContext, pos_routes_1.default);
app.use('/api/prescriptions', requireEnterpriseContext, prescriptions_routes_1.default);
app.use('/api/purchasing', requireEnterpriseContext, purchasing_routes_1.default);
app.use('/api/insurance', requireEnterpriseContext, insurance_routes_1.default);
app.use('/api/shifts', requireEnterpriseContext, shifts_routes_1.default);
app.use('/api/reports', requireEnterpriseContext, reports_routes_1.default);
app.use('/api/ai', requireEnterpriseContext, ai_routes_1.default);
app.use('/api/customers', requireEnterpriseContext, customers_routes_1.default);
app.use('/api/payments', requireEnterpriseContext, payments_routes_1.default);
app.use('/api/audit', requireEnterpriseContext, audit_routes_1.default);
app.use('/api/compliance', requireEnterpriseContext, compliance_routes_1.default);
app.use('/api/analytics', requireEnterpriseContext, analytics_routes_1.default);
app.use('/api/settings', requireEnterpriseContext, settings_routes_1.default);
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ error: 'Internal Server Error' });
});
if (process.env.NODE_ENV !== 'production') {
    app.listen(PORT, () => {
        console.log(`SmartCare API running on http://localhost:${PORT}`);
    });
}
exports.default = app;
