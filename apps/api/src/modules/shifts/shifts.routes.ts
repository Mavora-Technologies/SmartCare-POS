import { Router } from 'express';
import { getShifts, startShift } from './shifts.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

// Notice we use requireEnterpriseContext to ensure the interceptor headers are read
router.get('/', requireEnterpriseContext, getShifts);
router.post('/start', requireEnterpriseContext, startShift);

export default router;