import { Router } from 'express';
import {
  getCopilotWorkspace,
  createCopilotSession,
  askCopilotAdvisor,
  deleteCopilotSession,
} from './copilot.controller';
import {
  getDemandForecast,
  saveForecastDayModifier,
} from './forecasting.controller';
import {
  getPredictivePurchasingQueue,
  dismissPurchasingSuggestion,
  convertSuggestionToPurchaseOrder,
} from './purchasing.controller';
import {
  getFormularyMatrix,
  updateFormularyPricing,
} from './formulary.controller';
import {
  getAutomationsWorkspace,
  createOrUpdateAutomationRule,
  testRunAutomationRule,
  toggleAutomationRule,
} from './automations.controller';

const router = Router();

// SmartCare AI Copilot routes
router.get('/copilot', getCopilotWorkspace);
router.post('/copilot/sessions', createCopilotSession);
router.post('/copilot/ask', askCopilotAdvisor);
router.delete('/copilot/sessions/:id', deleteCopilotSession);

// Pharmacy Predictive Demand & Dispensary Capacity Forecasting routes
router.get('/forecasting', getDemandForecast);
router.put('/forecasting/modifiers', saveForecastDayModifier);

// Pharmacy Predictive Purchasing & Autonomous Replenishment routes
router.get('/purchasing', getPredictivePurchasingQueue);
router.post('/purchasing/:medicineId/dismiss', dismissPurchasingSuggestion);
router.post('/purchasing/auto-po', convertSuggestionToPurchaseOrder);

// Pharmacy Formulary & Contribution Matrix routes
router.get('/formulary', getFormularyMatrix);
router.patch('/formulary/pricing', updateFormularyPricing);

// Pharmacy Workflow Automations & Business Process Engine routes
router.get('/automations', getAutomationsWorkspace);
router.post('/automations/rules', createOrUpdateAutomationRule);
router.post('/automations/rules/:id/test-run', testRunAutomationRule);
router.patch('/automations/rules/:id/toggle', toggleAutomationRule);

export default router;