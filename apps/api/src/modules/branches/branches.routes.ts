import { Router } from 'express';
import { getBranches, createBranch } from './branches.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/', requireEnterpriseContext, getBranches);
router.post('/', requireEnterpriseContext, createBranch);

export default router;