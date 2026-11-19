'use client';

import { useState, useEffect, useCallback, JSX } from 'react';
import { apiClient } from '@/lib/apiClient';
import {
  Package,
  Download,
  RefreshCw,
  Sparkles,
  Star,
  Award,
  HelpCircle,
  AlertTriangle,
  Search,
  ArrowUpDown,
  AlertCircle,
  CheckCircle2,
  Pencil,
  X,
} from 'lucide-react';

interface BranchOption {
  id: number;
  name: string;
}

interface MarginKpis {
  totalRevenue: number;
  skusSold: number;
  totalUnitsSold: number;
  portfolioCogs: number;
  costedSkusCount: number;
  missingCostSkusCount: number;
  grossProfit: number | null;
  cogsRatioPct: number | null;
  grossMarginPct: number | null;
  topPerformerName: string | null;
  topPerformerUnits: number;
}

interface MatrixCounts {
  STAR: number;
  PLOWHORSE: number;
  PUZZLE: number;
  DOG: number;
  COST_MISSING: number;
}

interface CategoryContribution {
  categoryName: string;
  unitsSold: number;
  revenue: number;
  cogsCost: number;
  grossProfit: number | null;
  marginPct: number | null;
  hasCostData: boolean;
}

interface MarginItemRow {
  medicineId: number;
  itemName: string;
  sku: string | null;
  strength: string | null;
  dosageForm: string | null;
  categoryName: string;
  dispensingClass: string;
  unitsSold: number;
  avgPrice: number;
  unitCost: number;
  revenue: number;
  cogsCost: number;
  hasCostData: boolean;
  grossProfit: number | null;
  cogsRatioPct: number | null;
  grossMarginPct: number | null;
  portfolioRole: 'STAR' | 'PLOWHORSE' | 'PUZZLE' | 'DOG' | 'COST_MISSING';
}

type PresetRange = 'TODAY' | 'THIS_WEEK' | 'THIS_MONTH' | 'CUSTOM';
type RoleFilter = 'ALL' | 'STAR' | 'PLOWHORSE' | 'PUZZLE' | 'DOG' | 'COST_MISSING';
type SortKey = 'REVENUE' | 'UNITS' | 'GROSS_MARGIN' | 'MARGIN_PCT';

function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getPresetBounds(preset: Exclude<PresetRange, 'CUSTOM'>) {
  const now = new Date();
  if (preset === 'TODAY') {
    const today = formatLocalDate(now);
    return { start: today, end: today };
  }
  if (preset === 'THIS_WEEK') {
    const weekStart = new Date(now);
    const day = now.getDay();
    const diffToMonday = day === 0 ? 6 : day - 1;
    weekStart.setDate(now.getDate() - diffToMonday);
    return { start: formatLocalDate(weekStart), end: formatLocalDate(now) };
  }
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  return { start: formatLocalDate(monthStart), end: formatLocalDate(now) };
}

