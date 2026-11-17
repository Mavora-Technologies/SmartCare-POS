import { Router } from 'express';
import { getComplianceEvents } from './compliance.controller';

const router = Router();

// Matches GET /api/compliance
router.get('/', getComplianceEvents);

export default router;