import { Router } from 'express';
import { getAudits, createAudit } from './audits.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/', requireEnterpriseContext, getAudits);
router.post('/', requireEnterpriseContext, createAudit);

export default router;