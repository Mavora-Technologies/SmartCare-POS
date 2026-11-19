'use client';

import { useState, useEffect, useCallback, JSX } from 'react';
import { apiClient } from '@/lib/apiClient';
import {
  SlidersHorizontal,
  BookmarkPlus,
  Play,
  CheckCircle2,
  Plus,
  Trash2,
  FileText,
  Download,
  AlertCircle,
  X,
  Loader2,
} from 'lucide-react';

interface BuilderFieldDef {
  key: string;
  label: string;
  dataType: 'STRING' | 'CURRENCY' | 'NUMBER' | 'DATE';
  defaultSelected?: boolean;
}

interface BuilderDomainDef {
  key: string;
  engineKey: string;
  category: string;
  title: string;
  subtitle: string;
  fields: BuilderFieldDef[];
}

interface BranchOption {
  id: number;
  name: string;
}

interface SavedTemplateItem {
  id: number;
  identifier: string;
  name: string;
  description: string | null;
  baseReportKey: string;
  category: string;
  defaultBranchId: number | null;
  defaultFormat: string;
  builderConfig: {
    domainKey?: string;
    startDate?: string | null;
    endDate?: string | null;
    maxRows?: number;
    projections?: ProjectionColumnConfig[];
    predicates?: PredicateCondition[];
  } | null;
}

interface ProjectionColumnConfig {
  fieldKey: string;
  alias: string;
  aggregation: 'NONE' | 'SUM' | 'AVG' | 'COUNT' | 'MIN' | 'MAX';
}

interface PredicateCondition {
  id: string;
  fieldKey: string;
  operator: 'EQUALS' | 'CONTAINS' | 'GREATER_THAN' | 'LESS_THAN';
  value: string;
}

interface PreviewResult {
  executionId: string;
  durationMs: number;
  matchedCount: number;
  columns: { key: string; label: string }[];
  rows: Record<string, any>[];
}

function getDefaultBuilderDates() {
  const now = new Date();
  const end = now.toISOString().slice(0, 10);
  const startDt = new Date(now);
  startDt.setDate(now.getDate() - 30);
  const start = startDt.toISOString().slice(0, 10);
  return { start, end };
}

