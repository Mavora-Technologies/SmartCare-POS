import { Router } from 'express';
import { getWastageRecords } from './wastage.controller';
import { logStockWastage } from './wastage.create.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();
router.get('/', requireEnterpriseContext, getWastageRecords);
router.post('/', requireEnterpriseContext, logStockWastage); // <-- Added POST route
export default router;