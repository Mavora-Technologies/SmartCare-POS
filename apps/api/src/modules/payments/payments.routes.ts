import { Router, Request, Response } from 'express';
import { db } from '../../config/db';
import * as schema from '../../db/schema';
import { desc, eq } from 'drizzle-orm';
import { requireEnterpriseContext } from '../../middleware/auth/rbac';
import {
  getSettlementLedger,
  createSettlementDocument,
  clearSettlementDocument,
} from './settlement.controller';
import {
  getMpesaConsole,
  initiateStkPush,
  initiateB2bPayout,
  queryStkPushStatus,
  handleDarajaStkCallback,
  handleDarajaB2bCallback,
} from './mpesa.controller';
import {
  getReconciliationWorkbench,
  importBankStatementFeed,
  matchBookAndStatementLine,
  autoMatchReconciliation,
  recordUnrecordedStatementLine,
} from './reconciliation.controller';
import {
  getRefundsLedger,
  createRefundDocument,
  updateRefundStockDisposition,
} from './refunds.controller';
import {
  getZReportSummary,
  openCashShift,
  closeCashShift,
  approveCashShift,
} from './zreport.controller';
import {
  getExpensesLedger,
  createExpenseGlAccount,
  archiveExpenseGlAccount,
  createExpenseVoucher,
  reviewExpenseVoucher,
  disburseExpenseVoucher,
} from './expenses.controller';
import {
  getEtimsDashboard,
  saveEtimsDeviceSettings,
  createEtimsTaxCode,
  archiveEtimsTaxCode,
  transmitSaleToEtims,
  issueEtimsCreditNote,
  exportItaxCsv,
} from './etims.controller';
import {
  getRegistersSnapshot,
  registerPosTerminal,
  openTillShiftSession,
  recordSafeDropAction,
  reconcileAndCloseShift,
} from './till-registers.controller';

const router = Router();

// POS Cash Drawer Registers & Cashier Till Shifts routes
router.get('/till-registers', requireEnterpriseContext, getRegistersSnapshot);
router.post('/till-registers/terminals', requireEnterpriseContext, registerPosTerminal);
router.post('/till-registers/open', requireEnterpriseContext, openTillShiftSession);
router.post('/till-registers/safe-drop', requireEnterpriseContext, recordSafeDropAction);
router.post('/till-registers/close', requireEnterpriseContext, reconcileAndCloseShift);

// Treasury & Tender Settlement Cockpit routes
router.get('/settlement', requireEnterpriseContext, getSettlementLedger);
router.post('/settlement', requireEnterpriseContext, createSettlementDocument);
router.patch('/settlement/:id/clear', requireEnterpriseContext, clearSettlementDocument);

// Bank Statement Reconciliation Workbench routes
router.get('/reconciliation', requireEnterpriseContext, getReconciliationWorkbench);
router.post('/reconciliation/import', requireEnterpriseContext, importBankStatementFeed);
router.post('/reconciliation/match', requireEnterpriseContext, matchBookAndStatementLine);
router.post('/reconciliation/auto-match', requireEnterpriseContext, autoMatchReconciliation);
router.post('/reconciliation/lines/:id/record-adjustment', requireEnterpriseContext, recordUnrecordedStatementLine);

// Refunds & Credit Memos routes
router.get('/refunds', requireEnterpriseContext, getRefundsLedger);
router.post('/refunds', requireEnterpriseContext, createRefundDocument);
router.patch('/refunds/:id/disposition', requireEnterpriseContext, updateRefundStockDisposition);

// End-of-Day Z-Report & Multi-Tender Shift Reconciliation routes
router.get('/z-report', requireEnterpriseContext, getZReportSummary);
router.post('/z-report/shifts/open', requireEnterpriseContext, openCashShift);
router.post('/z-report/shifts/:id/close', requireEnterpriseContext, closeCashShift);
router.post('/z-report/shifts/:id/approve', requireEnterpriseContext, approveCashShift);

// Corporate Expense Management & Employee Claims routes
router.get('/expenses', requireEnterpriseContext, getExpensesLedger);
router.post('/expenses/gl-accounts', requireEnterpriseContext, createExpenseGlAccount);
router.delete('/expenses/gl-accounts/:id', requireEnterpriseContext, archiveExpenseGlAccount);
router.post('/expenses', requireEnterpriseContext, createExpenseVoucher);
router.patch('/expenses/:id/review', requireEnterpriseContext, reviewExpenseVoucher);
router.post('/expenses/:id/disburse', requireEnterpriseContext, disburseExpenseVoucher);

// Statutory Tax Ledger & KRA eTIMS Fiscal Compliance routes
router.get('/etims', requireEnterpriseContext, getEtimsDashboard);
router.get('/etims/export', requireEnterpriseContext, exportItaxCsv);
router.put('/etims/settings', requireEnterpriseContext, saveEtimsDeviceSettings);
router.post('/etims/tax-codes', requireEnterpriseContext, createEtimsTaxCode);
router.delete('/etims/tax-codes/:id', requireEnterpriseContext, archiveEtimsTaxCode);
router.post('/etims/transmit/:saleId', requireEnterpriseContext, transmitSaleToEtims);
router.post('/etims/invoices/:id/credit-note', requireEnterpriseContext, issueEtimsCreditNote);

// M-Pesa Express & Daraja Gateway routes
router.get('/mpesa', requireEnterpriseContext, getMpesaConsole);
router.post('/mpesa/stk-push', requireEnterpriseContext, initiateStkPush);
router.post('/mpesa/b2b', requireEnterpriseContext, initiateB2bPayout);
router.post('/mpesa/:id/query', requireEnterpriseContext, queryStkPushStatus);

// Safaricom Daraja Async Webhooks
router.post('/mpesa/callback', handleDarajaStkCallback);
router.post('/mpesa/b2b-callback', handleDarajaB2bCallback);

// Original POS Payments feed
router.get('/', requireEnterpriseContext, async (req: Request, res: Response) => {
  try {
    const tenantId = req.user?.tenantId || req.body?.tenantId;
    if (!tenantId) return res.status(401).json({ error: 'Unauthorized tenant context' });

    const payments = await db.select({
      id: schema.payments.id,
      saleId: schema.payments.saleId,
      paymentMethod: schema.payments.paymentMethod,
      amount: schema.payments.amount,
      status: schema.payments.status,
      createdAt: schema.payments.createdAt,
    })
      .from(schema.payments)
      .innerJoin(schema.sales, eq(schema.payments.saleId, schema.sales.id))
      .where(eq(schema.sales.tenantId, tenantId))
      .orderBy(desc(schema.payments.createdAt));

    return res.json(payments);
  } catch (error) {
    console.error('Database get error:', error);
    return res.json([]);
  }
});

export default router;