// movements.routes.ts
import { Router } from 'express';
import { getMovements } from './movements.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();
router.get('/', requireEnterpriseContext, getMovements);
export default router;