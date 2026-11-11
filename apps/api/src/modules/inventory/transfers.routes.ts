import { Router } from 'express';
import { getBranchTransfers, createBranchTransfer } from './transfers.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/', requireEnterpriseContext, getBranchTransfers);
router.post('/', requireEnterpriseContext, createBranchTransfer);

export default router;