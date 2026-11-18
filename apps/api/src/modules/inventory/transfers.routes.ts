import { Router } from 'express';
import { getStockTransportOrders, createStockTransportOrder } from './transfers.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

// Secure routes enforcing multi-tenant enterprise RBAC
router.get('/', requireEnterpriseContext, getStockTransportOrders);
router.post('/', requireEnterpriseContext, createStockTransportOrder);

export default router;