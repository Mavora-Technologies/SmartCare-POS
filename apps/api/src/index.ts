import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import * as dotenv from 'dotenv';
import jwt from 'jsonwebtoken';

// Route Imports
import dashboardRoutes from './modules/dashboard/dashboard.routes';
import authRoutes from './modules/auth/auth.routes';
import medicinesRoutes from './modules/medicines/medicines.routes';
import inventoryRoutes from './modules/inventory/inventory.routes';
import posRoutes from './modules/pos/pos.routes';
import prescriptionsRoutes from './modules/prescriptions/prescriptions.routes';
import purchasingRoutes from './modules/purchasing/purchasing.routes';
import insuranceRoutes from './modules/insurance/insurance.routes';
import reportsRoutes from './modules/reports/reports.routes';
import aiRoutes from './modules/ai/ai.routes';
import customersRoutes from './modules/customers/customers.routes';
import paymentsRoutes from './modules/payments/payments.routes';
import auditLogRoutes from './modules/audit/audit.routes';
import complianceRoutes from './modules/compliance/compliance.routes';
import analyticsRoutes from './modules/analytics/analytics.routes';
import settingsRoutes from './modules/settings/settings.routes';
import branchRoutes from './modules/branches/branches.routes';
import hrmRoutes from './modules/hrm/hrm.routes';
import movementRoutes from './modules/inventory/movements.routes';
import stockAuditRoutes from './modules/inventory/audits.routes';
import transferRoutes from './modules/inventory/transfers.routes';
import procurementRoutes from './modules/inventory/procurement.routes';
import notificationsRoutes from './modules/notifications/notifications.routes';
import patientsRoutes from './modules/patients/patients.routes';
import employeesRoutes from './modules/employees/employees.routes';
import rolesRoutes from './modules/roles/roles.routes';
import supplierReturnsRoutes from './modules/inventory/returns.routes';
import supplierInvoicesRoutes from './modules/inventory/invoices.routes';
import batchRoutes from './modules/inventory/batches.routes';
// ADDED WASTAGE ROUTE IMPORT
import wastageRoutes from './modules/inventory/wastage.routes';

// Controller Imports for Dropdowns
import { getPrescribers, getFacilities } from './modules/prescriptions/prescriptions.controller';

// Newly Added Staff & Shift Modules
import shiftPlannerRoutes from './modules/shifts/planner.routes';
import attendanceRoutes from './modules/shifts/attendance.routes';
import handoversRoutes from './modules/shifts/handovers.routes';
import cashDrawerRoutes from './modules/shifts/cash-drawers.routes';
import supplierRoutes from './modules/inventory/suppliers.routes';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'smartcare-secure-jwt-production-secret-key';

const corsOptions: cors.CorsOptions = {
  origin: true,
  credentials: false,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'x-tenant-id',
    'x-branch-id',
    'x-terminal-id',
    'X-Requested-With',
    'x-user-role',
  ],
  optionsSuccessStatus: 204,
};

// CORS & preflight must come first so OPTIONS never gets blocked before routes
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    crossOriginEmbedderPolicy: false,
  })
);

app.use(express.json());

app.get('/', (req: Request, res: Response) => {
  res.status(200).json({ message: 'SmartCare POS Enterprise API is running securely' });
});

app.use('/api/auth', authRoutes);
app.get('/api/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'SmartCare POS API', timestamp: new Date() });
});

