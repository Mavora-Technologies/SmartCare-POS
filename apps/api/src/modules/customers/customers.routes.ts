import { Router } from 'express';
import { getCustomers, createCustomer } from './customers.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/', requireEnterpriseContext, getCustomers);
router.post('/', requireEnterpriseContext, createCustomer);

export default router;