export default function MedicineMarginsAnalyticsPage(): JSX.Element {
  const initialBounds = getPresetBounds('THIS_MONTH');

  const [activePreset, setActivePreset] = useState<PresetRange>('THIS_MONTH');
  const [startDate, setStartDate] = useState(initialBounds.start);
  const [endDate, setEndDate] = useState(initialBounds.end);
  const [branchId, setBranchId] = useState('ALL');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [kpis, setKpis] = useState<MarginKpis>({
    totalRevenue: 0,
    skusSold: 0,
    totalUnitsSold: 0,
    portfolioCogs: 0,
    costedSkusCount: 0,
    missingCostSkusCount: 0,
    grossProfit: null,
    cogsRatioPct: null,
    grossMarginPct: null,
    topPerformerName: null,
    topPerformerUnits: 0,
  });
  const [matrix, setMatrix] = useState<MatrixCounts>({
    STAR: 0,
    PLOWHORSE: 0,
    PUZZLE: 0,
    DOG: 0,
    COST_MISSING: 0,
  });
  const [categories, setCategories] = useState<CategoryContribution[]>([]);
  const [items, setItems] = useState<MarginItemRow[]>([]);

  // Filter, Sort & Search State
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('REVENUE');
  const [searchTerm, setSearchTerm] = useState('');

  // Bidirectional Unit Cost Update Modal State
  const [editingCostItem, setEditingCostItem] = useState<MarginItemRow | null>(null);
  const [unitCostInput, setUnitCostInput] = useState('');
  const [savingCost, setSavingCost] = useState(false);

  const fetchMargins = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({
        startDate,
        endDate,
        branchId,
      });
      const data = await apiClient(`/api/reports/analytics/margins?${params.toString()}`);
      if (data) {
        setBranches(Array.isArray(data.branches) ? data.branches : []);
        if (data.kpis) setKpis(data.kpis);
        if (data.matrix) setMatrix(data.matrix);
        setCategories(Array.isArray(data.categories) ? data.categories : []);
        setItems(Array.isArray(data.items) ? data.items : []);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load medicine profitability and margin analytics.');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, branchId]);

  useEffect(() => {
    fetchMargins();
  }, [fetchMargins]);

  const applyPreset = (preset: Exclude<PresetRange, 'CUSTOM'>) => {
    const bounds = getPresetBounds(preset);
    setActivePreset(preset);
    setStartDate(bounds.start);
    setEndDate(bounds.end);
  };

  const toggleRoleFilter = (role: Exclude<RoleFilter, 'ALL'>) => {
    setRoleFilter((prev) => (prev === role ? 'ALL' : role));
  };

  const openEditCostModal = (item: MarginItemRow) => {
    setEditingCostItem(item);
    setUnitCostInput(item.unitCost > 0 ? String(item.unitCost) : '');
  };

  const handleSaveUnitCost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCostItem) return;
    const numericCost = Number(unitCostInput);
    if (isNaN(numericCost) || numericCost <= 0) {
      alert('Enter a valid positive purchase cost per unit.');
      return;
    }

    try {
      setSavingCost(true);
      setFeedback(null);
      const res = await apiClient('/api/reports/analytics/margins/unit-cost', {
        method: 'PATCH',
        body: JSON.stringify({
          medicineId: editingCostItem.medicineId,
          unitPurchaseCost: numericCost,
          branchId: branchId === 'ALL' ? null : Number(branchId),
        }),
      });
      setEditingCostItem(null);
      setUnitCostInput('');
      setFeedback({
        type: 'success',
        text: res?.message || `Updated purchase cost for ${editingCostItem.itemName}.`,
      });
      await fetchMargins();
    } catch (err: any) {
      alert(err.message || 'Failed to save purchase cost.');
    } finally {
      setSavingCost(false);
    }
  };

  const triggerCsvExport = async (
    filename: string,
    auditName: string,
    headers: string[],
    rows: (string | number)[][]
  ) => {
    if (rows.length === 0) return;

    const csv = [
      headers.map((h) => `"${String(h).replace(/"/g, '""')}"`).join(','),
      ...rows.map((r) =>
        r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')
      ),
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    // Bidirectional audit sync into Reports Execution Ledger
    try {
      await apiClient('/api/reports/analytics/margins/export-audit', {
        method: 'POST',
        body: JSON.stringify({
          reportName: auditName,
          rowCount: rows.length,
          startDate,
          endDate,
          branchId: branchId === 'ALL' ? null : Number(branchId),
        }),
      });
    } catch {
      // Non-blocking audit log
    }
  };

  const handleExportMatrixCsv = () => {
    triggerCsvExport(
      `SmartCare_Product_Margin_Matrix_${startDate}_to_${endDate}.csv`,
      'Medicine Performance & Profitability Matrix',
      [
        'Medicine Name',
        'SKU',
        'Category',
        'Dispensing Class',
        'Units Sold',
        'Avg Selling Price (KES)',
        'Revenue (KES)',
        'COGS Cost (KES)',
        'Gross Profit (KES)',
        'COGS Ratio %',
        'Gross Margin %',
        'Portfolio Role',
      ],
      visibleItems.map((i) => [
        i.itemName,
        i.sku || '',
        i.categoryName,
        i.dispensingClass,
        i.unitsSold,
        i.avgPrice.toFixed(2),
        i.revenue.toFixed(2),
        i.hasCostData ? i.cogsCost.toFixed(2) : 'MISSING',
        i.grossProfit !== null ? i.grossProfit.toFixed(2) : 'N/A',
        i.cogsRatioPct !== null ? `${i.cogsRatioPct}%` : 'N/A',
        i.grossMarginPct !== null ? `${i.grossMarginPct}%` : 'N/A',
        i.portfolioRole,
      ])
    );
  };

  const handleExportCategoriesCsv = () => {
    triggerCsvExport(
      `SmartCare_Category_Profit_Contribution_${startDate}_to_${endDate}.csv`,
      'Medicine Category Revenue & Profit Contribution',
      ['Category', 'Units Sold', 'Revenue (KES)', 'COGS Cost (KES)', 'Gross Profit (KES)', 'Gross Margin %'],
      categories.map((c) => [
        c.categoryName,
        c.unitsSold,
        c.revenue.toFixed(2),
        c.hasCostData ? c.cogsCost.toFixed(2) : 'MISSING',
        c.grossProfit !== null ? c.grossProfit.toFixed(2) : 'N/A',
        c.marginPct !== null ? `${c.marginPct}%` : 'N/A',
      ])
    );
  };

  // Apply role filter, search, and sort
  const visibleItems = items
    .filter((item) => {
      if (roleFilter !== 'ALL' && item.portfolioRole !== roleFilter) return false;
      const q = searchTerm.trim().toLowerCase();
      if (!q) return true;
      return (
        item.itemName.toLowerCase().includes(q) ||
        (item.sku || '').toLowerCase().includes(q) ||
        item.categoryName.toLowerCase().includes(q) ||
        item.dispensingClass.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      if (sortBy === 'UNITS') return b.unitsSold - a.unitsSold;
      if (sortBy === 'GROSS_MARGIN') {
        return (b.grossProfit ?? -Infinity) - (a.grossProfit ?? -Infinity);
      }
      if (sortBy === 'MARGIN_PCT') {
        return (b.grossMarginPct ?? -Infinity) - (a.grossMarginPct ?? -Infinity);
      }
      return b.revenue - a.revenue;
    });

  const maxCategoryRevenue = Math.max(...categories.map((c) => c.revenue), 1);

  const formatKES = (val: number, decimals = 2) =>
    `KES ${Number(val || 0).toLocaleString('en-KE', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })}`;

  const renderRoleBadge = (item: MarginItemRow) => {
    if (item.portfolioRole === 'STAR') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1 whitespace-nowrap">
          <Star className="w-3 h-3" /> Star
        </span>
      );
    }
    if (item.portfolioRole === 'PLOWHORSE') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-blue-50 text-[#0554F4] border border-blue-200 inline-flex items-center gap-1 whitespace-nowrap">
          <Award className="w-3 h-3" /> Plowhorse
        </span>
      );
    }
    if (item.portfolioRole === 'PUZZLE') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 inline-flex items-center gap-1 whitespace-nowrap">
          <HelpCircle className="w-3 h-3" /> Puzzle
        </span>
      );
    }
    if (item.portfolioRole === 'DOG') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 inline-flex items-center gap-1 whitespace-nowrap">
          <AlertTriangle className="w-3 h-3" /> Dog
        </span>
      );
    }
    return (
      <button
        type="button"
        onClick={() => openEditCostModal(item)}
        className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-gray-100 hover:bg-amber-50 text-gray-700 hover:text-amber-800 border border-gray-200 hover:border-amber-300 inline-flex items-center gap-1 whitespace-nowrap transition-all"
      >
        <Pencil className="w-2.5 h-2.5" /> Set Cost
      </button>
    );
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <p className="text-[11px] font-bold text-gray-400 tracking-wide mb-1">
            Enterprise Control <span className="mx-1">&rsaquo;</span> Reporting Hub{' '}
            <span className="mx-1">&rsaquo;</span>{' '}
            <span className="text-[#041F56]">Medicine Velocity &amp; Margin Engineering</span>
          </p>
          <div className="flex items-center gap-2.5">
            <Package className="w-6 h-6 text-[#0554F4] shrink-0" />
            <h1 className="text-2xl sm:text-3xl font-black text-[#041F56] tracking-tight">
              Medicine Performance &amp; Profitability Ledger
            </h1>
          </div>
          <p className="text-[#176E84] text-xs sm:text-sm mt-1">
            Audit pharmaceutical sales velocity, verified purchase-cost (COGS) margins, BCG portfolio classifications, and category profit contribution.
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full lg:w-auto">
          <button
            type="button"
            disabled={visibleItems.length === 0 || loading}
            onClick={handleExportMatrixCsv}
            className="flex-1 lg:flex-none px-4 py-2.5 bg-white hover:bg-gray-50 text-[#041F56] border border-gray-200 rounded-xl text-xs font-bold shadow-sm transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-[#0554F4]" /> Export Matrix (CSV)
          </button>

          <button
            type="button"
            onClick={fetchMargins}
            title="Refresh margin analytics"
            className="p-2.5 bg-white hover:bg-gray-50 text-gray-600 border border-gray-200 rounded-xl transition-all"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 flex flex-col xl:flex-row justify-between items-stretch xl:items-center gap-4 w-full">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: 'TODAY', label: 'TODAY' },
              { key: 'THIS_WEEK', label: 'THIS WEEK' },
              { key: 'THIS_MONTH', label: 'THIS MONTH' },
            ] as const
          ).map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => applyPreset(p.key)}
              className={`px-4 py-2 rounded-xl text-[11px] font-black tracking-wide transition-all whitespace-nowrap ${
                activePreset === p.key
                  ? 'bg-[#041F56] text-white shadow-sm'
                  : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
          <div className="flex items-center gap-2 bg-gray-50/80 border border-gray-200 rounded-xl px-3 py-1.5">
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setActivePreset('CUSTOM');
                setStartDate(e.target.value);
              }}
              className="bg-transparent text-xs font-mono font-bold text-[#041F56] outline-none"
            />
            <span className="text-gray-400 font-bold">-</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setActivePreset('CUSTOM');
                setEndDate(e.target.value);
              }}
              className="bg-transparent text-xs font-mono font-bold text-[#041F56] outline-none"
            />
          </div>

          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="px-4 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
          >
            <option value="ALL">All Branch Locations ({branches.length})</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Feedback / Error Notices */}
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

      {/* 6 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 w-full">
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
            TOTAL REVENUE
          </span>
          <h2 className="text-lg font-black text-[#041F56] tracking-tight font-mono mt-1.5 truncate">
            {formatKES(kpis.totalRevenue, 0)}
          </h2>
          <p className="text-[11px] font-bold text-gray-400 mt-1">{kpis.skusSold} SKUs Sold</p>
        </div>

        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
            TOTAL UNITS SOLD
          </span>
          <h2 className="text-lg font-black text-[#0554F4] tracking-tight font-mono mt-1.5">
            {kpis.totalUnitsSold.toLocaleString()}
          </h2>
          <p className="text-[11px] font-bold text-gray-400 mt-1">Units Dispensed</p>
        </div>

        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
            PORTFOLIO COST (COGS)
          </span>
          <h2 className="text-lg font-black text-amber-600 tracking-tight font-mono mt-1.5 truncate">
            {formatKES(kpis.portfolioCogs, 0)}
          </h2>
          <p className="text-[11px] font-bold text-gray-400 mt-1">
            {kpis.missingCostSkusCount > 0
              ? `${kpis.missingCostSkusCount} SKUs missing cost`
              : 'Verified Purchase Cost'}
          </p>
        </div>

        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
            GROSS PROFIT
          </span>
          <h2 className="text-lg font-black text-emerald-600 tracking-tight font-mono mt-1.5 truncate">
            {kpis.grossProfit !== null ? formatKES(kpis.grossProfit, 0) : '—'}
          </h2>
          <p className="text-[11px] font-bold text-emerald-600/80 mt-1">
            {kpis.costedSkusCount > 0 ? 'Net Contribution' : 'Record COGS to compute'}
          </p>
        </div>

        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
            GROSS MARGIN %
          </span>
          <h2 className="text-lg font-black text-purple-700 tracking-tight font-mono mt-1.5">
            {kpis.grossMarginPct !== null ? `${kpis.grossMarginPct}%` : '—'}
          </h2>
          <p className="text-[11px] font-bold text-gray-400 mt-1 font-mono">
            COGS Ratio: {kpis.cogsRatioPct !== null ? `${kpis.cogsRatioPct}%` : '—'}
          </p>
        </div>

        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
            TOP PERFORMER
          </span>
          <h2
            title={kpis.topPerformerName || ''}
            className="text-sm font-black text-[#041F56] tracking-tight mt-2 truncate"
          >
            {kpis.topPerformerName || '—'}
          </h2>
          <p className="text-[11px] font-bold text-emerald-600 mt-1">
            {kpis.topPerformerName ? `Highest Volume (${kpis.topPerformerUnits} units)` : 'No sales yet'}
          </p>
        </div>
      </div>

      {/* Middle Row: Portfolio Margin Matrix (BCG) + Category Revenue & Profit Contribution */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 w-full">
        {/* Left: Portfolio Margin Matrix (BCG) */}
        <div className="xl:col-span-5 bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col justify-between space-y-5">
          <div className="flex justify-between items-start">
            <div>
              <h2 className="text-sm font-black text-[#041F56]">Portfolio Margin Matrix (BCG)</h2>
              <p className="text-[11px] text-gray-400 mt-0.5">
                Classified by dispensing volume vs. verified unit profit margin
              </p>
            </div>
            <Sparkles className="w-4 h-4 text-[#0554F4] shrink-0" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => toggleRoleFilter('STAR')}
              className={`p-4 rounded-2xl border text-left transition-all ${
                roleFilter === 'STAR'
                  ? 'bg-emerald-50 border-emerald-400 ring-2 ring-emerald-200'
                  : 'bg-emerald-50/40 border-emerald-100 hover:border-emerald-300'
              }`}
            >
              <div className="flex justify-between items-center">
                <span className="text-xs font-black text-emerald-700 inline-flex items-center gap-1.5">
                  <Star className="w-3.5 h-3.5" /> Stars
                </span>
                <span className="font-mono font-black text-sm text-emerald-700">
                  {matrix.STAR}
                </span>
              </div>
              <p className="text-[10px] font-semibold text-emerald-700/80 mt-1">
                High Volume, High Margin
              </p>
            </button>

            <button
              type="button"
              onClick={() => toggleRoleFilter('PLOWHORSE')}
              className={`p-4 rounded-2xl border text-left transition-all ${
                roleFilter === 'PLOWHORSE'
                  ? 'bg-blue-50 border-[#0554F4] ring-2 ring-blue-200'
                  : 'bg-blue-50/40 border-blue-100 hover:border-blue-300'
              }`}
            >
              <div className="flex justify-between items-center">
                <span className="text-xs font-black text-[#0554F4] inline-flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5" /> Plowhorses
                </span>
                <span className="font-mono font-black text-sm text-[#0554F4]">
                  {matrix.PLOWHORSE}
                </span>
              </div>
              <p className="text-[10px] font-semibold text-[#0554F4]/80 mt-1">
                High Volume, Low Margin
              </p>
            </button>

            <button
              type="button"
              onClick={() => toggleRoleFilter('PUZZLE')}
              className={`p-4 rounded-2xl border text-left transition-all ${
                roleFilter === 'PUZZLE'
                  ? 'bg-amber-50 border-amber-400 ring-2 ring-amber-200'
                  : 'bg-amber-50/40 border-amber-100 hover:border-amber-300'
              }`}
            >
              <div className="flex justify-between items-center">
                <span className="text-xs font-black text-amber-800 inline-flex items-center gap-1.5">
                  <HelpCircle className="w-3.5 h-3.5" /> Puzzles
                </span>
                <span className="font-mono font-black text-sm text-amber-800">
                  {matrix.PUZZLE}
                </span>
              </div>
              <p className="text-[10px] font-semibold text-amber-800/80 mt-1">
                Low Volume, High Margin
              </p>
            </button>

            <button
              type="button"
              onClick={() => toggleRoleFilter('DOG')}
              className={`p-4 rounded-2xl border text-left transition-all ${
                roleFilter === 'DOG'
                  ? 'bg-rose-50 border-rose-400 ring-2 ring-rose-200'
                  : 'bg-rose-50/40 border-rose-100 hover:border-rose-300'
              }`}
            >
              <div className="flex justify-between items-center">
                <span className="text-xs font-black text-rose-700 inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" /> Dogs
                </span>
                <span className="font-mono font-black text-sm text-rose-700">{matrix.DOG}</span>
              </div>
              <p className="text-[10px] font-semibold text-rose-700/80 mt-1">
                Low Volume, Low Margin
              </p>
            </button>
          </div>

          <div className="flex flex-wrap justify-between items-center gap-2 pt-2 border-t border-gray-100 text-[11px]">
            <span className="text-gray-500">
              Filter Active:{' '}
              <strong className="font-mono text-[#041F56]">
                {roleFilter.replace('_', ' ')}
              </strong>
            </span>

            <div className="flex items-center gap-3">
              {matrix.COST_MISSING > 0 && (
                <button
                  type="button"
                  onClick={() => toggleRoleFilter('COST_MISSING')}
                  className="font-bold text-amber-700 hover:underline"
                >
                  {matrix.COST_MISSING} Missing Cost
                </button>
              )}
              {roleFilter !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => setRoleFilter('ALL')}
                  className="font-bold text-[#0554F4] hover:underline"
                >
                  Reset Filter
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right: Category Revenue & Profit Contribution */}
        <div className="xl:col-span-7 bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col space-y-5">
          <div className="flex justify-between items-start gap-3">
            <div>
              <h2 className="text-sm font-black text-[#041F56]">
                Category Revenue &amp; Profit Contribution
              </h2>
              <p className="text-[11px] text-gray-400 mt-0.5">
                Gross income and realized margin across therapeutic &amp; product categories
              </p>
            </div>
            <button
              type="button"
              disabled={categories.length === 0}
              onClick={handleExportCategoriesCsv}
              className="text-xs font-bold text-[#0554F4] hover:underline whitespace-nowrap disabled:opacity-40"
            >
              Export Categories
            </button>
          </div>

          {loading ? (
            <div className="py-12 text-center text-xs text-gray-400 animate-pulse">
              Calculating category profit contributions...
            </div>
          ) : categories.length === 0 ? (
            <div className="py-12 text-center text-xs text-gray-400">
              No category revenue recorded in this date range.
            </div>
          ) : (
            <div className="space-y-4">
              {categories.map((cat) => {
                const widthPct = Math.max(4, Math.round((cat.revenue / maxCategoryRevenue) * 100));
                return (
                  <div key={cat.categoryName} className="space-y-1.5">
                    <div className="flex flex-wrap justify-between items-center gap-2 text-xs">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-bold text-[#041F56] truncate">
                          {cat.categoryName}
                        </span>
                        <span className="text-[11px] text-gray-400 font-mono whitespace-nowrap">
                          ({cat.unitsSold.toLocaleString()} units)
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-black ${
                            cat.marginPct !== null
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-gray-100 text-gray-500'
                          }`}
                        >
                          {cat.marginPct !== null ? `${cat.marginPct}% margin` : 'Cost pending'}
                        </span>
                        <span className="font-mono font-black text-[#041F56] whitespace-nowrap">
                          {formatKES(cat.revenue, 0)}
                        </span>
                      </div>
                    </div>
                    <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${widthPct}%` }}
                        className="h-full bg-[#0554F4] rounded-full transition-all"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Product Performance Matrix Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-gray-100 flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-4">
          <h2 className="text-xs font-black text-[#041F56] uppercase tracking-wider">
            MEDICINE PERFORMANCE MATRIX ({visibleItems.length} SKUS)
          </h2>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative flex items-center">
              <ArrowUpDown className="w-3.5 h-3.5 text-gray-400 absolute left-3 pointer-events-none" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="w-full sm:w-auto pl-8 pr-4 py-2 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
              >
                <option value="REVENUE">Sort by Revenue</option>
                <option value="UNITS">Sort by Units Sold</option>
                <option value="GROSS_MARGIN">Sort by Gross Margin</option>
                <option value="MARGIN_PCT">Sort by Margin %</option>
              </select>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search SKU or medicine name..."
                className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-xs font-medium text-gray-900 bg-gray-50/50 outline-none focus:ring-2 focus:ring-[#0554F4]"
              />
            </div>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[1160px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/70">
              <tr>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  MEDICINE DETAILS
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  CATEGORY
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  CLASS
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  UNITS SOLD
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  AVG PRICE
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  REVENUE
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  COGS COST
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  GROSS PROFIT
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  MARGIN %
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  PORTFOLIO ROLE
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs font-medium">
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-6 py-16 text-center text-gray-400 animate-pulse">
                    Computing medicine COGS and profitability matrix...
                  </td>
                </tr>
              ) : visibleItems.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-6 py-16 text-center text-gray-400">
                    No sold medicines match the active date range and filter criteria.
                  </td>
                </tr>
              ) : (
                visibleItems.map((item) => (
                  <tr key={item.medicineId} className="hover:bg-gray-50/60 transition-colors">
                    <td className="px-6 py-4">
                      <p className="font-bold text-[#041F56]">{item.itemName}</p>
                      <p className="text-[10px] font-mono text-gray-400 mt-0.5">
                        SKU: {item.sku || 'N/A'}
                        {item.strength ? ` • ${item.strength}` : ''}
                      </p>
                    </td>

                    <td className="px-6 py-4 text-gray-700 font-semibold whitespace-nowrap">
                      {item.categoryName}
                    </td>

                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded bg-blue-50 text-[#0554F4] border border-blue-100 text-[10px] font-mono font-bold uppercase">
                        {item.dispensingClass}
                      </span>
                    </td>

                    <td className="px-6 py-4 text-right font-mono font-bold text-[#041F56] whitespace-nowrap">
                      {item.unitsSold.toLocaleString()}
                    </td>

                    <td className="px-6 py-4 text-right font-mono text-gray-600 whitespace-nowrap">
                      {item.avgPrice.toLocaleString('en-KE', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>

                    <td className="px-6 py-4 text-right font-mono font-black text-[#0554F4] whitespace-nowrap">
                      {formatKES(item.revenue)}
                    </td>

                    <td className="px-6 py-4 text-right font-mono whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditCostModal(item)}
                        title="Update verified unit purchase cost"
                        className="inline-flex items-center gap-1 font-bold text-amber-600 hover:text-amber-800 hover:underline"
                      >
                        <span>{item.hasCostData ? formatKES(item.cogsCost) : 'Not Set'}</span>
                        <Pencil className="w-3 h-3 opacity-60" />
                      </button>
                    </td>

                    <td
                      className={`px-6 py-4 text-right font-mono font-black whitespace-nowrap ${
                        item.grossProfit === null
                          ? 'text-gray-400'
                          : item.grossProfit >= 0
                            ? 'text-emerald-600'
                            : 'text-rose-600'
                      }`}
                    >
                      {item.grossProfit !== null ? formatKES(item.grossProfit) : '—'}
                    </td>

                    <td className="px-6 py-4 text-right font-mono font-bold text-gray-800 whitespace-nowrap">
                      {item.grossMarginPct !== null ? `${item.grossMarginPct}%` : '—'}
                    </td>

                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      {renderRoleBadge(item)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* BIDIRECTIONAL UNIT PURCHASE COST UPDATE MODAL */}
      {editingCostItem && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-black text-[#041F56]">Update Verified Unit Cost</h2>
                <p className="text-xs text-[#176E84] mt-0.5">
                  Syncs purchase cost to Medicine Pricing and recalculates live COGS &amp; BCG margins
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingCostItem(null)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveUnitCost} className="space-y-4">
              <div className="p-4 bg-[#F5F8FE] border border-blue-100 rounded-2xl space-y-1.5 text-xs">
                <p className="font-black text-[#041F56]">{editingCostItem.itemName}</p>
                <div className="flex justify-between text-gray-600">
                  <span>Avg Selling Price</span>
                  <span className="font-mono font-bold">
                    {formatKES(editingCostItem.avgPrice)}
                  </span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>Units Dispensed in Period</span>
                  <span className="font-mono font-bold">{editingCostItem.unitsSold}</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Verified Purchase Cost per Unit (KES) *
                </label>
                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={unitCostInput}
                  onChange={(e) => setUnitCostInput(e.target.value)}
                  placeholder="Enter unit wholesale purchase cost"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-mono font-bold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              {unitCostInput !== '' && Number(unitCostInput) > 0 && editingCostItem.avgPrice > 0 && (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex justify-between text-xs font-bold text-emerald-800">
                  <span>Projected Unit Gross Margin</span>
                  <span className="font-mono">
                    {(
                      ((editingCostItem.avgPrice - Number(unitCostInput)) /
                        editingCostItem.avgPrice) *
                      100
                    ).toFixed(1)}
                    %
                  </span>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setEditingCostItem(null)}
                  className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCost}
                  className="px-5 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md disabled:opacity-50"
                >
                  {savingCost ? 'Syncing...' : 'Save & Recalculate'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}