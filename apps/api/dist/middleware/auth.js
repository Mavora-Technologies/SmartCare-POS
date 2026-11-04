"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireEnterpriseContext = void 0;
const requireEnterpriseContext = (req, res, next) => {
    const tenantId = req.headers['x-tenant-id'];
    const branchId = req.headers['x-branch-id'];
    if (!tenantId)
        return res.status(403).json({ error: 'Corporate tenant context missing.' });
    if (!branchId)
        return res.status(403).json({ error: 'Branch location context missing.' });
    if (!req.body)
        req.body = {};
    req.body.tenantId = parseInt(tenantId);
    req.body.branchId = parseInt(branchId);
    // Terminal ID is required for POS routes, optional for back-office admin
    if (req.headers['x-terminal-id']) {
        req.body.terminalId = parseInt(req.headers['x-terminal-id']);
    }
    // Simulate active user session (Replace with actual JWT decoding later)
    req.body.userId = 1;
    next();
};
exports.requireEnterpriseContext = requireEnterpriseContext;
