// audits.routes.ts
import { Router } from 'express';
import { getAudits } from './audits.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();
router.get('/', requireEnterpriseContext, getAudits);
export default router;