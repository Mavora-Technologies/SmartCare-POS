import { Router } from 'express';
// FIXED IMPORT PATH: Pointing to the modules folder correctly
import { getBatches } from '../../modules/inventory/batches.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

// Endpoint: GET /api/inventory/batches
router.get('/', requireEnterpriseContext, getBatches);

export default router;