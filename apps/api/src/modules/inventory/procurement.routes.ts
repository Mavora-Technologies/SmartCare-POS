import { Router } from 'express';
import { getReorderSuggestions, createPurchaseRequest } from './procurement.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac'; 

const router = Router();

// Route for Reorder Suggestions
router.get('/reorder', requireEnterpriseContext, getReorderSuggestions);

// Route for Creating a Purchase Request
router.post('/requests', requireEnterpriseContext, createPurchaseRequest);

export default router;