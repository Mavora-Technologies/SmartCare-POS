import { Router } from 'express';
import { getSuppliers, createSupplier } from './suppliers.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/', requireEnterpriseContext, getSuppliers);
router.post('/', requireEnterpriseContext, createSupplier);

export default router;