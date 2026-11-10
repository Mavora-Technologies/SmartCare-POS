import { Router } from 'express';
import { getReportsHandler } from './reports.controller';
// FIX: Point exactly to the 'rbac' file (without .middleware)
import { requireEnterpriseContext, requireRole } from '../../middleware/auth/rbac';

const router = Router();

// Only Admins and Managers can access reporting
router.get('/', requireEnterpriseContext, requireRole(['admin', 'manager']), getReportsHandler);

export default router;