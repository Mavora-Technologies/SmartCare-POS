import { Router } from 'express';
import { getReportsHandler } from './reports.controller';
import { requireEnterpriseContext, requireRole } from '../../middleware/auth/rbac';

const router = Router();

router.get('/', requireEnterpriseContext, requireRole(['admin', 'manager']), getReportsHandler);

export default router;