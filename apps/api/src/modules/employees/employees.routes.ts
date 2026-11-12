import { Router } from 'express';
import { getEmployees, createEmployee, resetPosPin, suspendEmployee, reinstateEmployee } from './employees.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/', requireEnterpriseContext, getEmployees);
router.post('/', requireEnterpriseContext, createEmployee);
router.post('/:id/reset-pin', requireEnterpriseContext, resetPosPin);
router.post('/:id/suspend', requireEnterpriseContext, suspendEmployee);
router.post('/:id/reinstate', requireEnterpriseContext, reinstateEmployee);

export default router;