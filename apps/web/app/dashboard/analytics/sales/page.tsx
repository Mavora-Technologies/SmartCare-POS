'use client';

import { useState, useEffect, useCallback, JSX } from 'react';
import { apiClient } from '@/lib/apiClient';
import {
  TrendingUp,
  Download,
  RefreshCw,
  DollarSign,
  Percent,
  Receipt,
  BarChart2,
  Pill,
  Store,
  Layers,
  AlertCircle,
} from 'lucide-react';

interface BranchOption {
  id: number;
  name: string;
}

interface SalesKpis {
  grossSales: number;
  netSalesExclTax: number;
  totalTax: number;
  totalDiscount: number;
  voidedCount: number;
  refundsCount: number;
  refundsTotal: number;
  salesCount: number;
  avgBasketValue: number;
  totalUnitsDispensed: number;
  distinctMedicinesSold: number;
}

interface TimelineBucket {
  period: string;
  orderVolume: number;
  netSales: number;
  statutoryTax: number;
  grossCollections: number;
}

interface BranchSalesRow {
  branchId: number | null;
  branchName: string;
  salesCount: number;
  totalRevenue: number;
}

interface PaymentMethodRow {
  method: string;
  transactionCount: number;
  totalAmount: number;
  percentage: number;
}

interface CategorySalesRow {
  categoryName: string;
  unitsSold: number;
  totalRevenue: number;
}

interface TopMedicineRow {
  medicineId: number;
  itemName: string;
  sku: string | null;
  strength: string | null;
  dosageForm: string | null;
  unitsSold: number;
  grossRevenue: number;
}

type PresetRange = 'TODAY' | 'YESTERDAY' | 'THIS_WEEK' | 'THIS_MONTH' | 'CUSTOM';

const DONUT_COLORS = ['#0554F4', '#EF4444', '#F59E0B', '#10B981', '#8B5CF6', '#176E84'];
const CATEGORY_BAR_COLORS = ['#EA580C', '#F59E0B', '#EAB308', '#10B981', '#14B8A6', '#0554F4', '#6366F1', '#176E84'];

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
  if (preset === 'YESTERDAY') {
    const yest = new Date(now);
    yest.setDate(now.getDate() - 1);
    const d = formatLocalDate(yest);
    return { start: d, end: d };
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

function buildSmoothAreaPaths(
  points: { x: number; y: number }[],
  baselineY: number
): { linePath: string; areaPath: string } {
  if (points.length === 0) return { linePath: '', areaPath: '' };
  if (points.length === 1) {
    const p = points[0];
    return {
      linePath: `M ${p.x} ${p.y}`,
      areaPath: `M ${p.x} ${baselineY} L ${p.x} ${p.y} L ${p.x} ${baselineY} Z`,
    };
  }

  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i === 0 ? i : i - 1];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2 < points.length ? i + 2 : i + 1];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = Math.min(baselineY, p1.y + (p2.y - p0.y) / 6);
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = Math.min(baselineY, p2.y - (p3.y - p1.y) / 6);

    d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }

  const first = points[0];
  const last = points[points.length - 1];
  const areaPath = `${d} L ${last.x.toFixed(2)} ${baselineY} L ${first.x.toFixed(2)} ${baselineY} Z`;
  return { linePath: d, areaPath };
}

