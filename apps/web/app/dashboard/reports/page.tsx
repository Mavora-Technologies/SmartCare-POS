'use client';

import { useState, useEffect, useCallback, JSX } from 'react';
import { apiClient } from '@/lib/apiClient';
import {
  BarChart3,
  Clock,
  RefreshCw,
  Cpu,
  Database,
  Search,
  Play,
  Download,
  FileText,
  Activity,
  Plus,
  Trash2,
  Pause,
  CheckCircle2,
  AlertCircle,
  X,
  Loader2,
} from 'lucide-react';

interface HubSummary {
  totalExecutions: number;
  completedExecutions: number;
  activeSchedules: number;
  totalSchedules: number;
  avgComputeLatencyMs: number;
  totalRecordsExported: number;
}

interface BranchOption {
  id: number;
  name: string;
}

interface CatalogItem {
  id: string;
  templateId: number | null;
  reportKey: string;
  identifier: string;
  name: string;
  description: string | null;
  category: string;
  defaultBranchId: number | null;
  defaultFormat: 'CSV' | 'JSON';
  isCustom: boolean;
  supportsDateRange: boolean;
  createdAt: string | null;
}

interface ExecutionRecord {
  id: number;
  executionId: string;
  reportKey: string;
  templateId: number | null;
  reportName: string;
  category: string;
  operatorName: string;
  branchId: number | null;
  startDate: string | null;
  endDate: string | null;
  exportFormat: string;
  rows: number;
  exportedRows: number;
  durationMs: number;
  status: string;
  errorMessage: string | null;
  timestamp: string;
}

interface ScheduleRecord {
  id: number;
  label: string;
  reportKey: string;
  templateId: number | null;
  reportName: string;
  category: string;
  branchId: number | null;
  frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY';
  exportFormat: 'CSV' | 'JSON';
  recipientEmails: string;
  isActive: boolean;
  lastRunAt: string | null;
  lastExecutionId: string | null;
  nextRunAt: string | null;
  createdAt: string;
}

interface RunResultColumn {
  key: string;
  label: string;
}

interface RunResultState {
  executionId: string;
  reportName: string;
  durationMs: number;
  exportFormat: 'CSV' | 'JSON';
  columns: RunResultColumn[];
  rows: Record<string, any>[];
}

function getDefaultDateRange() {
  const now = new Date();
  const end = now.toISOString().slice(0, 10);
  const startDt = new Date(now.getFullYear(), now.getMonth(), 1);
  const start = startDt.toISOString().slice(0, 10);
  return { start, end };
}

