import { Router } from 'express';
import {
  getStaffPerformanceTower,
  createFormalAppraisal,
} from './performance.controller';

const router = Router();

// Workforce Performance & KPI Evaluation Tower routes
router.get('/performance', getStaffPerformanceTower);
router.post('/performance/appraisals', createFormalAppraisal);

export default router;