export default function PharmacySalesAnalyticsPage(): JSX.Element {
  const initialBounds = getPresetBounds('THIS_MONTH');

  const [activePreset, setActivePreset] = useState<PresetRange>('THIS_MONTH');
  const [startDate, setStartDate] = useState(initialBounds.start);
  const [endDate, setEndDate] = useState(initialBounds.end);
  const [branchId, setBranchId] = useState('ALL');
  const [granularity, setGranularity] = useState<'DAILY' | 'HOURLY'>('DAILY');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [kpis, setKpis] = useState<SalesKpis>({
    grossSales: 0,
    netSalesExclTax: 0,
    totalTax: 0,
    totalDiscount: 0,
    voidedCount: 0,
    refundsCount: 0,
    refundsTotal: 0,
    salesCount: 0,
    avgBasketValue: 0,
    totalUnitsDispensed: 0,
    distinctMedicinesSold: 0,
  });
  const [timeline, setTimeline] = useState<TimelineBucket[]>([]);
  const [topBranches, setTopBranches] = useState<BranchSalesRow[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodRow[]>([]);
  const [categoryBreakdown, setCategoryBreakdown] = useState<CategorySalesRow[]>([]);
  const [topMedicines, setTopMedicines] = useState<TopMedicineRow[]>([]);

  const [hoveredTrendIdx, setHoveredTrendIdx] = useState<number | null>(null);
  const [hoveredBarIdx, setHoveredBarIdx] = useState<number | null>(null);

  const fetchSalesAnalytics = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({
        startDate,
        endDate,
        branchId,
      });
      const data = await apiClient(`/api/reports/analytics/sales?${params.toString()}`);
      if (data) {
        if (data.range?.granularity) setGranularity(data.range.granularity);
        setBranches(Array.isArray(data.branches) ? data.branches : []);
        if (data.kpis) setKpis(data.kpis);
        setTimeline(Array.isArray(data.timeline) ? data.timeline : []);
        setTopBranches(Array.isArray(data.topBranches) ? data.topBranches : []);
        setPaymentMethods(Array.isArray(data.paymentMethods) ? data.paymentMethods : []);
        setCategoryBreakdown(Array.isArray(data.categoryBreakdown) ? data.categoryBreakdown : []);
        setTopMedicines(Array.isArray(data.topMedicines) ? data.topMedicines : []);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load pharmacy sales analytics.');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, branchId]);

  useEffect(() => {
    fetchSalesAnalytics();
  }, [fetchSalesAnalytics]);

  const applyPreset = (preset: Exclude<PresetRange, 'CUSTOM'>) => {
    const bounds = getPresetBounds(preset);
    setActivePreset(preset);
    setStartDate(bounds.start);
    setEndDate(bounds.end);
  };

  const triggerCsvDownload = async (
    filename: string,
    auditReportName: string,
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

    // Bidirectional audit sync into Enterprise Reports Execution Ledger
    try {
      await apiClient('/api/reports/analytics/sales/export-audit', {
        method: 'POST',
        body: JSON.stringify({
          reportName: auditReportName,
          rowCount: rows.length,
          startDate,
          endDate,
          branchId: branchId === 'ALL' ? null : Number(branchId),
        }),
      });
    } catch {
      // Non-blocking audit sync
    }
  };

  const handleExportTimelineCsv = () => {
    triggerCsvDownload(
      `SmartCare_Sales_Overview_${startDate}_to_${endDate}.csv`,
      'Pharmacy Sales Overview (Periodic Timeline)',
      ['Time Period', 'Sales Volume', 'Net Sales (Excl. Tax)', 'Statutory Tax (KES)', 'Total Gross Collections (KES)'],
      timeline.map((t) => [
        t.period,
        t.orderVolume,
        t.netSales.toFixed(2),
        t.statutoryTax.toFixed(2),
        t.grossCollections.toFixed(2),
      ])
    );
  };

  const handleExportPaymentMethodsCsv = () => {
    triggerCsvDownload(
      `SmartCare_Sales_By_Payment_Method_${startDate}_to_${endDate}.csv`,
      'Sales by Payment Method',
      ['Payment Method', 'Transactions', 'Total Collected (KES)', 'Share (%)'],
      paymentMethods.map((p) => [p.method, p.transactionCount, p.totalAmount.toFixed(2), `${p.percentage}%`])
    );
  };

  const handleExportTopMedicinesCsv = () => {
    triggerCsvDownload(
      `SmartCare_Top_Medicine_Velocity_${startDate}_to_${endDate}.csv`,
      'Top Medicine Sales Velocity',
      ['Medicine Name', 'SKU', 'Strength', 'Dosage Form', 'Units Sold', 'Gross Revenue (KES)'],
      topMedicines.map((m) => [
        m.itemName,
        m.sku || '',
        m.strength || '',
        m.dosageForm || '',
        m.unitsSold,
        m.grossRevenue.toFixed(2),
      ])
    );
  };

  const formatKES = (val: number, decimals = 2) =>
    `KES ${Number(val || 0).toLocaleString('en-KE', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })}`;

  // Compute SVG Trend Line Geometry
  const chartWidth = 640;
  const chartHeight = 220;
  const padX = 24;
  const padTop = 20;
  const padBottom = 18;
  const baselineY = chartHeight - padBottom;
  const maxGross = Math.max(...timeline.map((t) => t.grossCollections), 1);
  const maxVolume = Math.max(...timeline.map((t) => t.orderVolume), 1);

  const trendPoints = timeline.map((bucket, idx) => {
    const x =
      timeline.length === 1
        ? chartWidth / 2
        : padX + (idx / (timeline.length - 1)) * (chartWidth - padX * 2);
    const ratio = bucket.grossCollections / maxGross;
    const y = baselineY - ratio * (baselineY - padTop);
    return { x, y, bucket };
  });

  const { linePath, areaPath } = buildSmoothAreaPaths(trendPoints, baselineY);

  // Compute Donut Chart Geometry
  const totalPaymentCollected = paymentMethods.reduce((sum, p) => sum + p.totalAmount, 0);
  const donutRadius = 60;
  const donutCircumference = 2 * Math.PI * donutRadius;
  let runningOffset = 0;

  const maxBranchRev = Math.max(...topBranches.map((b) => b.totalRevenue), 1);
  const maxCategoryRev = Math.max(...categoryBreakdown.map((c) => c.totalRevenue), 1);

  const middleDateLabel =
    timeline.length >= 3 ? timeline[Math.floor(timeline.length / 2)].period : '';

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <p className="text-[11px] font-bold text-gray-400 tracking-wide mb-1">
            Enterprise Control <span className="mx-1">&rsaquo;</span> Reporting Hub{' '}
            <span className="mx-1">&rsaquo;</span>{' '}
            <span className="text-[#041F56]">Sales Overview</span>
          </p>
          <div className="flex items-center gap-2.5">
            <TrendingUp className="w-6 h-6 text-[#0554F4] shrink-0" />
            <h1 className="text-2xl sm:text-3xl font-black text-[#041F56] tracking-tight">
              Pharmacy Sales Overview
            </h1>
          </div>
          <p className="text-[#176E84] text-xs sm:text-sm mt-1">
            Real-time dispensary sales analytics, revenue trends, dispensing velocity, and multi-branch rankings.
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full lg:w-auto">
          <button
            type="button"
            disabled={timeline.length === 0 || loading}
            onClick={handleExportTimelineCsv}
            className="flex-1 lg:flex-none px-4 py-2.5 bg-white hover:bg-gray-50 text-[#041F56] border border-gray-200 rounded-xl text-xs font-bold shadow-sm transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-[#0554F4]" /> Export CSV
          </button>

          <button
            type="button"
            onClick={fetchSalesAnalytics}
            title="Refresh sales analytics"
            className="p-2.5 bg-white hover:bg-gray-50 text-gray-600 border border-gray-200 rounded-xl transition-all"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Filter Bar: Presets + Date Range + Branch Scope */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 flex flex-col xl:flex-row justify-between items-stretch xl:items-center gap-4 w-full">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: 'TODAY', label: 'TODAY' },
              { key: 'YESTERDAY', label: 'YESTERDAY' },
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

      {/* Error Notice */}
      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs font-bold text-rose-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 5 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 w-full">
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              SALES AMOUNT
            </span>
            <h2 className="text-xl font-black text-[#041F56] tracking-tight font-mono mt-1.5 truncate">
              {formatKES(kpis.grossSales, 0)}
            </h2>
            <p className="text-[11px] font-bold text-emerald-600 mt-1 font-mono">
              Net: {formatKES(kpis.netSalesExclTax, 0)}
            </p>
          </div>
          <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-2xl shrink-0">
            <DollarSign className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              DISCOUNT
            </span>
            <h2 className="text-xl font-black text-amber-600 tracking-tight font-mono mt-1.5 truncate">
              {formatKES(kpis.totalDiscount, 0)}
            </h2>
            <p className="text-[11px] font-bold text-rose-500 mt-1">
              {kpis.voidedCount} Voided &bull; {kpis.refundsCount} Refunds
            </p>
          </div>
          <div className="p-2.5 bg-amber-50 text-amber-600 rounded-2xl shrink-0">
            <Percent className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              NO OF SALES
            </span>
            <h2 className="text-xl font-black text-[#041F56] tracking-tight font-mono mt-1.5">
              {kpis.salesCount.toLocaleString()}
            </h2>
            <p className="text-[11px] font-bold text-[#0554F4] mt-1">
              {kpis.salesCount.toLocaleString()} Fulfilled
            </p>
          </div>
          <div className="p-2.5 bg-blue-50 text-[#0554F4] rounded-2xl shrink-0">
            <Receipt className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              AVG BASKET VALUE
            </span>
            <h2 className="text-xl font-black text-indigo-700 tracking-tight font-mono mt-1.5 truncate">
              {formatKES(kpis.avgBasketValue, 2)}
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">Ticket Velocity</p>
          </div>
          <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-2xl shrink-0">
            <BarChart2 className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              MEDICINES DISPENSED
            </span>
            <h2 className="text-xl font-black text-purple-700 tracking-tight font-mono mt-1.5">
              {kpis.totalUnitsDispensed.toLocaleString()} Units
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">
              {kpis.distinctMedicinesSold} Distinct SKUs Sold
            </p>
          </div>
          <div className="p-2.5 bg-purple-50 text-purple-600 rounded-2xl shrink-0">
            <Pill className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* 2 Visual Trend Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 w-full">
        {/* Chart 1: Sales Revenue Trend */}
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col justify-between space-y-4">
          <div className="flex justify-between items-start gap-3">
            <div>
              <h2 className="text-sm font-black text-[#041F56]">
                {granularity === 'HOURLY' ? 'Intraday Sales Trend' : 'Periodic Sales Trend'}
              </h2>
              <p className="text-[11px] text-gray-400 mt-0.5">
                Continuous gross revenue flow across selected timeframe
              </p>
            </div>
            {hoveredTrendIdx !== null && timeline[hoveredTrendIdx] && (
              <div className="px-3 py-1 bg-[#F5F8FE] border border-blue-100 rounded-xl text-[11px] font-mono font-bold text-[#0554F4] whitespace-nowrap">
                {timeline[hoveredTrendIdx].period}:{' '}
                {formatKES(timeline[hoveredTrendIdx].grossCollections)}
              </div>
            )}
          </div>

          {loading ? (
            <div className="h-56 flex items-center justify-center text-xs text-gray-400 animate-pulse">
              Computing revenue trend curve...
            </div>
          ) : timeline.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-gray-400">
              No sales revenue recorded in this timeframe.
            </div>
          ) : (
            <div className="space-y-2">
              <svg
                viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                className="w-full h-56 overflow-visible"
                preserveAspectRatio="none"
              >
                <defs>
                  <linearGradient id="smartcareSalesAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0554F4" stopOpacity="0.24" />
                    <stop offset="100%" stopColor="#0554F4" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {/* Subtle Horizontal Guide Lines */}
                {[0.25, 0.5, 0.75, 1].map((step) => {
                  const yPos = baselineY - step * (baselineY - padTop);
                  return (
                    <line
                      key={step}
                      x1={padX}
                      y1={yPos}
                      x2={chartWidth - padX}
                      y2={yPos}
                      stroke="#f1f5f9"
                      strokeWidth="1"
                    />
                  );
                })}

                <path d={areaPath} fill="url(#smartcareSalesAreaGrad)" />
                <path
                  d={linePath}
                  fill="none"
                  stroke="#0554F4"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {trendPoints.map((pt, idx) => (
                  <g
                    key={pt.bucket.period}
                    onMouseEnter={() => setHoveredTrendIdx(idx)}
                    onMouseLeave={() => setHoveredTrendIdx(null)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={hoveredTrendIdx === idx ? 6 : 4}
                      fill="#FFFFFF"
                      stroke="#0554F4"
                      strokeWidth="2.5"
                    />
                    <circle cx={pt.x} cy={pt.y} r="14" fill="transparent" />
                  </g>
                ))}
              </svg>

              <div className="flex justify-between text-[10px] font-mono text-gray-400 px-1">
                <span>{timeline[0]?.period}</span>
                {middleDateLabel && <span>{middleDateLabel}</span>}
                <span>{timeline[timeline.length - 1]?.period}</span>
              </div>
            </div>
          )}
        </div>

        {/* Chart 2: No of Sales by Period */}
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col justify-between space-y-4">
          <div className="flex justify-between items-start gap-3">
            <div>
              <h2 className="text-sm font-black text-[#041F56]">No of Sales by Period</h2>
              <p className="text-[11px] text-gray-400 mt-0.5">
                Total pharmacy checkout transaction density per bucket
              </p>
            </div>
            {hoveredBarIdx !== null && timeline[hoveredBarIdx] && (
              <div className="px-3 py-1 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] font-mono font-bold text-emerald-700 whitespace-nowrap">
                {timeline[hoveredBarIdx].period}: {timeline[hoveredBarIdx].orderVolume} sales
              </div>
            )}
          </div>

          {loading ? (
            <div className="h-56 flex items-center justify-center text-xs text-gray-400 animate-pulse">
              Computing transaction volume density...
            </div>
          ) : timeline.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-gray-400">
              No sales volume recorded in this timeframe.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="h-52 flex items-end justify-around gap-2 sm:gap-3 pt-4 px-2 border-b border-gray-100">
                {timeline.map((bucket, idx) => {
                  const pct = Math.max(6, Math.round((bucket.orderVolume / maxVolume) * 100));
                  return (
                    <div
                      key={bucket.period}
                      onMouseEnter={() => setHoveredBarIdx(idx)}
                      onMouseLeave={() => setHoveredBarIdx(null)}
                      className="flex-1 max-w-[44px] h-full flex items-end justify-center cursor-pointer group"
                    >
                      <div
                        style={{ height: `${pct}%` }}
                        className={`w-full rounded-t-lg transition-all ${
                          hoveredBarIdx === idx
                            ? 'bg-[#0554F4]'
                            : 'bg-[#149c7e] group-hover:bg-[#0f8067]'
                        }`}
                      />
                    </div>
                  );
                })}
              </div>

              <div className="flex justify-between text-[10px] font-mono text-gray-400 px-1">
                <span>Volume Max: {maxVolume}</span>
                <span>Checkout Volume Density</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3 Breakdown Cards Row: Top Branches | Payment Method Donut | Medicine Categories */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 w-full">
        {/* Card 1: Top Branches by Sales */}
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col space-y-5">
          <div className="flex justify-between items-start">
            <div>
              <h2 className="text-sm font-black text-[#041F56]">Top Branches by Sales</h2>
              <p className="text-[11px] text-gray-400 mt-0.5">Branch revenue distribution</p>
            </div>
            <Store className="w-4 h-4 text-[#0554F4] shrink-0" />
          </div>

          {topBranches.length === 0 ? (
            <div className="py-12 text-center text-xs text-gray-400">
              No branch sales recorded in this period.
            </div>
          ) : (
            <div className="space-y-4">
              {topBranches.map((br, idx) => {
                const widthPct = Math.max(4, Math.round((br.totalRevenue / maxBranchRev) * 100));
                return (
                  <div key={`${br.branchId ?? 'unassigned'}-${idx}`} className="space-y-1.5">
                    <div className="flex justify-between items-center gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 h-5 rounded-full bg-blue-50 text-[#0554F4] font-mono font-black text-[10px] flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <span className="font-bold text-[#041F56] truncate">{br.branchName}</span>
                      </div>
                      <span className="font-mono font-black text-[#0554F4] whitespace-nowrap">
                        {formatKES(br.totalRevenue, 0)}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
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

        {/* Card 2: Sales by Payment Method (SVG Donut) */}
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col justify-between space-y-5">
          <div className="flex justify-between items-start">
            <div>
              <h2 className="text-sm font-black text-[#041F56]">Sales by Payment Method</h2>
              <p className="text-[11px] text-gray-400 mt-0.5">Tender mix breakdown</p>
            </div>
            <button
              type="button"
              disabled={paymentMethods.length === 0}
              onClick={handleExportPaymentMethodsCsv}
              className="text-xs font-bold text-[#0554F4] hover:underline disabled:opacity-40"
            >
              Export
            </button>
          </div>

          {paymentMethods.length === 0 ? (
            <div className="py-12 text-center text-xs text-gray-400">
              No settled tender payments recorded in this period.
            </div>
          ) : (
            <div className="flex flex-col items-center space-y-5">
              <div className="relative w-44 h-44 flex items-center justify-center">
                <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90">
                  <circle
                    cx="80"
                    cy="80"
                    r={donutRadius}
                    fill="none"
                    stroke="#f1f5f9"
                    strokeWidth="20"
                  />
                  {paymentMethods.map((pm, idx) => {
                    const fraction =
                      totalPaymentCollected > 0 ? pm.totalAmount / totalPaymentCollected : 0;
                    const strokeLength = fraction * donutCircumference;
                    const dashArray = `${strokeLength} ${donutCircumference - strokeLength}`;
                    const dashOffset = -runningOffset;
                    runningOffset += strokeLength;

                    return (
                      <circle
                        key={pm.method}
                        cx="80"
                        cy="80"
                        r={donutRadius}
                        fill="none"
                        stroke={DONUT_COLORS[idx % DONUT_COLORS.length]}
                        strokeWidth="20"
                        strokeDasharray={dashArray}
                        strokeDashoffset={dashOffset}
                      />
                    );
                  })}
                </svg>

                <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-3">
                  <span className="text-[9px] font-black uppercase tracking-wider text-gray-400">
                    TOTAL
                  </span>
                  <span className="text-xs font-mono font-black text-[#041F56] mt-0.5">
                    {formatKES(totalPaymentCollected, 0)}
                  </span>
                </div>
              </div>

              <div className="w-full grid grid-cols-2 gap-x-4 gap-y-2 text-[11px]">
                {paymentMethods.map((pm, idx) => (
                  <div key={pm.method} className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        style={{ backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length] }}
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                      />
                      <span className="font-bold text-gray-700 truncate uppercase">
                        {pm.method}
                      </span>
                    </div>
                    <span className="font-mono font-black text-[#041F56] shrink-0">
                      {Math.round(pm.percentage)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Card 3: Sales by Medicine Category */}
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col space-y-5">
          <div className="flex justify-between items-start">
            <div>
              <h2 className="text-sm font-black text-[#041F56]">Sales by Medicine Category</h2>
              <p className="text-[11px] text-gray-400 mt-0.5">
                Revenue split across pharmaceutical classifications
              </p>
            </div>
            <Layers className="w-4 h-4 text-[#0554F4] shrink-0" />
          </div>

          {categoryBreakdown.length === 0 ? (
            <div className="py-12 text-center text-xs text-gray-400">
              No categorized medicine sales recorded in this period.
            </div>
          ) : (
            <div className="space-y-4">
              {categoryBreakdown.map((cat, idx) => {
                const widthPct = Math.max(4, Math.round((cat.totalRevenue / maxCategoryRev) * 100));
                const barColor = CATEGORY_BAR_COLORS[idx % CATEGORY_BAR_COLORS.length];
                return (
                  <div key={cat.categoryName} className="space-y-1.5">
                    <div className="flex justify-between items-center gap-2 text-xs">
                      <span className="font-bold text-[#041F56] truncate">{cat.categoryName}</span>
                      <span className="font-mono font-black text-[#041F56] whitespace-nowrap">
                        {formatKES(cat.totalRevenue, 0)}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${widthPct}%`, backgroundColor: barColor }}
                        className="h-full rounded-full transition-all"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Top Medicine Sales Velocity Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="px-6 py-5 border-b border-gray-100 flex justify-between items-center gap-3">
          <div>
            <h2 className="text-sm font-black text-[#041F56]">Top Medicine Sales Velocity</h2>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Best-selling pharmaceuticals by gross revenue and physical units dispensed
            </p>
          </div>
          <button
            type="button"
            disabled={topMedicines.length === 0}
            onClick={handleExportTopMedicinesCsv}
            className="text-xs font-bold text-[#0554F4] hover:underline whitespace-nowrap disabled:opacity-40"
          >
            Export Items
          </button>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[720px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/70">
              <tr>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider">
                  MEDICINE / PRODUCT NAME
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider">
                  SKU / SPECIFICATION
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  UNITS SOLD
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  GROSS REVENUE (KES)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs font-medium">
              {loading ? (
                <tr>
                  <td colSpan={4} className="px-6 py-12 text-center text-gray-400 animate-pulse">
                    Computing medicine dispensing velocity...
                  </td>
                </tr>
              ) : topMedicines.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-12 text-center text-gray-400">
                    No dispensed medicine items recorded in this date range.
                  </td>
                </tr>
              ) : (
                topMedicines.map((item) => (
                  <tr key={item.medicineId} className="hover:bg-gray-50/60 transition-colors">
                    <td className="px-6 py-3.5 font-bold text-[#041F56]">{item.itemName}</td>
                    <td className="px-6 py-3.5 font-mono text-[11px] text-gray-500">
                      {[item.sku, item.strength, item.dosageForm].filter(Boolean).join(' • ') || '—'}
                    </td>
                    <td className="px-6 py-3.5 text-right font-mono font-bold text-gray-800 whitespace-nowrap">
                      {item.unitsSold.toLocaleString()}
                    </td>
                    <td className="px-6 py-3.5 text-right font-mono font-black text-[#0554F4] whitespace-nowrap">
                      {item.grossRevenue.toLocaleString('en-KE', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Periodic Revenue Timeline Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="px-6 py-5 border-b border-gray-100">
          <h2 className="text-xs font-black text-[#041F56] uppercase tracking-wider">
            PERIODIC REVENUE TIMELINE
          </h2>
          <p className="text-[11px] text-gray-400 mt-0.5">
            Detailed financial performance ledger over the selected period
          </p>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[820px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/70">
              <tr>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  TIME PERIOD
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  SALES VOLUME
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  NET SALES (EXCL. TAX)
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  STATUTORY TAX
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  TOTAL GROSS COLLECTIONS
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs font-medium">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-gray-400 animate-pulse">
                    Loading periodic revenue ledger...
                  </td>
                </tr>
              ) : timeline.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-12 text-center text-gray-400">
                    No periodic revenue rows recorded for {startDate} to {endDate}.
                  </td>
                </tr>
              ) : (
                timeline.map((row) => (
                  <tr key={row.period} className="hover:bg-gray-50/60 transition-colors">
                    <td className="px-6 py-4 font-mono font-bold text-[#041F56] whitespace-nowrap">
                      {row.period}
                    </td>
                    <td className="px-6 py-4 font-mono text-gray-600 whitespace-nowrap">
                      {row.orderVolume} {row.orderVolume === 1 ? 'sale' : 'sales'}
                    </td>
                    <td className="px-6 py-4 font-mono text-gray-800 whitespace-nowrap">
                      {formatKES(row.netSales)}
                    </td>
                    <td className="px-6 py-4 font-mono font-bold text-purple-700 whitespace-nowrap">
                      {formatKES(row.statutoryTax)}
                    </td>
                    <td className="px-6 py-4 text-right font-mono font-black text-[#0554F4] whitespace-nowrap">
                      {formatKES(row.grossCollections)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}