export default function EnterpriseReportsPage(): JSX.Element {
  const defaults = getDefaultDateRange();

  const [summary, setSummary] = useState<HubSummary>({
    totalExecutions: 0,
    completedExecutions: 0,
    activeSchedules: 0,
    totalSchedules: 0,
    avgComputeLatencyMs: 0,
    totalRecordsExported: 0,
  });
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [executions, setExecutions] = useState<ExecutionRecord[]>([]);
  const [schedules, setSchedules] = useState<ScheduleRecord[]>([]);

  const [loadingHub, setLoadingHub] = useState(true);
  const [activeTab, setActiveTab] = useState<'CATALOG' | 'LEDGER' | 'SCHEDULES'>('CATALOG');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Catalog filter & selection state
  const [catalogSearch, setCatalogSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [selectedItem, setSelectedItem] = useState<CatalogItem | null>(null);

  // Runner parameters state
  const [branchScope, setBranchScope] = useState('ALL');
  const [startDate, setStartDate] = useState(defaults.start);
  const [endDate, setEndDate] = useState(defaults.end);
  const [exportFormat, setExportFormat] = useState<'CSV' | 'JSON'>('CSV');
  const [runningQuery, setRunningQuery] = useState(false);
  const [runResult, setRunResult] = useState<RunResultState | null>(null);

  // Schedule Automated Report Modal state
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState(false);
  const [scheduleSubmitting, setScheduleSubmitting] = useState(false);
  const [scheduleForm, setScheduleForm] = useState({
    label: '',
    catalogId: '',
    branchId: 'ALL',
    frequency: 'WEEKLY' as 'DAILY' | 'WEEKLY' | 'MONTHLY',
    exportFormat: 'CSV' as 'CSV' | 'JSON',
    recipientEmails: '',
  });
  const [busyScheduleId, setBusyScheduleId] = useState<number | null>(null);

  // Save Custom Report Template Modal state
  const [isTemplateModalOpen, setIsTemplateModalOpen] = useState(false);
  const [templateSubmitting, setTemplateSubmitting] = useState(false);
  const [templateForm, setTemplateForm] = useState({
    name: '',
    description: '',
    baseReportKey: '',
    defaultBranchId: 'ALL',
    defaultFormat: 'CSV' as 'CSV' | 'JSON',
  });

  const fetchHubData = useCallback(async () => {
    try {
      setLoadingHub(true);
      const data = await apiClient('/api/reports/hub');
      if (data) {
        if (data.summary) setSummary(data.summary);
        setBranches(Array.isArray(data.branches) ? data.branches : []);
        const nextCatalog: CatalogItem[] = Array.isArray(data.catalog) ? data.catalog : [];
        setCatalog(nextCatalog);
        setExecutions(Array.isArray(data.executions) ? data.executions : []);
        setSchedules(Array.isArray(data.schedules) ? data.schedules : []);

        setSelectedItem((prev) => {
          if (prev && nextCatalog.some((c) => c.id === prev.id)) return prev;
          return nextCatalog[0] || null;
        });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to load Enterprise Reports Hub.' });
    } finally {
      setLoadingHub(false);
    }
  }, []);

  useEffect(() => {
    fetchHubData();
  }, [fetchHubData]);

  // Dynamic category tabs derived strictly from API catalog
  const categories = Array.from(new Set(catalog.map((c) => c.category)));

  const filteredCatalog = catalog.filter((item) => {
    if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.identifier.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      (item.description || '').toLowerCase().includes(q)
    );
  });

  const handleSelectCatalogItem = (item: CatalogItem) => {
    setSelectedItem(item);
    setBranchScope(item.defaultBranchId ? String(item.defaultBranchId) : 'ALL');
    setExportFormat(item.defaultFormat || 'CSV');
    setRunResult(null);
  };

  const handleRunQuery = async () => {
    if (!selectedItem) return;
    try {
      setRunningQuery(true);
      setFeedback(null);
      const res = await apiClient('/api/reports/run', {
        method: 'POST',
        body: JSON.stringify({
          reportKey: selectedItem.reportKey,
          templateId: selectedItem.templateId,
          branchId: branchScope === 'ALL' ? null : Number(branchScope),
          startDate,
          endDate,
          exportFormat,
        }),
      });

      if (res) {
        setRunResult({
          executionId: res.execution?.executionId || '',
          reportName: res.execution?.reportName || selectedItem.name,
          durationMs: Number(res.execution?.durationMs || 0),
          exportFormat,
          columns: Array.isArray(res.columns) ? res.columns : [],
          rows: Array.isArray(res.rows) ? res.rows : [],
        });
        await fetchHubData();
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to execute report query.' });
    } finally {
      setRunningQuery(false);
    }
  };

  const handleDownloadExport = async () => {
    if (!runResult || runResult.rows.length === 0) return;

    let blob: Blob;
    let ext = 'csv';

    if (runResult.exportFormat === 'JSON') {
      ext = 'json';
      blob = new Blob([JSON.stringify(runResult.rows, null, 2)], {
        type: 'application/json;charset=utf-8;',
      });
    } else {
      const headers = runResult.columns.map((c) => `"${c.label.replace(/"/g, '""')}"`).join(',');
      const bodyLines = runResult.rows.map((row) =>
        runResult.columns
          .map((col) => {
            const raw = row[col.key];
            const str = raw !== null && raw !== undefined ? String(raw) : '';
            return `"${str.replace(/"/g, '""')}"`;
          })
          .join(',')
      );
      blob = new Blob([[headers, ...bodyLines].join('\n')], {
        type: 'text/csv;charset=utf-8;',
      });
    }

    const safeName = runResult.reportName.replace(/[^A-Za-z0-9_-]+/g, '_');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `SmartCare_${safeName}_${startDate}_to_${endDate}.${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    // Log audited export in PostgreSQL so KPI reflects verified downloads
    if (runResult.executionId) {
      try {
        await apiClient(`/api/reports/executions/${encodeURIComponent(runResult.executionId)}/export`, {
          method: 'POST',
        });
        await fetchHubData();
      } catch {
        // Non-blocking audit ping
      }
    }
  };

  const openScheduleModal = () => {
    const initialTarget = selectedItem || catalog[0] || null;
    setScheduleForm({
      label: '',
      catalogId: initialTarget ? initialTarget.id : '',
      branchId: 'ALL',
      frequency: 'WEEKLY',
      exportFormat: 'CSV',
      recipientEmails: '',
    });
    setIsScheduleModalOpen(true);
  };

  const handleActivateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    const matched = catalog.find((c) => c.id === scheduleForm.catalogId);
    if (!matched) {
      alert('Please select a target report.');
      return;
    }

    try {
      setScheduleSubmitting(true);
      setFeedback(null);
      const res = await apiClient('/api/reports/schedules', {
        method: 'POST',
        body: JSON.stringify({
          label: scheduleForm.label.trim(),
          reportKey: matched.reportKey,
          templateId: matched.templateId,
          branchId: scheduleForm.branchId === 'ALL' ? null : Number(scheduleForm.branchId),
          frequency: scheduleForm.frequency,
          exportFormat: scheduleForm.exportFormat,
          recipientEmails: scheduleForm.recipientEmails.trim(),
        }),
      });
      setIsScheduleModalOpen(false);
      setFeedback({ type: 'success', text: res?.message || 'Report schedule activated.' });
      await fetchHubData();
    } catch (err: any) {
      alert(err.message || 'Failed to activate report schedule.');
    } finally {
      setScheduleSubmitting(false);
    }
  };

  const handleToggleSchedule = async (id: number) => {
    try {
      setBusyScheduleId(id);
      await apiClient(`/api/reports/schedules/${id}/toggle`, { method: 'PATCH' });
      await fetchHubData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to update schedule.' });
    } finally {
      setBusyScheduleId(null);
    }
  };

  const handleRunScheduleNow = async (id: number) => {
    try {
      setBusyScheduleId(id);
      setFeedback(null);
      const res = await apiClient(`/api/reports/schedules/${id}/run`, { method: 'POST' });
      setFeedback({ type: 'success', text: res?.message || 'Scheduled report executed.' });
      await fetchHubData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to run scheduled report.' });
    } finally {
      setBusyScheduleId(null);
    }
  };

  const handleDeleteSchedule = async (id: number) => {
    try {
      setBusyScheduleId(id);
      await apiClient(`/api/reports/schedules/${id}`, { method: 'DELETE' });
      await fetchHubData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to delete schedule.' });
    } finally {
      setBusyScheduleId(null);
    }
  };

  const openTemplateModal = () => {
    const coreEngines = catalog.filter((c) => !c.isCustom);
    setTemplateForm({
      name: '',
      description: '',
      baseReportKey: selectedItem?.reportKey || coreEngines[0]?.reportKey || '',
      defaultBranchId: 'ALL',
      defaultFormat: 'CSV',
    });
    setIsTemplateModalOpen(true);
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setTemplateSubmitting(true);
      setFeedback(null);
      const res = await apiClient('/api/reports/templates', {
        method: 'POST',
        body: JSON.stringify({
          name: templateForm.name.trim(),
          description: templateForm.description.trim() || null,
          baseReportKey: templateForm.baseReportKey,
          defaultBranchId:
            templateForm.defaultBranchId === 'ALL' ? null : Number(templateForm.defaultBranchId),
          defaultFormat: templateForm.defaultFormat,
        }),
      });
      setIsTemplateModalOpen(false);
      setFeedback({ type: 'success', text: res?.message || 'Custom report template saved.' });
      await fetchHubData();
    } catch (err: any) {
      alert(err.message || 'Failed to save custom report template.');
    } finally {
      setTemplateSubmitting(false);
    }
  };

  const handleArchiveTemplate = async (templateId: number) => {
    try {
      await apiClient(`/api/reports/templates/${templateId}`, { method: 'DELETE' });
      await fetchHubData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to remove template.' });
    }
  };

  const formatCellValue = (val: any) => {
    if (val === null || val === undefined || val === '') return '—';
    const str = String(val);
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(str)) {
      return new Date(str).toLocaleString('en-KE');
    }
    return str;
  };

  const coreEngineOptions = catalog.filter((c) => !c.isCustom);

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <p className="text-[11px] font-bold text-gray-400 tracking-wide mb-1">
            Enterprise Control <span className="mx-1">&rsaquo;</span>{' '}
            <span className="text-[#041F56]">Pharmacy Analytics Hub</span>
          </p>
          <div className="flex items-center gap-2.5">
            <BarChart3 className="w-6 h-6 text-[#0554F4] shrink-0" />
            <h1 className="text-2xl sm:text-3xl font-black text-[#041F56] tracking-tight">
              Enterprise Reports &amp; Analytics Engine
            </h1>
          </div>
          <p className="text-[#176E84] text-xs sm:text-sm mt-1">
            Query across dispensing sales velocity, FEFO batch expiry, insurance claims, treasury clearing, and statutory KRA audit ledgers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          <button
            type="button"
            onClick={openTemplateModal}
            className="px-4 py-2.5 bg-white hover:bg-gray-50 text-[#041F56] border border-gray-200 rounded-xl text-xs font-bold transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4 text-[#0554F4]" /> New Template
          </button>

          <button
            type="button"
            onClick={openScheduleModal}
            className="flex-1 lg:flex-none px-4 py-2.5 bg-white hover:bg-gray-50 text-[#041F56] border border-gray-200 rounded-xl text-xs font-bold shadow-sm transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Clock className="w-4 h-4 text-[#0554F4]" /> Schedule Automated Report
          </button>

          <button
            type="button"
            onClick={fetchHubData}
            title="Refresh analytics hub"
            className="p-2.5 bg-white hover:bg-gray-50 text-gray-600 border border-gray-200 rounded-xl transition-all"
          >
            <RefreshCw className={`w-4 h-4 ${loadingHub ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-xs font-bold ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4 Live KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 w-full">
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              TOTAL EXECUTIONS
            </span>
            <h2 className="text-2xl font-black text-[#041F56] tracking-tight font-mono mt-2">
              {summary.totalExecutions.toLocaleString()}
            </h2>
            <p className="text-[11px] font-bold text-emerald-600 mt-1">
              {summary.completedExecutions} Completed
            </p>
          </div>
          <div className="p-3 bg-blue-50 text-[#0554F4] rounded-2xl shrink-0">
            <BarChart3 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              ACTIVE SCHEDULES
            </span>
            <h2 className="text-2xl font-black text-emerald-600 tracking-tight font-mono mt-2">
              {summary.activeSchedules} Jobs
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">Autonomous Push</p>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl shrink-0">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              AVG COMPUTE LATENCY
            </span>
            <h2 className="text-2xl font-black text-purple-700 tracking-tight font-mono mt-2">
              {summary.avgComputeLatencyMs} ms
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">Query Engine Speed</p>
          </div>
          <div className="p-3 bg-purple-50 text-purple-700 rounded-2xl shrink-0">
            <Cpu className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              TOTAL RECORDS EXPORTED
            </span>
            <h2 className="text-2xl font-black text-amber-600 tracking-tight font-mono mt-2">
              {summary.totalRecordsExported.toLocaleString()}
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">Data Pipeline Volume</p>
          </div>
          <div className="p-3 bg-amber-50 text-amber-600 rounded-2xl shrink-0">
            <Database className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* 3 Primary Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('CATALOG')}
          className={`px-4 py-2.5 rounded-full text-xs font-bold transition-all inline-flex items-center gap-2 whitespace-nowrap border ${
            activeTab === 'CATALOG'
              ? 'bg-[#041F56] text-white border-[#041F56] shadow-sm'
              : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" /> Report Catalog &amp; Runner ({catalog.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('LEDGER')}
          className={`px-4 py-2.5 rounded-full text-xs font-bold transition-all inline-flex items-center gap-2 whitespace-nowrap border ${
            activeTab === 'LEDGER'
              ? 'bg-[#041F56] text-white border-[#041F56] shadow-sm'
              : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
          }`}
        >
          <Activity className="w-3.5 h-3.5" /> Execution Ledger ({executions.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('SCHEDULES')}
          className={`px-4 py-2.5 rounded-full text-xs font-bold transition-all inline-flex items-center gap-2 whitespace-nowrap border ${
            activeTab === 'SCHEDULES'
              ? 'bg-[#041F56] text-white border-[#041F56] shadow-sm'
              : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
          }`}
        >
          <Clock className="w-3.5 h-3.5" /> Automated Schedules ({schedules.length})
        </button>
      </div>

      {/* TAB 1: REPORT CATALOG & RUNNER */}
      {activeTab === 'CATALOG' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 w-full items-start">
          {/* Left Panel: Report Catalog */}
          <div className="xl:col-span-4 bg-white rounded-3xl shadow-sm border border-gray-100 p-5 space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-xs font-black text-[#041F56] uppercase tracking-wider">
                REPORT CATALOG ({filteredCatalog.length})
              </h2>
              <span className="text-[11px] font-semibold text-gray-400">Live PostgreSQL Model</span>
            </div>

            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
                <Search className="w-3.5 h-3.5" />
              </span>
              <input
                type="text"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="Search templates or metrics..."
                className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-xs font-medium text-gray-900 bg-gray-50/50 outline-none focus:ring-2 focus:ring-[#0554F4]"
              />
            </div>

            {/* Dynamic Category Pills */}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setCategoryFilter('ALL')}
                className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all ${
                  categoryFilter === 'ALL'
                    ? 'bg-[#0554F4] text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                All Modules ({catalog.length})
              </button>
              {categories.map((cat) => {
                const count = catalog.filter((c) => c.category === cat).length;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all ${
                      categoryFilter === cat
                        ? 'bg-[#0554F4] text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {cat} ({count})
                  </button>
                );
              })}
            </div>

            {/* Catalog List */}
            <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
              {loadingHub ? (
                <div className="py-12 text-center text-xs text-gray-400 animate-pulse">
                  Loading pharmacy report catalog...
                </div>
              ) : filteredCatalog.length === 0 ? (
                <div className="py-12 text-center text-xs text-gray-400">
                  No report definitions match your search filter.
                </div>
              ) : (
                filteredCatalog.map((item) => {
                  const isSelected = selectedItem?.id === item.id;
                  return (
                    <div
                      key={item.id}
                      onClick={() => handleSelectCatalogItem(item)}
                      className={`p-3.5 rounded-2xl border cursor-pointer transition-all flex items-start justify-between gap-3 ${
                        isSelected
                          ? 'bg-[#F5F8FE] border-[#0554F4] ring-1 ring-[#0554F4]'
                          : 'bg-white border-gray-100 hover:border-gray-200 hover:bg-gray-50/50'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`p-2 rounded-xl shrink-0 ${
                            isSelected
                              ? 'bg-blue-100 text-[#0554F4]'
                              : 'bg-gray-100 text-gray-500'
                          }`}
                        >
                          <BarChart3 className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-black text-[#041F56] truncate">{item.name}</p>
                          <p className="text-[11px] text-gray-500 line-clamp-2 mt-0.5">
                            {item.description ||
                              (item.createdAt
                                ? `Saved on ${new Date(item.createdAt).toLocaleDateString()}`
                                : item.identifier)}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <span className="px-2 py-0.5 rounded bg-blue-50 text-[#0554F4] text-[9px] font-black uppercase tracking-wider whitespace-nowrap">
                          {item.category}
                        </span>
                        {item.isCustom && item.templateId && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleArchiveTemplate(item.templateId!);
                            }}
                            title="Remove custom template"
                            className="text-gray-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Panel: Query Runner + Data Grid Preview */}
          <div className="xl:col-span-8 space-y-5">
            {/* Parameter Runner Card */}
            <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6 space-y-5">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                  <h2 className="text-base font-black text-[#041F56]">
                    {selectedItem ? selectedItem.name : 'Select a Report from Catalog'}
                  </h2>
                  <p className="text-[11px] font-mono text-gray-400 mt-0.5">
                    Identifier: {selectedItem?.identifier || '—'}
                  </p>
                </div>

                <div className="flex items-center gap-2.5 w-full sm:w-auto">
                  {runResult && runResult.rows.length > 0 && (
                    <button
                      type="button"
                      onClick={handleDownloadExport}
                      className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-sm transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Download className="w-4 h-4" /> Export {runResult.exportFormat}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={!selectedItem || runningQuery}
                    onClick={handleRunQuery}
                    className="flex-1 sm:flex-none px-5 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-50"
                  >
                    {runningQuery ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    {runningQuery ? 'Executing...' : 'Run Query'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-3 border-t border-gray-100">
                <div>
                  <label className="block text-[11px] font-black text-[#041F56] mb-1.5">
                    Branch Scope
                  </label>
                  <select
                    value={branchScope}
                    onChange={(e) => setBranchScope(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    <option value="ALL">All Locations ({branches.length})</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-black text-[#041F56] mb-1.5">
                    Start Date
                  </label>
                  <input
                    type="date"
                    disabled={selectedItem ? !selectedItem.supportsDateRange : false}
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-mono font-semibold text-gray-900 bg-white outline-none focus:ring-2 focus:ring-[#0554F4] disabled:bg-gray-100 disabled:text-gray-400"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-black text-[#041F56] mb-1.5">
                    End Date
                  </label>
                  <input
                    type="date"
                    disabled={selectedItem ? !selectedItem.supportsDateRange : false}
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-mono font-semibold text-gray-900 bg-white outline-none focus:ring-2 focus:ring-[#0554F4] disabled:bg-gray-100 disabled:text-gray-400"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-black text-[#041F56] mb-1.5">
                    Export Format
                  </label>
                  <select
                    value={exportFormat}
                    onChange={(e) => setExportFormat(e.target.value as 'CSV' | 'JSON')}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    <option value="CSV">CSV</option>
                    <option value="JSON">JSON</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Data Grid Preview Card */}
            <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden min-h-[380px] flex flex-col">
              <div className="px-6 py-4 border-b border-gray-100 bg-gray-50/40 flex flex-wrap justify-between items-center gap-2">
                <h3 className="text-xs font-black text-[#041F56] uppercase tracking-wider">
                  DATA GRID PREVIEW
                </h3>
                {runResult && (
                  <span className="text-[11px] font-mono font-bold text-[#176E84]">
                    {runResult.executionId} &bull; {runResult.rows.length} Rows &bull;{' '}
                    {runResult.durationMs} ms
                  </span>
                )}
              </div>

              {runningQuery ? (
                <div className="flex-1 flex flex-col items-center justify-center py-20 gap-3 text-gray-400">
                  <Loader2 className="w-8 h-8 animate-spin text-[#0554F4]" />
                  <p className="text-xs font-bold text-[#041F56]">
                    Executing tenant-scoped PostgreSQL query...
                  </p>
                </div>
              ) : !runResult ? (
                <div className="flex-1 flex flex-col items-center justify-center py-20 px-6 text-center space-y-2">
                  <FileText className="w-8 h-8 text-gray-300" />
                  <p className="text-sm font-black text-[#041F56]">No Report Generated Yet</p>
                  <p className="text-xs text-gray-400">
                    Select your operational parameters above and click{' '}
                    <strong className="text-gray-600">Run Query</strong> to execute.
                  </p>
                </div>
              ) : runResult.rows.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center py-20 px-6 text-center space-y-2">
                  <FileText className="w-8 h-8 text-gray-300" />
                  <p className="text-sm font-black text-[#041F56]">0 Matching Records</p>
                  <p className="text-xs text-gray-400">
                    Query completed in {runResult.durationMs} ms. Adjust the date range or branch scope to expand results.
                  </p>
                </div>
              ) : (
                <div className="w-full overflow-x-auto">
                  <table className="w-full min-w-[900px] divide-y divide-gray-100 text-left">
                    <thead className="bg-gray-50/80">
                      <tr>
                        {runResult.columns.map((col) => (
                          <th
                            key={col.key}
                            className="px-5 py-3.5 text-[10px] font-black text-[#176E84] uppercase tracking-wider whitespace-nowrap"
                          >
                            {col.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 text-xs font-medium">
                      {runResult.rows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-gray-50/60 transition-colors">
                          {runResult.columns.map((col, cIdx) => (
                            <td
                              key={col.key}
                              className={`px-5 py-3.5 whitespace-nowrap ${
                                cIdx === 0 ? 'font-mono font-bold text-[#041F56]' : 'text-gray-700'
                              }`}
                            >
                              {formatCellValue(row[col.key])}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: EXECUTION LEDGER */}
      {activeTab === 'LEDGER' && (
        <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center">
            <div>
              <h2 className="text-xs font-black text-[#041F56] uppercase tracking-wider">
                EXECUTION HISTORY &amp; BACKGROUND RUNS
              </h2>
              <p className="text-[11px] text-gray-400 mt-0.5">
                Detailed PostgreSQL audit log of generated query runs
              </p>
            </div>
            <span className="text-xs font-mono font-bold text-[#0554F4]">
              {executions.length} Total Runs
            </span>
          </div>

          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[1050px] divide-y divide-gray-100 text-left">
              <thead className="bg-gray-50/70">
                <tr>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                    EXECUTION ID
                  </th>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                    REPORT NAME
                  </th>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                    CATEGORY
                  </th>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                    OPERATOR
                  </th>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                    ROWS
                  </th>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                    DURATION
                  </th>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                    TIMESTAMP
                  </th>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                    STATUS
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-xs font-medium">
                {executions.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-16 text-center text-gray-400">
                      No report executions recorded yet. Run a report from the catalog to start the audit ledger.
                    </td>
                  </tr>
                ) : (
                  executions.map((exec) => (
                    <tr key={exec.id} className="hover:bg-gray-50/60 transition-colors">
                      <td className="px-6 py-4 font-mono font-bold text-[#0554F4] whitespace-nowrap">
                        {exec.executionId}
                      </td>
                      <td className="px-6 py-4 font-bold text-[#041F56]">{exec.reportName}</td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="px-2.5 py-0.5 rounded bg-blue-50 text-[#0554F4] text-[10px] font-black uppercase tracking-wider">
                          {exec.category}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-gray-700 whitespace-nowrap">
                        {exec.operatorName}
                      </td>
                      <td className="px-6 py-4 text-right font-mono font-bold text-gray-800 whitespace-nowrap">
                        {exec.rows.toLocaleString()}
                      </td>
                      <td className="px-6 py-4 text-right font-mono text-gray-600 whitespace-nowrap">
                        {exec.durationMs} ms
                      </td>
                      <td className="px-6 py-4 font-mono text-gray-500 whitespace-nowrap">
                        {exec.timestamp ? new Date(exec.timestamp).toLocaleString('en-KE') : '—'}
                      </td>
                      <td className="px-6 py-4 text-right whitespace-nowrap">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase border ${
                            exec.status === 'COMPLETED'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {exec.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: AUTOMATED SCHEDULES */}
      {activeTab === 'SCHEDULES' && (
        <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
          {schedules.length === 0 ? (
            <div className="py-16 px-6 text-center text-xs text-gray-500 italic">
              No recurring report schedules configured. Click &ldquo;Schedule Automated Report&rdquo; to automate delivery.
            </div>
          ) : (
            <div className="w-full overflow-x-auto">
              <table className="w-full min-w-[1050px] divide-y divide-gray-100 text-left">
                <thead className="bg-gray-50/70">
                  <tr>
                    <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                      SCHEDULE LABEL
                    </th>
                    <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                      TARGET REPORT
                    </th>
                    <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                      FREQUENCY / FORMAT
                    </th>
                    <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                      RECIPIENTS
                    </th>
                    <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                      LAST RUN
                    </th>
                    <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                      STATUS
                    </th>
                    <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                      ACTIONS
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-xs font-medium">
                  {schedules.map((s) => (
                    <tr key={s.id} className="hover:bg-gray-50/60 transition-colors">
                      <td className="px-6 py-4 font-bold text-[#041F56] whitespace-nowrap">
                        {s.label}
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-semibold text-gray-800">{s.reportName}</p>
                        <p className="text-[10px] text-[#0554F4] font-bold uppercase">
                          {s.category}
                        </p>
                      </td>
                      <td className="px-6 py-4 font-mono text-gray-700 whitespace-nowrap">
                        {s.frequency} &bull; {s.exportFormat}
                      </td>
                      <td className="px-6 py-4 text-gray-600 max-w-[240px] truncate">
                        {s.recipientEmails}
                      </td>
                      <td className="px-6 py-4 font-mono text-gray-500 whitespace-nowrap">
                        {s.lastRunAt ? (
                          <div>
                            <p>{new Date(s.lastRunAt).toLocaleString('en-KE')}</p>
                            {s.lastExecutionId && (
                              <p className="text-[10px] text-[#0554F4]">{s.lastExecutionId}</p>
                            )}
                          </div>
                        ) : (
                          'Never'
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase border ${
                            s.isActive
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-gray-100 text-gray-500 border-gray-200'
                          }`}
                        >
                          {s.isActive ? 'ACTIVE' : 'PAUSED'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busyScheduleId === s.id}
                            onClick={() => handleRunScheduleNow(s.id)}
                            className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-[#0554F4] rounded-lg text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <Play className="w-3 h-3" /> Run Now
                          </button>
                          <button
                            type="button"
                            disabled={busyScheduleId === s.id}
                            onClick={() => handleToggleSchedule(s.id)}
                            className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <Pause className="w-3 h-3" /> {s.isActive ? 'Pause' : 'Resume'}
                          </button>
                          <button
                            type="button"
                            disabled={busyScheduleId === s.id}
                            onClick={() => handleDeleteSchedule(s.id)}
                            className="p-1.5 text-gray-400 hover:text-rose-600 disabled:opacity-50"
                            title="Delete schedule"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SCHEDULE AUTOMATED REPORT MODAL */}
      {isScheduleModalOpen && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-black text-[#041F56]">Schedule Automated Report</h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Automate periodic compilation and distribution
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsScheduleModalOpen(false)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleActivateSchedule} className="space-y-4">
              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Schedule Label *
                </label>
                <input
                  required
                  minLength={3}
                  type="text"
                  value={scheduleForm.label}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, label: e.target.value })}
                  placeholder="Enter schedule name"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Target Report *
                </label>
                <select
                  required
                  value={scheduleForm.catalogId}
                  onChange={(e) => setScheduleForm({ ...scheduleForm, catalogId: e.target.value })}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                >
                  <option value="">-- Select Report --</option>
                  {catalog.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.category})
                    </option>
                  ))}
                </select>
              </div>

              {branches.length > 0 && (
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Branch Scope
                  </label>
                  <select
                    value={scheduleForm.branchId}
                    onChange={(e) => setScheduleForm({ ...scheduleForm, branchId: e.target.value })}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    <option value="ALL">All Branch Locations</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Frequency *
                  </label>
                  <select
                    required
                    value={scheduleForm.frequency}
                    onChange={(e) =>
                      setScheduleForm({
                        ...scheduleForm,
                        frequency: e.target.value as 'DAILY' | 'WEEKLY' | 'MONTHLY',
                      })
                    }
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    <option value="DAILY">Daily</option>
                    <option value="WEEKLY">Weekly</option>
                    <option value="MONTHLY">Monthly</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">Format</label>
                  <select
                    value={scheduleForm.exportFormat}
                    onChange={(e) =>
                      setScheduleForm({
                        ...scheduleForm,
                        exportFormat: e.target.value as 'CSV' | 'JSON',
                      })
                    }
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    <option value="CSV">CSV Spreadsheet</option>
                    <option value="JSON">JSON Payload</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Recipient Emails (Comma-separated) *
                </label>
                <input
                  required
                  type="text"
                  value={scheduleForm.recipientEmails}
                  onChange={(e) =>
                    setScheduleForm({ ...scheduleForm, recipientEmails: e.target.value })
                  }
                  placeholder="Enter one or more recipient email addresses"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsScheduleModalOpen(false)}
                  className="py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={scheduleSubmitting}
                  className="py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 disabled:opacity-50"
                >
                  {scheduleSubmitting ? 'Activating...' : 'Activate Schedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SAVE CUSTOM REPORT TEMPLATE MODAL */}
      {isTemplateModalOpen && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-black text-[#041F56]">Save Custom Report Template</h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Persist a reusable pharmacy report preset in PostgreSQL
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsTemplateModalOpen(false)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateTemplate} className="space-y-4">
              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Template Name *
                </label>
                <input
                  required
                  minLength={3}
                  type="text"
                  value={templateForm.name}
                  onChange={(e) => setTemplateForm({ ...templateForm, name: e.target.value })}
                  placeholder="Enter custom template title"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Underlying Live Dataset *
                </label>
                <select
                  required
                  value={templateForm.baseReportKey}
                  onChange={(e) =>
                    setTemplateForm({ ...templateForm, baseReportKey: e.target.value })
                  }
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                >
                  {coreEngineOptions.map((eng) => (
                    <option key={eng.reportKey} value={eng.reportKey}>
                      {eng.name} ({eng.category})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Description
                </label>
                <input
                  type="text"
                  value={templateForm.description}
                  onChange={(e) =>
                    setTemplateForm({ ...templateForm, description: e.target.value })
                  }
                  placeholder="Optional operational scope notes"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Default Branch
                  </label>
                  <select
                    value={templateForm.defaultBranchId}
                    onChange={(e) =>
                      setTemplateForm({ ...templateForm, defaultBranchId: e.target.value })
                    }
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    <option value="ALL">All Locations</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Default Format
                  </label>
                  <select
                    value={templateForm.defaultFormat}
                    onChange={(e) =>
                      setTemplateForm({
                        ...templateForm,
                        defaultFormat: e.target.value as 'CSV' | 'JSON',
                      })
                    }
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    <option value="CSV">CSV</option>
                    <option value="JSON">JSON</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsTemplateModalOpen(false)}
                  className="py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={templateSubmitting}
                  className="py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 disabled:opacity-50"
                >
                  {templateSubmitting ? 'Saving...' : 'Save Template'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}