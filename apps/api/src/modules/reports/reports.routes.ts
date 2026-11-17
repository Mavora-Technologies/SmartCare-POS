import { Router } from 'express';
import { 
  getSalesSummary, 
  getFinancialProfit, 
  getInsuranceClaims, 
  getInventoryExpiry 
} from './reports.controller';

const router = Router();

// These match standard frontend fetch paths like /api/reports/sales-summary
router.get('/sales-summary', getSalesSummary);
router.get('/financial-profit', getFinancialProfit);
router.get('/insurance-claims', getInsuranceClaims);
router.get('/inventory-expiry', getInventoryExpiry);

export default router;