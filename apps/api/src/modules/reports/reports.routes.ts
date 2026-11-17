import { Router } from 'express';
import { 
  getSalesSummary, 
  getFinancialProfit, 
  getInsuranceClaims, 
  getInventoryExpiry 
} from './reports.controller';

const router = Router();

// 1. Default fallback for exact "/api/reports" calls
router.get('/', getSalesSummary);

// 2. Specific tab routes
router.get('/sales-summary', getSalesSummary);
router.get('/financial-profit', getFinancialProfit);
router.get('/insurance-claims', getInsuranceClaims);
router.get('/inventory-expiry', getInventoryExpiry);

export default router;