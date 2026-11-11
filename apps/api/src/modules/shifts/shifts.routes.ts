import { Router } from 'express';
import { getShifts, startShift, endShift } from './shifts.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/', requireEnterpriseContext, getShifts);
router.post('/start', requireEnterpriseContext, startShift);
router.patch('/:id/end', requireEnterpriseContext, endShift);

export default router;