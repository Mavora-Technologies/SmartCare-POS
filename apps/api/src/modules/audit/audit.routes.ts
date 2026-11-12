import { Router } from 'express';
import { getAuditLogs } from './audit.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/', requireEnterpriseContext, getAuditLogs);

export default router;