export default function CustomReportBuilderPage(): JSX.Element {
  const defaultDates = getDefaultBuilderDates();

  const [domains, setDomains] = useState<BuilderDomainDef[]>([]);
  const [aggregations, setAggregations] = useState<string[]>([
    'NONE',
    'SUM',
    'AVG',
    'COUNT',
    'MIN',
    'MAX',
  ]);
  const [operators, setOperators] = useState<string[]>([
    'EQUALS',
    'CONTAINS',
    'GREATER_THAN',
    'LESS_THAN',
  ]);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [savedTemplates, setSavedTemplates] = useState<SavedTemplateItem[]>([]);

  const [loadingMeta, setLoadingMeta] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Step 1: Primary Dataset Domain
  const [selectedDomainKey, setSelectedDomainKey] = useState<string>('');

  // Step 2: Projection Columns & Aliases
  const [projections, setProjections] = useState<ProjectionColumnConfig[]>([]);

  // Step 3: Filter Predicates & Date Boundary
  const [branchId, setBranchId] = useState('ALL');
  const [startDate, setStartDate] = useState(defaultDates.start);
  const [endDate, setEndDate] = useState(defaultDates.end);
  const [maxRows, setMaxRows] = useState(100);
  const [predicates, setPredicates] = useState<PredicateCondition[]>([]);

  // Step 4: Output Preview & Execution State
  const [runningQuery, setRunningQuery] = useState(false);
  const [preview, setPreview] = useState<PreviewResult | null>(null);

  // Save Template Modal State
  const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [templateDescription, setTemplateDescription] = useState('');
  const [savingTemplate, setSavingTemplate] = useState(false);

  const applyDomainDefaults = useCallback((domain: BuilderDomainDef) => {
    setSelectedDomainKey(domain.key);
    const initialCols = domain.fields
      .filter((f) => f.defaultSelected)
      .map((f) => ({
        fieldKey: f.key,
        alias: f.label,
        aggregation: 'NONE' as const,
      }));
    setProjections(initialCols);
    setPredicates([]);
    setPreview(null);
  }, []);

  const fetchMetadata = useCallback(async () => {
    try {
      setLoadingMeta(true);
      const data = await apiClient('/api/reports/custom/metadata');
      if (data) {
        const domList: BuilderDomainDef[] = Array.isArray(data.domains) ? data.domains : [];
        setDomains(domList);
        if (Array.isArray(data.aggregations) && data.aggregations.length > 0) {
          setAggregations(data.aggregations);
        }
        if (Array.isArray(data.operators) && data.operators.length > 0) {
          setOperators(data.operators);
        }
        setBranches(Array.isArray(data.branches) ? data.branches : []);
        setSavedTemplates(Array.isArray(data.savedTemplates) ? data.savedTemplates : []);

        setSelectedDomainKey((prev) => {
          if (prev && domList.some((d) => d.key === prev)) return prev;
          if (domList[0]) {
            const initialCols = domList[0].fields
              .filter((f) => f.defaultSelected)
              .map((f) => ({
                fieldKey: f.key,
                alias: f.label,
                aggregation: 'NONE' as const,
              }));
            setProjections(initialCols);
            return domList[0].key;
          }
          return '';
        });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to load custom builder metadata.' });
    } finally {
      setLoadingMeta(false);
    }
  }, []);

  useEffect(() => {
    fetchMetadata();
  }, [fetchMetadata]);

  const activeDomain = domains.find((d) => d.key === selectedDomainKey) || null;
  const selectedFieldKeys = new Set(projections.map((p) => p.fieldKey));

  const toggleProjectionField = (field: BuilderFieldDef) => {
    if (selectedFieldKeys.has(field.key)) {
      if (projections.length <= 1) {
        alert('At least one projection column must remain selected.');
        return;
      }
      setProjections((prev) => prev.filter((p) => p.fieldKey !== field.key));
    } else {
      setProjections((prev) => [
        ...prev,
        { fieldKey: field.key, alias: field.label, aggregation: 'NONE' },
      ]);
    }
  };

  const updateProjectionAlias = (idx: number, alias: string) => {
    setProjections((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], alias };
      return next;
    });
  };

  const updateProjectionAggregation = (idx: number, agg: string) => {
    setProjections((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], aggregation: agg as ProjectionColumnConfig['aggregation'] };
      return next;
    });
  };

  const removeProjectionRow = (idx: number) => {
    if (projections.length <= 1) {
      alert('At least one projection column is required.');
      return;
    }
    setProjections((prev) => prev.filter((_, i) => i !== idx));
  };

  const addPredicateCondition = () => {
    const firstField = activeDomain?.fields[0]?.key || '';
    setPredicates((prev) => [
      ...prev,
      {
        id: `pred-${Date.now()}-${prev.length}`,
        fieldKey: firstField,
        operator: 'CONTAINS',
        value: '',
      },
    ]);
  };

  const updatePredicate = (id: string, patch: Partial<PredicateCondition>) => {
    setPredicates((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const removePredicate = (id: string) => {
    setPredicates((prev) => prev.filter((p) => p.id !== id));
  };

  const handleLoadSavedTemplate = (tplIdStr: string) => {
    const tpl = savedTemplates.find((t) => String(t.id) === tplIdStr);
    if (!tpl) return;
    const cfg = tpl.builderConfig;
    const targetDomainKey = cfg?.domainKey || '';
    const targetDomain = domains.find((d) => d.key === targetDomainKey);
    if (!targetDomain) return;

    setSelectedDomainKey(targetDomain.key);
    setProjections(
      Array.isArray(cfg?.projections) && cfg.projections.length > 0
        ? cfg.projections
        : targetDomain.fields
            .filter((f) => f.defaultSelected)
            .map((f) => ({ fieldKey: f.key, alias: f.label, aggregation: 'NONE' }))
    );
    setPredicates(
      Array.isArray(cfg?.predicates)
        ? cfg.predicates.map((p, idx) => ({
            ...p,
            id: p.id || `loaded-${idx}`,
          }))
        : []
    );
    if (cfg?.startDate) setStartDate(cfg.startDate);
    if (cfg?.endDate) setEndDate(cfg.endDate);
    if (cfg?.maxRows) setMaxRows(Number(cfg.maxRows));
    setBranchId(tpl.defaultBranchId ? String(tpl.defaultBranchId) : 'ALL');
    setTemplateName(tpl.name);
    setPreview(null);
    setFeedback({ type: 'success', text: `Loaded saved template "${tpl.name}".` });
  };

  const handleRunQuery = async () => {
    if (!activeDomain) return;
    try {
      setRunningQuery(true);
      setFeedback(null);
      const res = await apiClient('/api/reports/custom/run', {
        method: 'POST',
        body: JSON.stringify({
          domainKey: activeDomain.key,
          templateName: templateName.trim() || undefined,
          branchId: branchId === 'ALL' ? null : Number(branchId),
          startDate,
          endDate,
          maxRows,
          projections,
          predicates: predicates.map(({ fieldKey, operator, value }) => ({
            fieldKey,
            operator,
            value,
          })),
        }),
      });

      if (res) {
        setPreview({
          executionId: res.executionId || '',
          durationMs: Number(res.durationMs || 0),
          matchedCount: Number(res.matchedCount || 0),
          columns: Array.isArray(res.columns) ? res.columns : [],
          rows: Array.isArray(res.rows) ? res.rows : [],
        });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to execute custom query.' });
    } finally {
      setRunningQuery(false);
    }
  };

  const openSaveTemplateModal = () => {
    setTemplateDescription(activeDomain?.subtitle || '');
    setIsSaveModalOpen(true);
  };

  const handleSaveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDomain) return;
    try {
      setSavingTemplate(true);
      setFeedback(null);
      const res = await apiClient('/api/reports/custom/templates', {
        method: 'POST',
        body: JSON.stringify({
          name: templateName.trim(),
          description: templateDescription.trim() || null,
          domainKey: activeDomain.key,
          branchId: branchId === 'ALL' ? null : Number(branchId),
          startDate,
          endDate,
          maxRows,
          projections,
          predicates: predicates.map(({ fieldKey, operator, value }) => ({
            fieldKey,
            operator,
            value,
          })),
        }),
      });
      setIsSaveModalOpen(false);
      setFeedback({
        type: 'success',
        text: res?.message || `Saved template "${templateName.trim()}".`,
      });
      await fetchMetadata();
    } catch (err: any) {
      alert(err.message || 'Failed to save report template.');
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleExportPreviewCsv = async () => {
    if (!preview || preview.rows.length === 0) return;
    const headers = preview.columns.map((c) => `"${String(c.label).replace(/"/g, '""')}"`).join(',');
    const body = preview.rows.map((r) =>
      preview.columns
        .map((c) => {
          const v = r[c.key];
          const str = v !== null && v !== undefined ? String(v) : '';
          return `"${str.replace(/"/g, '""')}"`;
        })
        .join(',')
    );
    const blob = new Blob([[headers, ...body].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `SmartCare_Custom_${activeDomain?.key || 'Report'}_${startDate}_to_${endDate}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    try {
      await apiClient('/api/reports/custom/export-audit', {
        method: 'POST',
        body: JSON.stringify({
          executionId: preview.executionId,
          reportName: templateName.trim() || `Custom: ${activeDomain?.title || 'Report'}`,
          rowCount: preview.rows.length,
          branchId: branchId === 'ALL' ? null : Number(branchId),
          startDate,
          endDate,
        }),
      });
    } catch {
      // Non-blocking audit sync
    }
  };

  const formatCell = (val: any) => {
    if (val === null || val === undefined || val === '') return '—';
    const str = String(val);
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(str)) {
      return new Date(str).toLocaleString('en-KE');
    }
    return str;
  };

  const fieldLabelByKey: { [k: string]: string } = {};
  if (activeDomain) {
    for (const f of activeDomain.fields) fieldLabelByKey[f.key] = f.label;
  }

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <p className="text-[11px] font-bold text-gray-400 tracking-wide mb-1">
            Enterprise Control <span className="mx-1">&rsaquo;</span> Reporting Hub{' '}
            <span className="mx-1">&rsaquo;</span>{' '}
            <span className="text-[#041F56]">Custom Report Builder</span>
          </p>
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="w-6 h-6 text-[#0554F4] shrink-0" />
            <h1 className="text-2xl sm:text-3xl font-black text-[#041F56] tracking-tight">
              Pharmacy Custom Report Builder
            </h1>
          </div>
          <p className="text-[#176E84] text-xs sm:text-sm mt-1">
            Assemble tenant-scoped pharmacy datasets, choose projection columns &amp; aggregations, apply filter predicates, and save reusable templates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          {savedTemplates.length > 0 && (
            <select
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) handleLoadSavedTemplate(e.target.value);
              }}
              className="px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
            >
              <option value="">Load Saved Template ({savedTemplates.length})</option>
              {savedTemplates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            disabled={!activeDomain}
            onClick={openSaveTemplateModal}
            className="flex-1 sm:flex-none px-4 py-2.5 bg-white hover:bg-gray-50 text-[#041F56] border border-gray-200 rounded-xl text-xs font-bold shadow-sm transition-all inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-50"
          >
            <BookmarkPlus className="w-4 h-4 text-[#0554F4]" /> Save Template
          </button>

          <button
            type="button"
            disabled={!activeDomain || runningQuery}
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

      {/* STEP 1: SELECT PRIMARY DATASET DOMAIN */}
      <div className="bg-white p-6 sm:p-7 rounded-3xl shadow-sm border border-gray-100 space-y-5 w-full">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-[#0554F4] text-white text-xs font-black flex items-center justify-center">
              1
            </span>
            <h2 className="text-sm font-black text-[#041F56]">Select Primary Dataset Domain</h2>
          </div>
          <span className="text-[11px] font-semibold text-gray-400">
            Tenant-Isolated Pharmacy Entities
          </span>
        </div>

        {loadingMeta ? (
          <div className="py-10 text-center text-xs text-gray-400 animate-pulse">
            Loading pharmacy dataset entities...
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
            {domains.map((dom) => {
              const isSelected = dom.key === selectedDomainKey;
              return (
                <button
                  key={dom.key}
                  type="button"
                  onClick={() => applyDomainDefaults(dom)}
                  className={`p-4 rounded-2xl border text-left transition-all flex flex-col justify-between space-y-2 ${
                    isSelected
                      ? 'bg-[#F5F8FE] border-[#0554F4] ring-2 ring-blue-100'
                      : 'bg-white border-gray-200 hover:border-gray-300 hover:bg-gray-50/50'
                  }`}
                >
                  <div className="flex justify-between items-start gap-2">
                    <span
                      className={`text-xs font-black leading-snug ${
                        isSelected ? 'text-[#0554F4]' : 'text-[#041F56]'
                      }`}
                    >
                      {dom.title}
                    </span>
                    {isSelected && (
                      <CheckCircle2 className="w-4 h-4 text-[#0554F4] shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] text-gray-500 line-clamp-3 leading-relaxed">
                    {dom.subtitle}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* STEP 2: SELECT PROJECTION COLUMNS & ALIASES */}
      {activeDomain && (
        <div className="bg-white p-6 sm:p-7 rounded-3xl shadow-sm border border-gray-100 space-y-5 w-full">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-[#0554F4] text-white text-xs font-black flex items-center justify-center">
                2
              </span>
              <h2 className="text-sm font-black text-[#041F56]">
                Select Projection Columns &amp; Aliases ({projections.length} Chosen)
              </h2>
            </div>
            <span className="text-[11px] font-semibold text-gray-400">Toggle Fields Below</span>
          </div>

          {/* Field Pill Selector */}
          <div className="flex flex-wrap gap-2">
            {activeDomain.fields.map((field) => {
              const active = selectedFieldKeys.has(field.key);
              return (
                <button
                  key={field.key}
                  type="button"
                  onClick={() => toggleProjectionField(field)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all border inline-flex items-center gap-1.5 ${
                    active
                      ? 'bg-[#041F56] text-white border-[#041F56] shadow-sm'
                      : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  <span>{field.label}</span>
                  <span
                    className={`text-[9px] font-mono uppercase ${
                      active ? 'text-blue-200' : 'text-gray-400'
                    }`}
                  >
                    ({field.dataType})
                  </span>
                </button>
              );
            })}
          </div>

          {/* Alias & Aggregation Table */}
          <div className="w-full overflow-x-auto border border-gray-100 rounded-2xl">
            <table className="w-full min-w-[740px] divide-y divide-gray-100 text-left">
              <thead className="bg-gray-50/70">
                <tr>
                  <th className="px-5 py-3 text-[10px] font-black text-gray-400 uppercase tracking-wider">
                    FIELD KEY
                  </th>
                  <th className="px-5 py-3 text-[10px] font-black text-gray-400 uppercase tracking-wider">
                    CUSTOM DISPLAY ALIAS
                  </th>
                  <th className="px-5 py-3 text-[10px] font-black text-gray-400 uppercase tracking-wider">
                    MATHEMATICAL AGGREGATION
                  </th>
                  <th className="px-5 py-3 text-[10px] font-black text-gray-400 uppercase tracking-wider text-right">
                    REMOVE
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-xs">
                {projections.map((proj, idx) => (
                  <tr key={proj.fieldKey} className="hover:bg-gray-50/50">
                    <td className="px-5 py-3 font-mono font-bold text-[#041F56]">
                      {proj.fieldKey}
                    </td>
                    <td className="px-5 py-3">
                      <input
                        type="text"
                        value={proj.alias}
                        onChange={(e) => updateProjectionAlias(idx, e.target.value)}
                        className="w-full max-w-xs px-3 py-1.5 border border-gray-200 rounded-lg text-xs font-semibold text-gray-900 bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
                      />
                    </td>
                    <td className="px-5 py-3">
                      <select
                        value={proj.aggregation}
                        onChange={(e) => updateProjectionAggregation(idx, e.target.value)}
                        className="px-3 py-1.5 border border-gray-200 rounded-lg text-xs font-mono font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
                      >
                        {aggregations.map((agg) => (
                          <option key={agg} value={agg}>
                            {agg}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => removeProjectionRow(idx)}
                        className="p-1.5 text-gray-400 hover:text-rose-600 transition-colors"
                        title="Remove column"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* STEP 3: FILTER PREDICATES & DATE BOUNDARY */}
      <div className="bg-white p-6 sm:p-7 rounded-3xl shadow-sm border border-gray-100 space-y-5 w-full">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-[#0554F4] text-white text-xs font-black flex items-center justify-center">
              3
            </span>
            <h2 className="text-sm font-black text-[#041F56]">
              Filter Predicates &amp; Date Boundary
            </h2>
          </div>

          <button
            type="button"
            disabled={!activeDomain}
            onClick={addPredicateCondition}
            className="px-3.5 py-1.5 bg-white hover:bg-gray-50 text-[#041F56] border border-gray-200 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5 text-[#0554F4]" /> Add Condition
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1.5">Start Date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-mono font-semibold text-gray-900 bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1.5">End Date</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-mono font-semibold text-gray-900 bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1.5">
              Branch Scope
            </label>
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
            >
              <option value="ALL">All Branch Locations ({branches.length})</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1.5">
              Max Row Ceiling
            </label>
            <select
              value={maxRows}
              onChange={(e) => setMaxRows(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
            >
              <option value={25}>25 Rows</option>
              <option value={100}>100 Rows</option>
              <option value={250}>250 Rows</option>
              <option value={500}>500 Rows</option>
              <option value={1000}>1000 Rows</option>
            </select>
          </div>
        </div>

        {/* Dynamic Filter Predicates */}
        {predicates.length > 0 && (
          <div className="space-y-2.5 pt-2">
            {predicates.map((cond) => (
              <div
                key={cond.id}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center bg-gray-50 p-3 rounded-2xl border border-gray-200"
              >
                <select
                  value={cond.fieldKey}
                  onChange={(e) => updatePredicate(cond.id, { fieldKey: e.target.value })}
                  className="sm:col-span-4 px-3 py-2 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none"
                >
                  {(activeDomain?.fields || []).map((f) => (
                    <option key={f.key} value={f.key}>
                      {f.label}
                    </option>
                  ))}
                </select>

                <select
                  value={cond.operator}
                  onChange={(e) =>
                    updatePredicate(cond.id, {
                      operator: e.target.value as PredicateCondition['operator'],
                    })
                  }
                  className="sm:col-span-3 px-3 py-2 border border-gray-200 rounded-xl text-xs font-mono font-bold bg-white text-[#041F56] outline-none"
                >
                  {operators.map((op) => (
                    <option key={op} value={op}>
                      {op.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  value={cond.value}
                  onChange={(e) => updatePredicate(cond.id, { value: e.target.value })}
                  placeholder={`Filter ${fieldLabelByKey[cond.fieldKey] || 'value'}...`}
                  className="sm:col-span-4 px-3 py-2 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />

                <button
                  type="button"
                  onClick={() => removePredicate(cond.id)}
                  className="sm:col-span-1 flex justify-center text-gray-400 hover:text-rose-600 p-1.5"
                  title="Remove condition"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* STEP 4: OUTPUT PREVIEW */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden min-h-[340px] flex flex-col w-full">
        <div className="px-6 py-5 border-b border-gray-100 flex flex-wrap justify-between items-center gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-[#0554F4] text-white text-xs font-black flex items-center justify-center">
              4
            </span>
            <h2 className="text-xs font-black text-[#041F56] uppercase tracking-wider">
              OUTPUT PREVIEW
            </h2>
          </div>

          <div className="flex items-center gap-3">
            {preview && (
              <span className="text-[11px] font-mono font-bold text-[#176E84]">
                {preview.executionId} &bull; {preview.rows.length} of {preview.matchedCount} rows &bull;{' '}
                {preview.durationMs} ms
              </span>
            )}
            {preview && preview.rows.length > 0 && (
              <button
                type="button"
                onClick={handleExportPreviewCsv}
                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </button>
            )}
          </div>
        </div>

        {runningQuery ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 gap-3 text-gray-400">
            <Loader2 className="w-8 h-8 animate-spin text-[#0554F4]" />
            <p className="text-xs font-bold text-[#041F56]">
              Running custom tenant-scoped query...
            </p>
          </div>
        ) : !preview ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 px-6 text-center space-y-2">
            <FileText className="w-8 h-8 text-gray-300" />
            <p className="text-sm font-black text-[#041F56]">No Query Executed</p>
            <p className="text-xs text-gray-400">
              Configure your dataset columns and click{' '}
              <strong className="text-gray-600">Run Query</strong> above to stream records.
            </p>
          </div>
        ) : preview.rows.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-20 px-6 text-center space-y-2">
            <FileText className="w-8 h-8 text-gray-300" />
            <p className="text-sm font-black text-[#041F56]">0 Matching Records</p>
            <p className="text-xs text-gray-400">
              Adjust your date boundary or filter predicates and run the query again.
            </p>
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[820px] divide-y divide-gray-100 text-left">
              <thead className="bg-gray-50/80">
                <tr>
                  {preview.columns.map((col) => (
                    <th
                      key={col.key}
                      className="px-6 py-3.5 text-[10px] font-black text-[#176E84] uppercase tracking-wider whitespace-nowrap"
                    >
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-xs font-medium">
                {preview.rows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-gray-50/60 transition-colors">
                    {preview.columns.map((col, cIdx) => (
                      <td
                        key={col.key}
                        className={`px-6 py-3.5 whitespace-nowrap ${
                          cIdx === 0 ? 'font-mono font-bold text-[#041F56]' : 'text-gray-700'
                        }`}
                      >
                        {formatCell(row[col.key])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* SAVE REPORT TEMPLATE MODAL */}
      {isSaveModalOpen && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-black text-[#041F56]">Save Custom Report Template</h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Syncs directly into your Enterprise Reports Catalog &amp; Scheduler
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSaveModalOpen(false)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTemplate} className="space-y-4">
              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Template Name *
                </label>
                <input
                  required
                  minLength={3}
                  type="text"
                  value={templateName}
                  onChange={(e) => setTemplateName(e.target.value)}
                  placeholder="Enter report template name"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Description
                </label>
                <input
                  type="text"
                  value={templateDescription}
                  onChange={(e) => setTemplateDescription(e.target.value)}
                  placeholder="Optional operational summary"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsSaveModalOpen(false)}
                  className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingTemplate}
                  className="px-5 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md disabled:opacity-50"
                >
                  {savingTemplate ? 'Saving...' : 'Save Template'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}