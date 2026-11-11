import { Router } from 'express';
import { getReorderSuggestions } from './procurement.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/reorder', requireEnterpriseContext, getReorderSuggestions);

export default router;