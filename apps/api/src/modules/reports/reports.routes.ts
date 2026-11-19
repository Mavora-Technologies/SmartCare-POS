import { Router } from 'express';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';
import {
  getReportsHub,
  runReportEngine,
  recordReportExport,
  createReportTemplate,
  archiveReportTemplate,
  createReportSchedule,
  toggleReportSchedule,
  triggerScheduleNow,
  deleteReportSchedule,
  getSalesSummary,
  getFinancialProfit,
  getInsuranceClaims,
  getInventoryExpiry,
} from './reports.controller';

const router = Router();

// SuiteAnalytics Hub & Query Engine routes
router.get('/hub', requireEnterpriseContext, getReportsHub);
router.post('/run', requireEnterpriseContext, runReportEngine);
router.post('/executions/:executionId/export', requireEnterpriseContext, recordReportExport);

// Tenant Custom Report Templates
router.post('/templates', requireEnterpriseContext, createReportTemplate);
router.delete('/templates/:id', requireEnterpriseContext, archiveReportTemplate);

// Automated Recurring Report Schedules
router.post('/schedules', requireEnterpriseContext, createReportSchedule);
router.patch('/schedules/:id/toggle', requireEnterpriseContext, toggleReportSchedule);
router.post('/schedules/:id/run', requireEnterpriseContext, triggerScheduleNow);
router.delete('/schedules/:id', requireEnterpriseContext, deleteReportSchedule);

// Preserved legacy direct report endpoints
router.get('/', requireEnterpriseContext, getSalesSummary);
router.get('/sales-summary', requireEnterpriseContext, getSalesSummary);
router.get('/financial-profit', requireEnterpriseContext, getFinancialProfit);
router.get('/insurance-claims', requireEnterpriseContext, getInsuranceClaims);
router.get('/inventory-expiry', requireEnterpriseContext, getInventoryExpiry);

export default router;