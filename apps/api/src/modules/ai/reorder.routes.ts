// reorder.routes.ts
import { Router } from 'express';
import { getReorderSuggestions } from './reorder.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();
router.get('/reorder', requireEnterpriseContext, getReorderSuggestions);
export default router;