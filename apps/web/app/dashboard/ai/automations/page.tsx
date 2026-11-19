'use client';

import { useState, useEffect, useCallback, JSX } from 'react';
import { apiClient } from '@/lib/apiClient';
import {
  Puzzle,
  Plus,
  RefreshCw,
  Zap,
  TrendingUp,
  ShieldCheck,
  Users,
  Settings,
  Layers,
  Search,
  Play,
  Pencil,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react';

interface AutomationRuleRow {
  id: number;
  branchId: number | null;
  ruleName: string;
  domainKey: string;
  domainLabel: string;
  eventTrigger: string;
  payloadField: string;
  operator: string;
  thresholdValue: number;
  thresholdUnit: string;
  actionType: string;
  targetRole: string;
  isActive: boolean;
  firedCount: number;
  lastFiredAt: string | null;
  lastMatchedCount: number;
}

interface AutomationTemplatePreset {
  id: string;
  ruleName: string;
  domainKey: string;
  domainLabel: string;
  eventTrigger: string;
  payloadField: string;
  operator: string;
  thresholdValue: number;
  thresholdUnit: string;
  actionType: string;
  description: string;
}

interface DomainOption {
  key: string;
  label: string;
}

interface TriggerOption {
  key: string;
  label: string;
  defaultField: string;
  unit: string;
}

interface ActuatorOption {
  key: string;
  label: string;
}

interface AutomationsSummary {
  activeRulesCount: number;
  totalRulesCount: number;
  totalExecutions: number;
  slaReliabilityPct: number | null;
  availableRolesCount: number;
}

export default function PharmacyAutomationsPage(): JSX.Element {
  const [summary, setSummary] = useState<AutomationsSummary>({
    activeRulesCount: 0,
    totalRulesCount: 0,
    totalExecutions: 0,
    slaReliabilityPct: null,
    availableRolesCount: 0,
  });
  const [domains, setDomains] = useState<DomainOption[]>([]);
  const [triggers, setTriggers] = useState<TriggerOption[]>([]);
  const [actuators, setActuators] = useState<ActuatorOption[]>([]);
  const [availableRoles, setAvailableRoles] = useState<string[]>([]);
  const [templates, setTemplates] = useState<AutomationTemplatePreset[]>([]);
  const [rules, setRules] = useState<AutomationRuleRow[]>([]);

  const [activeTab, setActiveTab] = useState<'RULES' | 'TEMPLATES'>('RULES');
  const [domainFilter, setDomainFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [testingRuleId, setTestingRuleId] = useState<number | null>(null);

  // Configure Business Automation Rule Modal State
  const [isRuleModalOpen, setIsRuleModalOpen] = useState<boolean>(false);
  const [editingRuleId, setEditingRuleId] = useState<number | null>(null);
  const [ruleForm, setRuleForm] = useState({
    ruleName: '',
    domainKey: '',
    eventTrigger: '',
    payloadField: '',
    operator: 'LESS_THAN',
    thresholdValue: '',
    actionType: '',
    targetRole: '',
    isActive: true,
  });
  const [savingRule, setSavingRule] = useState<boolean>(false);

  const fetchAutomations = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({
        domain: domainFilter,
        q: searchTerm.trim(),
      });
      const data = await apiClient(`/api/ai/automations?${params.toString()}`);
      if (data) {
        if (data.summary) setSummary(data.summary);
        setDomains(Array.isArray(data.domains) ? data.domains : []);
        setTriggers(Array.isArray(data.triggers) ? data.triggers : []);
        setActuators(Array.isArray(data.actuators) ? data.actuators : []);
        setAvailableRoles(Array.isArray(data.availableRoles) ? data.availableRoles : []);
        setTemplates(Array.isArray(data.templates) ? data.templates : []);
        setRules(Array.isArray(data.rules) ? data.rules : []);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load workflow automations.');
    } finally {
      setLoading(false);
    }
  }, [domainFilter, searchTerm]);

  useEffect(() => {
    fetchAutomations();
  }, [fetchAutomations]);

  const openNewRuleModal = (preset?: AutomationTemplatePreset) => {
    const defaultDomain = preset?.domainKey || domains[0]?.key || '';
    const defaultTrigger = preset?.eventTrigger || triggers[0]?.key || '';
    const matchedTrig = triggers.find((t) => t.key === defaultTrigger);
    const defaultActuator = preset?.actionType || actuators[0]?.key || '';
    const defaultRole = availableRoles[0] || '';

    setEditingRuleId(null);
    setRuleForm({
      ruleName: preset?.ruleName || '',
      domainKey: defaultDomain,
      eventTrigger: defaultTrigger,
      payloadField: preset?.payloadField || matchedTrig?.defaultField || '',
      operator: preset?.operator || 'LESS_THAN',
      thresholdValue: preset ? String(preset.thresholdValue) : '',
      actionType: defaultActuator,
      targetRole: defaultRole,
      isActive: true,
    });
    setIsRuleModalOpen(true);
  };

  const openEditRuleModal = (rule: AutomationRuleRow) => {
    setEditingRuleId(rule.id);
    setRuleForm({
      ruleName: rule.ruleName,
      domainKey: rule.domainKey,
      eventTrigger: rule.eventTrigger,
      payloadField: rule.payloadField,
      operator: rule.operator,
      thresholdValue: String(rule.thresholdValue),
      actionType: rule.actionType,
      targetRole: rule.targetRole,
      isActive: rule.isActive,
    });
    setIsRuleModalOpen(true);
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingRule(true);
      setFeedback(null);
      const res = await apiClient('/api/ai/automations/rules', {
        method: 'POST',
        body: JSON.stringify({
          id: editingRuleId || undefined,
          ruleName: ruleForm.ruleName.trim(),
          domainKey: ruleForm.domainKey,
          eventTrigger: ruleForm.eventTrigger,
          payloadField: ruleForm.payloadField.trim(),
          operator: ruleForm.operator,
          thresholdValue: Number(ruleForm.thresholdValue),
          actionType: ruleForm.actionType,
          targetRole: ruleForm.targetRole.trim(),
          isActive: ruleForm.isActive,
        }),
      });
      setIsRuleModalOpen(false);
      setActiveTab('RULES');
      setFeedback({ type: 'success', text: res?.message || 'Workflow rule saved.' });
      await fetchAutomations();
    } catch (err: any) {
      alert(err.message || 'Failed to save workflow rule.');
    } finally {
      setSavingRule(false);
    }
  };

  const handleTestRun = async (rule: AutomationRuleRow) => {
    try {
      setTestingRuleId(rule.id);
      setFeedback(null);
      const res = await apiClient(`/api/ai/automations/rules/${rule.id}/test-run`, {
        method: 'POST',
      });
      setFeedback({
        type: 'success',
        text: res?.message || `Executed test run for "${rule.ruleName}".`,
      });
      await fetchAutomations();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to run rule test.' });
    } finally {
      setTestingRuleId(null);
    }
  };

  const handleToggleRule = async (rule: AutomationRuleRow) => {
    try {
      await apiClient(`/api/ai/automations/rules/${rule.id}/toggle`, {
        method: 'PATCH',
      });
      await fetchAutomations();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to update rule status.' });
    }
  };

  const activeTriggerObj = triggers.find((t) => t.key === ruleForm.eventTrigger);

  const formatLogicSummary = (rule: AutomationRuleRow) => {
    const opReadable = rule.operator.replace(/_/g, ' ');
    const unitSuffix = rule.thresholdUnit ? ` ${rule.thresholdUnit}` : '';
    return `IF ${rule.payloadField} ${opReadable} ${rule.thresholdValue}${unitSuffix}`;
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <p className="text-[11px] font-bold text-gray-400 tracking-wide mb-1">
            Enterprise Control <span className="mx-1">&rsaquo;</span>{' '}
            <span className="text-[#041F56]">Business Process Orchestration</span>
          </p>
          <div className="flex items-center gap-2.5">
            <Puzzle className="w-6 h-6 text-[#0554F4] shrink-0" />
            <h1 className="text-2xl sm:text-3xl font-black text-[#041F56] tracking-tight">
              Pharmacy Workflow Automations &amp; Business Process Engine
            </h1>
          </div>
          <p className="text-[#176E84] text-xs sm:text-sm mt-1">
            Event-driven pharmacy rules connecting FEFO expiry thresholds, stock depletion alerts, supplier payables, and reconciliation reminders.
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full lg:w-auto">
          <button
            type="button"
            onClick={() => openNewRuleModal()}
            className="flex-1 lg:flex-none bg-[#0554F4] hover:bg-blue-700 text-white px-5 py-3 rounded-2xl text-xs font-bold shadow-md shadow-blue-500/20 transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> New Workflow Rule
          </button>

          <button
            type="button"
            onClick={fetchAutomations}
            title="Refresh automation rules"
            className="p-3 bg-white hover:bg-gray-50 text-gray-600 border border-gray-200 rounded-2xl transition-all shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Error & Feedback Banners */}
      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs font-bold text-rose-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-xs font-bold ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 w-full">
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              ACTIVE WORKFLOW RULES
            </span>
            <h2 className="text-2xl font-black text-[#041F56] tracking-tight font-mono mt-2">
              {summary.activeRulesCount}
            </h2>
            <p className="text-[11px] font-bold text-emerald-600 mt-1">
              Monitoring Real-Time Events
            </p>
          </div>
          <div className="p-3 bg-blue-50 text-[#0554F4] rounded-2xl shrink-0">
            <Zap className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              TOTAL EXECUTIONS
            </span>
            <h2 className="text-2xl font-black text-purple-700 tracking-tight font-mono mt-2">
              {summary.totalExecutions}
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">Automated Actions Fired</p>
          </div>
          <div className="p-3 bg-purple-50 text-purple-700 rounded-2xl shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              PROCESS SLA RELIABILITY
            </span>
            <h2 className="text-2xl font-black text-emerald-600 tracking-tight font-mono mt-2">
              {summary.slaReliabilityPct !== null ? `${summary.slaReliabilityPct}%` : '—'}
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">Execution Success Rate</p>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              AVAILABLE RBAC ROLES
            </span>
            <h2 className="text-2xl font-black text-amber-600 tracking-tight font-mono mt-2">
              {summary.availableRolesCount}
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">
              Loaded from Tenant Directory
            </p>
          </div>
          <div className="p-3 bg-amber-50 text-amber-600 rounded-2xl shrink-0">
            <Users className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Sub-Tabs & Domain / Search Filter Strip */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 flex flex-col xl:flex-row justify-between items-stretch xl:items-center gap-4 w-full">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('RULES')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all inline-flex items-center gap-2 whitespace-nowrap border ${
              activeTab === 'RULES'
                ? 'bg-[#F5F8FE] text-[#0554F4] border-blue-200 shadow-sm'
                : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
            }`}
          >
            <Settings className="w-3.5 h-3.5" /> Configured Tenant Rules ({rules.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('TEMPLATES')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all inline-flex items-center gap-2 whitespace-nowrap border ${
              activeTab === 'TEMPLATES'
                ? 'bg-[#F5F8FE] text-[#0554F4] border-blue-200 shadow-sm'
                : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
            }`}
          >
            <Layers className="w-3.5 h-3.5" /> Pre-built Process Templates ({templates.length})
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <select
            value={domainFilter}
            onChange={(e) => setDomainFilter(e.target.value)}
            className="px-4 py-2 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
          >
            <option value="ALL">All Operational Domains</option>
            {domains.map((d) => (
              <option key={d.key} value={d.key}>
                {d.label}
              </option>
            ))}
          </select>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search rule or trigger event..."
              className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-xl text-xs font-medium text-gray-900 bg-gray-50/50 outline-none focus:ring-2 focus:ring-[#0554F4]"
            />
          </div>
        </div>
      </div>

      {/* TAB 1: CONFIGURED TENANT RULES */}
      {activeTab === 'RULES' ? (
        <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[1160px] divide-y divide-gray-100 text-left">
              <thead className="bg-gray-50/70">
                <tr>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                    RULE DEFINITION
                  </th>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                    DOMAIN
                  </th>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                    EVENT TRIGGER
                  </th>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                    EVALUATION LOGIC
                  </th>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                    ACTION ACTUATOR &amp; ROLE TARGET
                  </th>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider text-center whitespace-nowrap">
                    FIRED
                  </th>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                    STATUS
                  </th>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider text-right whitespace-nowrap">
                    ACTIONS
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-xs font-medium">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-16 text-center text-gray-400 animate-pulse">
                      Loading tenant workflow automation rules...
                    </td>
                  </tr>
                ) : rules.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-16 text-center text-gray-400">
                      No workflow rules configured yet. Click{' '}
                      <strong className="text-gray-600">New Workflow Rule</strong> or pick a{' '}
                      <strong className="text-gray-600">Pre-built Process Template</strong>.
                    </td>
                  </tr>
                ) : (
                  rules.map((rule) => (
                    <tr key={rule.id} className="hover:bg-gray-50/60 transition-colors">
                      <td className="px-6 py-4">
                        <p className="font-bold text-[#041F56]">{rule.ruleName}</p>
                        <p className="text-[10px] text-gray-400 mt-0.5">
                          {rule.lastFiredAt
                            ? `Last fired: ${new Date(rule.lastFiredAt).toLocaleString('en-KE')}`
                            : 'Tenant-scoped rule'}
                        </p>
                      </td>

                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="px-2.5 py-1 rounded-md bg-blue-50 text-[#0554F4] border border-blue-100 text-[10px] font-black uppercase">
                          {rule.domainLabel}
                        </span>
                      </td>

                      <td className="px-6 py-4 font-mono font-bold text-[#041F56] text-[11px] whitespace-nowrap">
                        {rule.eventTrigger}
                      </td>

                      <td className="px-6 py-4 font-mono text-[11px] text-gray-700 whitespace-nowrap">
                        {formatLogicSummary(rule)}
                      </td>

                      <td className="px-6 py-4">
                        <p className="font-mono font-bold text-[#0554F4] text-[11px]">
                          {rule.actionType}
                        </p>
                        <p className="text-[10px] text-gray-400 mt-0.5">{rule.targetRole}</p>
                      </td>

                      <td className="px-6 py-4 text-center font-mono font-black text-[#041F56] whitespace-nowrap">
                        {rule.firedCount}
                      </td>

                      <td className="px-6 py-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleToggleRule(rule)}
                          className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase border transition-all ${
                            rule.isActive
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-gray-100 text-gray-500 border-gray-200'
                          }`}
                        >
                          {rule.isActive ? 'ACTIVE' : 'PAUSED'}
                        </button>
                      </td>

                      <td className="px-6 py-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={testingRuleId === rule.id}
                            onClick={() => handleTestRun(rule)}
                            className="px-3 py-1.5 bg-white hover:bg-gray-50 text-[#041F56] border border-gray-200 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 transition-all disabled:opacity-50"
                          >
                            <Play className="w-3 h-3 text-[#0554F4]" />
                            {testingRuleId === rule.id ? 'Running...' : 'Test Run'}
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditRuleModal(rule)}
                            title="Edit workflow rule"
                            className="p-1.5 text-gray-400 hover:text-[#0554F4] transition-colors"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* TAB 2: PRE-BUILT PHARMACY PROCESS TEMPLATES */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 w-full">
          {templates
            .filter((t) => {
              if (domainFilter !== 'ALL' && t.domainKey !== domainFilter) return false;
              if (!searchTerm.trim()) return true;
              const q = searchTerm.trim().toLowerCase();
              return (
                t.ruleName.toLowerCase().includes(q) ||
                t.description.toLowerCase().includes(q) ||
                t.domainLabel.toLowerCase().includes(q)
              );
            })
            .map((tpl) => (
              <div
                key={tpl.id}
                className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2">
                  <div className="flex justify-between items-start gap-2">
                    <span className="px-2.5 py-0.5 rounded bg-blue-50 text-[#0554F4] text-[10px] font-black uppercase">
                      {tpl.domainLabel}
                    </span>
                    <span className="font-mono text-[10px] text-gray-400">
                      {tpl.eventTrigger}
                    </span>
                  </div>
                  <h3 className="text-sm font-black text-[#041F56]">{tpl.ruleName}</h3>
                  <p className="text-xs text-gray-500 leading-relaxed">{tpl.description}</p>
                  <p className="text-[11px] font-mono text-[#176E84]">
                    Default Condition: {tpl.payloadField} {tpl.operator.replace(/_/g, ' ')}{' '}
                    {tpl.thresholdValue} {tpl.thresholdUnit}
                  </p>
                </div>

                <div className="flex justify-end pt-3 border-t border-gray-100">
                  <button
                    type="button"
                    onClick={() => openNewRuleModal(tpl)}
                    className="px-4 py-2 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-sm transition-all"
                  >
                    Use Process Template
                  </button>
                </div>
              </div>
            ))}
        </div>
      )}

      {/* CONFIGURE BUSINESS AUTOMATION RULE MODAL */}
      {isRuleModalOpen && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 max-h-[92vh] overflow-y-auto animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-black text-[#041F56]">
                  {editingRuleId ? 'Edit Business Automation Rule' : 'Configure Business Automation Rule'}
                </h2>
                <p className="text-xs text-[#176E84] mt-0.5">
                  Establish pharmacy-scoped triggers, condition logic, and role-targeted actuators
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsRuleModalOpen(false)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveRule} className="space-y-4">
              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Rule Name *
                </label>
                <input
                  required
                  minLength={3}
                  type="text"
                  value={ruleForm.ruleName}
                  onChange={(e) => setRuleForm({ ...ruleForm, ruleName: e.target.value })}
                  placeholder="Enter workflow rule name"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Operational Domain *
                  </label>
                  <select
                    required
                    value={ruleForm.domainKey}
                    onChange={(e) => setRuleForm({ ...ruleForm, domainKey: e.target.value })}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    {domains.map((d) => (
                      <option key={d.key} value={d.key}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Event Trigger *
                  </label>
                  <select
                    required
                    value={ruleForm.eventTrigger}
                    onChange={(e) => {
                      const nextKey = e.target.value;
                      const found = triggers.find((t) => t.key === nextKey);
                      setRuleForm((prev) => ({
                        ...prev,
                        eventTrigger: nextKey,
                        payloadField: found?.defaultField || prev.payloadField,
                      }));
                    }}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    {triggers.map((t) => (
                      <option key={t.key} value={t.key}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Evaluation Condition Logic (IF) */}
              <div className="p-4 rounded-2xl bg-gray-50/80 border border-gray-200 space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-black text-[#041F56]">
                    Evaluation Condition Logic (IF)
                  </span>
                  {activeTriggerObj && (
                    <span className="text-[11px] font-mono text-gray-400">
                      Unit: {activeTriggerObj.unit}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold text-gray-500 mb-1">
                      Payload Field *
                    </label>
                    <input
                      required
                      type="text"
                      value={ruleForm.payloadField}
                      onChange={(e) =>
                        setRuleForm({ ...ruleForm, payloadField: e.target.value })
                      }
                      className="w-full px-2.5 py-2 border border-gray-200 rounded-xl text-xs font-mono font-semibold bg-white text-gray-900 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-gray-500 mb-1">
                      Operator *
                    </label>
                    <select
                      value={ruleForm.operator}
                      onChange={(e) => setRuleForm({ ...ruleForm, operator: e.target.value })}
                      className="w-full px-2.5 py-2 border border-gray-200 rounded-xl text-xs font-mono font-bold bg-white text-[#041F56] outline-none"
                    >
                      <option value="LESS_THAN">LESS THAN</option>
                      <option value="GREATER_THAN">GREATER THAN</option>
                      <option value="EQUALS">EQUALS</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-gray-500 mb-1">
                      Threshold *
                    </label>
                    <input
                      required
                      type="number"
                      step="any"
                      value={ruleForm.thresholdValue}
                      onChange={(e) =>
                        setRuleForm({ ...ruleForm, thresholdValue: e.target.value })
                      }
                      placeholder="0"
                      className="w-full px-2.5 py-2 border border-gray-200 rounded-xl text-xs font-mono font-bold bg-white text-gray-900 outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Action Actuator (THEN) */}
              <div className="p-4 rounded-2xl bg-gray-50/80 border border-gray-200 space-y-3">
                <span className="block text-xs font-black text-[#041F56]">
                  Action Actuator (THEN)
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-bold text-gray-500 mb-1">
                      Action Type *
                    </label>
                    <select
                      required
                      value={ruleForm.actionType}
                      onChange={(e) =>
                        setRuleForm({ ...ruleForm, actionType: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-bold bg-white text-[#041F56] outline-none"
                    >
                      {actuators.map((act) => (
                        <option key={act.key} value={act.key}>
                          {act.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-gray-500 mb-1">
                      Target Role *
                    </label>
                    <input
                      required
                      type="text"
                      list="tenant-rbac-roles"
                      value={ruleForm.targetRole}
                      onChange={(e) =>
                        setRuleForm({ ...ruleForm, targetRole: e.target.value })
                      }
                      placeholder="Select or enter target role"
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-bold bg-white text-gray-900 outline-none"
                    />
                    <datalist id="tenant-rbac-roles">
                      {availableRoles.map((r) => (
                        <option key={r} value={r} />
                      ))}
                    </datalist>
                  </div>
                </div>
              </div>

              <label className="inline-flex items-center gap-2.5 text-xs font-bold text-[#041F56] cursor-pointer">
                <input
                  type="checkbox"
                  checked={ruleForm.isActive}
                  onChange={(e) => setRuleForm({ ...ruleForm, isActive: e.target.checked })}
                  className="w-4 h-4 rounded text-[#0554F4] focus:ring-[#0554F4]"
                />
                <span>Activate Rule for Immediate Real-Time Event Listening</span>
              </label>

              <div className="grid grid-cols-2 gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsRuleModalOpen(false)}
                  className="py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingRule}
                  className="py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md disabled:opacity-50"
                >
                  {savingRule ? 'Saving...' : 'Save & Deploy Rule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}