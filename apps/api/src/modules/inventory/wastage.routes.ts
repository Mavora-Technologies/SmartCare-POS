// wastage.routes.ts
import { Router } from 'express';
import { getWastageRecords } from './wastage.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();
router.get('/', requireEnterpriseContext, getWastageRecords);
export default router;