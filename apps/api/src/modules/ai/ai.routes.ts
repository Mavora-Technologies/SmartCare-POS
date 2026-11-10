import { Router } from 'express';
import { getAIRecommendationsHandler, approveAIRecommendationHandler } from './ai.controller';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';

const router = Router();

router.get('/recommendations', requireEnterpriseContext, getAIRecommendationsHandler);
router.post('/recommendations/:id/approve', requireEnterpriseContext, approveAIRecommendationHandler);

export default router;