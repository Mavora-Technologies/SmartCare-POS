import { Router } from 'express';
import { getPurchaseOrders, createPurchaseOrder } from './orders.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/', requireEnterpriseContext, getPurchaseOrders);
router.post('/', requireEnterpriseContext, createPurchaseOrder);

export default router;