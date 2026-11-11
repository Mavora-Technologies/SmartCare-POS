import { Router } from 'express';
import { getStaff, createStaff } from './hrm.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/staff', requireEnterpriseContext, getStaff);
router.post('/staff', requireEnterpriseContext, createStaff);

export default router;