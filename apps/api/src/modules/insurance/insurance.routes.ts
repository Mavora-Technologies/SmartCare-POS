import { Router } from 'express';
import { getClaims, createClaim } from './insurance.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/claims', requireEnterpriseContext, getClaims);
router.post('/claims', requireEnterpriseContext, createClaim);

export default router;