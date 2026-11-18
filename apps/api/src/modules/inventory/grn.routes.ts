import { Router } from 'express';
import { getGoodsReceivedNotes, processDockDelivery } from './grn.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/', requireEnterpriseContext, getGoodsReceivedNotes);
router.post('/dock-verify', requireEnterpriseContext, processDockDelivery);

export default router;