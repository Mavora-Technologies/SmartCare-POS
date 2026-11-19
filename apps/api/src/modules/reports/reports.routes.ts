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
import {
  getSalesAnalyticsOverview,
  logSalesAnalyticsExport,
} from './sales-analytics.controller';
import {
  getMarginAnalytics,
  updateMedicineUnitCost,
  logMarginAnalyticsExport,
} from './margin-analytics.controller';
import {
  getInventoryAnalytics,
  recordBatchDisposition,
  updateMedicineReorderLevel,
  logInventoryAnalyticsExport,
} from './inventory-analytics.controller';
import {
  getStaffEfficiencyAnalytics,
  saveStaffAppraisal,
  logEfficiencyAnalyticsExport,
} from './efficiency-analytics.controller';
import {
  getCustomBuilderMetadata,
  executeCustomBuilderQuery,
  saveCustomBuilderTemplate,
  logCustomBuilderExport,
} from './custom-builder.controller';
import {
  getExportCenterData,
  queueAsynchronousExport,
  downloadExportPackage,
} from './export-center.controller';

const router = Router();

// Enterprise Data Exports & File Center routes
router.get('/exports', requireEnterpriseContext, getExportCenterData);
router.post('/exports/queue', requireEnterpriseContext, queueAsynchronousExport);
router.get('/exports/:exportReference/download', requireEnterpriseContext, downloadExportPackage);

// Custom Report Builder routes
router.get('/custom/metadata', requireEnterpriseContext, getCustomBuilderMetadata);
router.post('/custom/run', requireEnterpriseContext, executeCustomBuilderQuery);
router.post('/custom/templates', requireEnterpriseContext, saveCustomBuilderTemplate);
router.post('/custom/export-audit', requireEnterpriseContext, logCustomBuilderExport);

// Pharmacy Analytics Overview routes
router.get('/analytics/sales', requireEnterpriseContext, getSalesAnalyticsOverview);
router.post('/analytics/sales/export-audit', requireEnterpriseContext, logSalesAnalyticsExport);
router.get('/analytics/margins', requireEnterpriseContext, getMarginAnalytics);
router.patch('/analytics/margins/unit-cost', requireEnterpriseContext, updateMedicineUnitCost);
router.post('/analytics/margins/export-audit', requireEnterpriseContext, logMarginAnalyticsExport);
router.get('/analytics/inventory', requireEnterpriseContext, getInventoryAnalytics);
router.post('/analytics/inventory/batches/:batchId/disposition', requireEnterpriseContext, recordBatchDisposition);
router.patch('/analytics/inventory/reorder-level', requireEnterpriseContext, updateMedicineReorderLevel);
router.post('/analytics/inventory/export-audit', requireEnterpriseContext, logInventoryAnalyticsExport);
router.get('/analytics/efficiency', requireEnterpriseContext, getStaffEfficiencyAnalytics);
router.post('/analytics/efficiency/appraisals', requireEnterpriseContext, saveStaffAppraisal);
router.post('/analytics/efficiency/export-audit', requireEnterpriseContext, logEfficiencyAnalyticsExport);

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