import { Router } from 'express';
import { 
  getReorderSuggestions, 
  createPurchaseRequest, 
  getPurchaseOrders, 
  updateOrderStatus, 
  receiveGoods 
} from './procurement.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/reorder', requireEnterpriseContext, getReorderSuggestions);
router.get('/requests', requireEnterpriseContext, getPurchaseOrders);
router.post('/requests', requireEnterpriseContext, createPurchaseRequest);
router.patch('/requests/:id/status', requireEnterpriseContext, updateOrderStatus);
router.post('/requests/:id/receive', requireEnterpriseContext, receiveGoods);

export default router;