// Secure Enterprise Context Middleware: Extracts claims strictly from verified Bearer JWT tokens
const requireEnterpriseContext = (req: Request, res: Response, next: NextFunction) => {
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }

  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or malformed authorization token. Access denied.' });
  }

  try {
    const token = authHeader.split(' ')[1];
    const decoded: any = jwt.verify(token, JWT_SECRET);

    const resolvedBranchId = req.headers['x-branch-id']
      ? parseInt(req.headers['x-branch-id'] as string, 10)
      : decoded.branchId || null;

    (req as any).user = {
      ...decoded,
      userId: decoded.userId ?? decoded.id ?? null,
      tenantId: decoded.tenantId ?? decoded.tenant_id ?? null,
      branchId: resolvedBranchId,
      role: decoded.role ?? '',
    };

    if (!req.body) req.body = {};

    req.body.tenantId = decoded.tenantId ?? decoded.tenant_id;
    req.body.branchId = resolvedBranchId || 1;
    req.body.userId = decoded.userId ?? decoded.id;
    req.body.userRole = decoded.role;

    if (req.headers['x-terminal-id']) {
      req.body.terminalId = parseInt(req.headers['x-terminal-id'] as string, 10);
    } else {
      req.body.terminalId = 1;
    }

    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid or expired session token.' });
  }
};

app.use('/api/dashboard', requireEnterpriseContext, dashboardRoutes);
app.use('/api/medicines', requireEnterpriseContext, medicinesRoutes);
app.use('/api/inventory', requireEnterpriseContext, inventoryRoutes);
app.use('/api/pos', requireEnterpriseContext, posRoutes);
app.use('/api/prescriptions', requireEnterpriseContext, prescriptionsRoutes);
app.use('/api/purchasing', requireEnterpriseContext, purchasingRoutes);
app.use('/api/insurance', requireEnterpriseContext, insuranceRoutes);
app.use('/api/reports', requireEnterpriseContext, reportsRoutes);
app.use('/api/ai', requireEnterpriseContext, aiRoutes);
app.use('/api/customers', requireEnterpriseContext, customersRoutes);
app.use('/api/payments', requireEnterpriseContext, paymentsRoutes);
app.use('/api/sales', requireEnterpriseContext, posRoutes);
app.use('/api/audit', auditLogRoutes);
app.use('/api/compliance', requireEnterpriseContext, complianceRoutes);
app.use('/api/analytics', requireEnterpriseContext, analyticsRoutes);
app.use('/api/settings', requireEnterpriseContext, settingsRoutes);
app.use('/api/branches', branchRoutes);
app.use('/api/hrm', hrmRoutes);
app.use('/api/inventory/movements', movementRoutes);
app.use('/api/inventory/audits', stockAuditRoutes);
app.use('/api/inventory/transfers', requireEnterpriseContext, transferRoutes);
// WASTAGE MUST BE ABOVE PROCUREMENT TO PREVENT ROUTE CONFLICTS
app.use('/api/inventory/procurement/wastage', requireEnterpriseContext, wastageRoutes);
app.use('/api/inventory/procurement', procurementRoutes);
app.use('/api/notifications', notificationsRoutes);
app.use('/api/patients', requireEnterpriseContext, patientsRoutes);
app.use('/api/employees', requireEnterpriseContext, employeesRoutes);
app.use('/api/roles', requireEnterpriseContext, rolesRoutes);
app.use('/api/supplier-returns', requireEnterpriseContext, supplierReturnsRoutes);
app.use('/api/supplier-invoices', requireEnterpriseContext, supplierInvoicesRoutes);
app.use('/api/inventory/batches', requireEnterpriseContext, batchRoutes);

// Dedicated Root-Level Endpoints for Frontend Dropdowns
app.get('/api/prescribers', requireEnterpriseContext, getPrescribers);
app.get('/api/facilities', requireEnterpriseContext, getFacilities);

// NEW STAFF & SHIFT MODULES
app.use('/api/shift-planner', requireEnterpriseContext, shiftPlannerRoutes);
app.use('/api/attendance', requireEnterpriseContext, attendanceRoutes);
app.use('/api/handovers', requireEnterpriseContext, handoversRoutes);
app.use('/api/cash-drawers', requireEnterpriseContext, cashDrawerRoutes);
app.use('/api/inventory/procurement/suppliers', requireEnterpriseContext, supplierRoutes);

app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Internal Server Error' });
});

if (process.env.NODE_ENV !== 'production') {
  app.listen(PORT, () => {
    console.log(`SmartCare API running on http://localhost:${PORT}`);
  });
}

export default app;
