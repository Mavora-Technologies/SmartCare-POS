import { Router } from 'express';
import { getPurchaseRequests, createPurchaseRequest } from './procurement.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/', requireEnterpriseContext, getPurchaseRequests);
router.post('/', requireEnterpriseContext, createPurchaseRequest);

export default router;