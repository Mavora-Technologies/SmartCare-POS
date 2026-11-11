import { Router } from 'express';
import { getStockMovements } from './movements.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/', requireEnterpriseContext, getStockMovements);

export default router;