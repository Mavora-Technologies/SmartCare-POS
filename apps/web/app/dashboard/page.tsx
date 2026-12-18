'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  RefreshCw,
  TrendingUp,
  Receipt,
  Pill,
  Package,
  ChevronDown,
  ShieldCheck,
  Users,
  Calendar,
  Activity,
  FileText,
  ArrowRight,
  Plus,
  ClipboardList,
  Truck,
  Search,
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';

interface TransactionRow {
  transactionId: number | string;
  receiptNumber?: string;
  customerName?: string;
  amount: number;
  channel: string;
  createdAt?: string;
}

interface AuditRow {
  event: string;
  user: string;
  timestamp: string;
}

interface DashboardData {
  totalSales: number;
  previousTotalSales?: number | null;
  transactionCount: number;
  previousTransactionCount?: number | null;
  vatAmount: number;
  averageTransaction: number;
  totalStockItems: number;
  previousStockItems?: number | null;
  stockValuation: number;
  lowStockItems: number;
  expiringBatches: number;
  expiredBatches: number;
  enrolledPatients: number;
  previousEnrolledPatients?: number | null;
  totalPrescriptions: number;
  activePrescriptions: number;
  inProgressPrescriptions: number;
  completedPrescriptions: number;
  activeTills: number;
  previousActiveTills?: number | null;
  openDrawerAmount: number;
  pendingClaims: number;
  trendData: { label: string; sales: number; transactions: number }[];
  channelData: { channel: string; amount: number }[];
  topSelling: { name: string; sold: number; rev: number }[];
  recentTransactions: TransactionRow[];
  auditTrail: AuditRow[];
  availableBranches: string[];
}

const INITIAL_DATA: DashboardData = {
  totalSales: 0,
  previousTotalSales: null,
  transactionCount: 0,
  previousTransactionCount: null,
  vatAmount: 0,
  averageTransaction: 0,
  totalStockItems: 0,
  previousStockItems: null,
  stockValuation: 0,
  lowStockItems: 0,
  expiringBatches: 0,
  expiredBatches: 0,
  enrolledPatients: 0,
  previousEnrolledPatients: null,
  totalPrescriptions: 0,
  activePrescriptions: 0,
  inProgressPrescriptions: 0,
  completedPrescriptions: 0,
  activeTills: 0,
  previousActiveTills: null,
  openDrawerAmount: 0,
  pendingClaims: 0,
  trendData: [],
  channelData: [],
  topSelling: [],
  recentTransactions: [],
  auditTrail: [],
  availableBranches: ['All Branch Locations'],
};

const RANGE_TO_LABEL: Record<string, string> = {
  '1D': 'Today',
  '1D_PREV': 'Yesterday',
  '7D': 'Past 7 Days',
  '30D': 'Past 30 Days',
  CUSTOM: 'Custom Range',
};

const LABEL_TO_RANGE: Record<string, string> = {
  Today: '1D',
  Yesterday: '1D_PREV',
  'Past 7 Days': '7D',
  'Past 30 Days': '30D',
  'Custom Range': 'CUSTOM',
};

function formatDelta(current: number, previous?: number | null): { text: string; positive: boolean } | null {
  if (typeof previous !== 'number' || !Number.isFinite(previous) || previous === 0) return null;
  const pct = ((current - previous) / Math.abs(previous)) * 100;
  const sign = pct >= 0 ? '↑' : '↓';
  return { text: `${sign} ${Math.abs(pct).toFixed(1)}%`, positive: pct >= 0 };
}

export default function DashboardPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialRangeCode = (searchParams?.get('range') || '1D').toUpperCase();
  const initialBranch = searchParams?.get('branch') || 'All Branch Locations';
  const initialChannel = searchParams?.get('channel') || 'All Service Channels';
  const initialStart = searchParams?.get('startDate') || '';
  const initialEnd = searchParams?.get('endDate') || '';

  const [data, setData] = useState<DashboardData>(INITIAL_DATA);
  const [loading, setLoading] = useState(true);
  const [tenantName, setTenantName] = useState('SmartCare Pharmacy');
  const [userName, setUserName] = useState('Clinician');
  const [searchTerm, setSearchTerm] = useState('');

  const [selectedBranch, setSelectedBranch] = useState(initialBranch);
  const [selectedChannel, setSelectedChannel] = useState(initialChannel);
  const [selectedTime, setSelectedTime] = useState(RANGE_TO_LABEL[initialRangeCode] || 'Today');
  const [startDate, setStartDate] = useState(initialStart);
  const [endDate, setEndDate] = useState(initialEnd);
  const [showCustomPicker, setShowCustomPicker] = useState(initialRangeCode === 'CUSTOM');

  const [branchOpen, setBranchOpen] = useState(false);
  const [channelOpen, setChannelOpen] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);

  const branchRef = useRef<HTMLDivElement>(null);
  const channelRef = useRef<HTMLDivElement>(null);
  const timeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const r = (searchParams?.get('range') || '1D').toUpperCase();
    const b = searchParams?.get('branch') || 'All Branch Locations';
    const c = searchParams?.get('channel') || 'All Service Channels';
    const sd = searchParams?.get('startDate') || '';
    const ed = searchParams?.get('endDate') || '';

    setSelectedTime(RANGE_TO_LABEL[r] || 'Today');
    setSelectedBranch(b);
    setSelectedChannel(c);
    setStartDate(sd);
    setEndDate(ed);
    setShowCustomPicker(r === 'CUSTOM');
  }, [searchParams]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const rawUser = localStorage.getItem('smartcare_user');
    if (!rawUser) return;
    try {
      const parsed = JSON.parse(rawUser);
      setTenantName(parsed.pharmacyName || parsed.tenantName || 'SmartCare Pharmacy');
      if (parsed.name) setUserName(parsed.name);
    } catch {}
  }, []);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (branchRef.current && !branchRef.current.contains(e.target as Node)) setBranchOpen(false);
      if (channelRef.current && !channelRef.current.contains(e.target as Node)) setChannelOpen(false);
      if (timeRef.current && !timeRef.current.contains(e.target as Node)) setTimeOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const syncUrlFilters = useCallback(
    (next: { rangeCode: string; branch: string; channel: string; start?: string; end?: string }) => {
      const params = new URLSearchParams();
      params.set('range', next.rangeCode);
      if (next.branch !== 'All Branch Locations') params.set('branch', next.branch);
      if (next.channel !== 'All Service Channels') params.set('channel', next.channel);
      if (next.rangeCode === 'CUSTOM' && next.start && next.end) {
        params.set('startDate', next.start);
        params.set('endDate', next.end);
      }
      router.replace(`/dashboard?${params.toString()}`, { scroll: false });
    },
    [router]
  );

  const fetchDashboard = useCallback(async () => {
    try {
      setLoading(true);
      const rangeCode = LABEL_TO_RANGE[selectedTime] || '1D';
      const params = new URLSearchParams({
        range: rangeCode,
        branch: selectedBranch,
        channel: selectedChannel,
      });
      if (rangeCode === 'CUSTOM' && startDate && endDate) {
        params.set('startDate', startDate);
        params.set('endDate', endDate);
      }

      const [res, branchesRes] = await Promise.all([
        apiClient(`/api/dashboard/kpis?${params.toString()}`).catch(() => null),
        apiClient('/api/branches').catch(() => null),
      ]);

      let mergedBranches = Array.isArray(res?.availableBranches)
        ? res.availableBranches
        : ['All Branch Locations'];

      if (mergedBranches.length <= 1 && Array.isArray(branchesRes)) {
        const names = branchesRes
          .map((b: any) => b.branchName || b.branch_name || b.name)
          .filter(Boolean);
        if (names.length > 0) {
          mergedBranches = ['All Branch Locations', ...Array.from(new Set<string>(names))];
        }
      }

      if (res?.success !== false && res) {
        setData({
          ...INITIAL_DATA,
          ...res,
          availableBranches: mergedBranches,
          trendData: Array.isArray(res.trendData) ? res.trendData : [],
          channelData: Array.isArray(res.channelData) ? res.channelData : [],
          topSelling: Array.isArray(res.topSelling) ? res.topSelling : [],
          recentTransactions: Array.isArray(res.recentTransactions) ? res.recentTransactions : [],
          auditTrail: Array.isArray(res.auditTrail) ? res.auditTrail : [],
        });
      }
    } catch (err) {
      console.error('Dashboard sync error:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedTime, selectedBranch, selectedChannel, startDate, endDate]);

  useEffect(() => {
    const rangeCode = LABEL_TO_RANGE[selectedTime] || '1D';
    if (rangeCode !== 'CUSTOM' || (startDate && endDate)) {
      fetchDashboard();
    }
  }, [selectedTime, selectedBranch, selectedChannel, startDate, endDate, fetchDashboard]);

  // SVG Trend Line
  const svgW = 900;
  const svgH = 260;
  const pad = { top: 20, right: 20, bottom: 36, left: 64 };
  const plotW = svgW - pad.left - pad.right;
  const plotH = svgH - pad.top - pad.bottom;
  const maxSales = data.trendData.length ? Math.max(...data.trendData.map((d) => Number(d.sales || 0)), 10) : 0;

  const trendPoints = data.trendData.map((pt, i) => ({
    x: pad.left + (data.trendData.length > 1 ? (i / (data.trendData.length - 1)) * plotW : plotW / 2),
    y: pad.top + plotH - (Number(pt.sales || 0) / (maxSales || 1)) * plotH,
    label: pt.label,
    sales: Number(pt.sales || 0),
  }));

  const linePath = trendPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    trendPoints.length > 0
      ? `${linePath} L ${trendPoints[trendPoints.length - 1].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} L ${trendPoints[0].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`
      : '';

  // Donut Distribution
  const channelSum = data.channelData.reduce((acc, c) => acc + Number(c.amount || 0), 0);
  const palette = ['#0ea5e9', '#10b981', '#6366f1', '#f59e0b'];
  const circumference = 2 * Math.PI * 38;
  let offset = 0;
  const donutSlices =
    channelSum > 0
      ? data.channelData.map((c, idx) => {
          const pct = Number(c.amount || 0) / channelSum;
          const dash = `${pct * circumference} ${circumference}`;
          const dashOffset = -offset;
          offset += pct * circumference;
          return { ...c, pct, dash, dashOffset, color: palette[idx % palette.length] };
        })
      : [];

  const filteredTransactions = data.recentTransactions.filter((t) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (
      String(t.receiptNumber || t.transactionId).toLowerCase().includes(q) ||
      String(t.customerName || '').toLowerCase().includes(q) ||
      String(t.channel || '').toLowerCase().includes(q)
    );
  });

  const kpiCards = [
    {
      label: 'Enrolled Patients',
      value: data.enrolledPatients.toLocaleString(),
      sub: `${data.pendingClaims} pending claims`,
      delta: formatDelta(data.enrolledPatients, data.previousEnrolledPatients),
      icon: Users,
      iconBg: 'from-blue-500 to-blue-600 shadow-blue-500/25',
      cardBg: 'from-blue-50/70 via-white to-white border-sky-100',
      sparkStroke: '#2563eb',
      sparkFill: 'rgba(37, 99, 235, 0.14)',
    },
    {
      label: 'Orders / Rx Today',
      value: data.transactionCount.toLocaleString(),
      sub: `${data.activePrescriptions} pending Rx`,
      delta: formatDelta(data.transactionCount, data.previousTransactionCount),
      icon: Pill,
      iconBg: 'from-cyan-500 to-teal-600 shadow-teal-500/25',
      cardBg: 'from-cyan-50/70 via-white to-white border-cyan-100',
      sparkStroke: '#0d9488',
      sparkFill: 'rgba(13, 148, 136, 0.14)',
    },
    {
      label: 'Active Tills',
      value: data.activeTills.toLocaleString(),
      sub: `KES ${data.openDrawerAmount.toLocaleString()} open`,
      delta: formatDelta(data.activeTills, data.previousActiveTills),
      icon: Activity,
      iconBg: 'from-violet-500 to-purple-600 shadow-purple-500/25',
      cardBg: 'from-violet-50/70 via-white to-white border-violet-100',
      sparkStroke: '#7c3aed',
      sparkFill: 'rgba(124, 58, 237, 0.14)',
    },
    {
      label: 'Stock Items',
      value: data.totalStockItems.toLocaleString(),
      sub: `${data.lowStockItems} low alerts`,
      delta: formatDelta(data.totalStockItems, data.previousStockItems),
      icon: Package,
      iconBg: 'from-emerald-500 to-green-600 shadow-emerald-500/25',
      cardBg: 'from-emerald-50/70 via-white to-white border-emerald-100',
      sparkStroke: '#059669',
      sparkFill: 'rgba(5, 150, 105, 0.14)',
    },
    {
      label: 'Gross Revenue',
      value: `KES ${data.totalSales.toLocaleString()}`,
      sub: `VAT: KES ${data.vatAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      delta: formatDelta(data.totalSales, data.previousTotalSales),
      icon: TrendingUp,
      iconBg: 'from-amber-500 to-orange-500 shadow-orange-500/25',
      cardBg: 'from-amber-50/75 via-white to-white border-amber-100',
      sparkStroke: '#ea580c',
      sparkFill: 'rgba(234, 88, 12, 0.14)',
    },
  ];

  // Derived subtle sparkline curve from real trendData when available (purely visual wash)
  const sparkValues =
    data.trendData.length >= 2
      ? data.trendData.slice(-6).map((d) => Number(d.sales || 0))
      : null;

  return (
    <div className="min-h-screen bg-[#eef3f8] p-4 sm:p-6 text-slate-800 space-y-5">
      {/* Top Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1">
          <div className="relative w-full max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter receipts, patients, or channels..."
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-sky-200"
            />
          </div>
          <span className="hidden md:inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 bg-slate-100 px-3 py-1.5 rounded-xl">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> {tenantName}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Branch */}
          <div className="relative" ref={branchRef}>
            <button
              type="button"
              onClick={() => setBranchOpen((o) => !o)}
              className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold flex items-center gap-2 hover:bg-slate-50"
            >
              <span className="max-w-[160px] truncate">{selectedBranch}</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>
            {branchOpen && (
              <div className="absolute right-0 mt-1.5 w-56 bg-white border border-slate-200 rounded-xl shadow-lg z-40 py-1">
                {data.availableBranches.map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => {
                      setSelectedBranch(b);
                      setBranchOpen(false);
                      syncUrlFilters({
                        rangeCode: LABEL_TO_RANGE[selectedTime] || '1D',
                        branch: b,
                        channel: selectedChannel,
                        start: startDate,
                        end: endDate,
                      });
                    }}
                    className={`w-full text-left px-3 py-2 text-xs ${
                      selectedBranch === b ? 'bg-sky-600 text-white font-semibold' : 'hover:bg-slate-50'
                    }`}
                  >
                    {b}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Channel */}
          <div className="relative" ref={channelRef}>
            <button
              type="button"
              onClick={() => setChannelOpen((o) => !o)}
              className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold flex items-center gap-2 hover:bg-slate-50"
            >
              <span className="max-w-[160px] truncate">{selectedChannel}</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>
            {channelOpen && (
              <div className="absolute right-0 mt-1.5 w-56 bg-white border border-slate-200 rounded-xl shadow-lg z-40 py-1">
                {['All Service Channels', 'Over The Counter (OTC)', 'Delivery'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setSelectedChannel(c);
                      setChannelOpen(false);
                      syncUrlFilters({
                        rangeCode: LABEL_TO_RANGE[selectedTime] || '1D',
                        branch: selectedBranch,
                        channel: c,
                        start: startDate,
                        end: endDate,
                      });
                    }}
                    className={`w-full text-left px-3 py-2 text-xs ${
                      selectedChannel === c ? 'bg-sky-600 text-white font-semibold' : 'hover:bg-slate-50'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Range */}
          <div className="relative" ref={timeRef}>
            <button
              type="button"
              onClick={() => setTimeOpen((o) => !o)}
              className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold flex items-center gap-2 hover:bg-slate-50"
            >
              <span>{selectedTime}</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>
            {timeOpen && (
              <div className="absolute right-0 mt-1.5 w-44 bg-white border border-slate-200 rounded-xl shadow-lg z-40 py-1">
                {Object.keys(LABEL_TO_RANGE).map((label) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => {
                      const code = LABEL_TO_RANGE[label];
                      setSelectedTime(label);
                      setShowCustomPicker(code === 'CUSTOM');
                      setTimeOpen(false);
                      if (code !== 'CUSTOM') {
                        syncUrlFilters({
                          rangeCode: code,
                          branch: selectedBranch,
                          channel: selectedChannel,
                        });
                      }
                    }}
                    className={`w-full text-left px-3 py-2 text-xs ${
                      selectedTime === label ? 'bg-sky-600 text-white font-semibold' : 'hover:bg-slate-50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={fetchDashboard}
            className="p-2 bg-white border border-slate-200 rounded-xl hover:bg-slate-50"
            aria-label="Refresh telemetry"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <Link
            href="/dashboard/pos"
            className="px-3.5 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Receipt className="w-3.5 h-3.5" /> Launch POS
          </Link>
        </div>
      </div>

      {/* Custom Date Range Bar */}
      {showCustomPicker && (
        <div className="bg-white rounded-2xl border border-sky-200 p-4 flex flex-wrap items-center gap-3">
          <span className="text-xs font-bold text-slate-700 inline-flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-sky-600" /> Custom Range:
          </span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-3 py-1.5 border border-slate-200 rounded-lg text-xs"
          />
          <button
            type="button"
            onClick={() => {
              if (startDate && endDate) {
                syncUrlFilters({
                  rangeCode: 'CUSTOM',
                  branch: selectedBranch,
                  channel: selectedChannel,
                  start: startDate,
                  end: endDate,
                });
                fetchDashboard();
              }
            }}
            className="px-3.5 py-1.5 bg-sky-600 text-white rounded-lg text-xs font-bold"
          >
            Apply
          </button>
        </div>
      )}

      {/* Hero Welcome Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-[#0f4c81] via-[#1565a8] to-[#0ea5a4] text-white p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] uppercase tracking-widest text-sky-100 font-bold mb-1">
            Live Tenant Telemetry • {selectedBranch}
          </p>
          <h1 className="text-2xl font-black tracking-tight">Welcome back, {userName}</h1>
          <p className="text-xs sm:text-sm text-sky-100 mt-1">
            Real-time dispensing, stock valuation (KES {data.stockValuation.toLocaleString()}), and KRA VAT totals for {tenantName}.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/dashboard/inventory"
            className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold backdrop-blur-sm"
          >
            Inventory &amp; GRNs
          </Link>
          <Link
            href="/dashboard/sales"
            className="px-4 py-2.5 rounded-xl bg-white text-[#0f4c81] text-xs font-extrabold"
          >
            Sales Ledger
          </Link>
        </div>
      </div>

      {/* 5-Card KPI Strip (Matched to 2nd Screenshot Anatomy) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          const sparkMax = sparkValues ? Math.max(...sparkValues, 1) : 1;
          const sparkLine = sparkValues
            ? sparkValues
                .map((v, i) => {
                  const x = (i / (sparkValues.length - 1)) * 120;
                  const y = 34 - (v / sparkMax) * 24;
                  return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
                })
                .join(' ')
            : '';

          return (
            <div
              key={card.label}
              className={`relative overflow-hidden rounded-2xl border bg-gradient-to-br ${card.cardBg} p-4 shadow-[0_6px_18px_rgba(15,23,42,0.06)] flex items-center gap-3.5`}
            >
              <div
                className={`w-12 h-12 rounded-xl bg-gradient-to-br ${card.iconBg} text-white flex items-center justify-center shrink-0 shadow-md`}
              >
                <Icon className="w-5 h-5" />
              </div>

              <div className="min-w-0 flex-1 relative z-10">
                <p className="text-[11px] font-bold uppercase tracking-wide text-slate-600 truncate">
                  {card.label}
                </p>
                <p className="text-lg sm:text-xl font-black text-[#0f172a] leading-tight mt-0.5 truncate">
                  {loading ? '...' : card.value}
                </p>
                <div className="flex items-center gap-2 mt-1 text-[11px]">
                  {card.delta ? (
                    <span
                      className={`font-bold ${
                        card.delta.positive ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {card.delta.text}
                    </span>
                  ) : null}
                  <span className="text-slate-500 truncate">{card.sub}</span>
                </div>
              </div>

              {sparkLine && (
                <svg
                  viewBox="0 0 120 38"
                  className="w-28 h-9 absolute right-1 bottom-0 pointer-events-none opacity-80"
                  aria-hidden="true"
                >
                  <path
                    d={`${sparkLine} L 120 38 L 0 38 Z`}
                    fill={card.sparkFill}
                  />
                  <path
                    d={sparkLine}
                    fill="none"
                    stroke={card.sparkStroke}
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              )}
            </div>
          );
        })}
      </div>

      {/* Middle Row: Trend + Donut + Top Dispensed */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-6 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">Revenue &amp; Dispensing Trend</h2>
              <p className="text-xs text-slate-500">Filtered by {selectedTime}</p>
            </div>
            <Link href="/dashboard/sales" className="text-xs font-bold text-sky-600 inline-flex items-center gap-1">
              View All <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {trendPoints.length === 0 || data.totalSales === 0 ? (
            <div className="h-60 rounded-xl border border-dashed border-slate-200 bg-slate-50 flex items-center justify-center text-xs text-slate-400">
              No sales activity recorded for this period.
            </div>
          ) : (
            <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-60 overflow-visible">
              <defs>
                <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0284c7" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#0284c7" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d={areaPath} fill="url(#trendFill)" />
              <path d={linePath} fill="none" stroke="#0284c7" strokeWidth="3.5" strokeLinecap="round" />
              {trendPoints.map((p, idx) => (
                <g key={idx}>
                  <circle cx={p.x} cy={p.y} r="4.5" fill="#fff" stroke="#0284c7" strokeWidth="3" />
                  <text x={p.x} y={svgH - 8} textAnchor="middle" fontSize="11" fill="#64748b">
                    {p.label}
                  </text>
                </g>
              ))}
            </svg>
          )}
        </div>

        <div className="xl:col-span-3 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">Channel Distribution</h2>
            <p className="text-xs text-slate-500">OTC vs Delivery</p>
          </div>
          {donutSlices.length === 0 ? (
            <div className="h-52 rounded-xl border border-dashed border-slate-200 bg-slate-50 flex items-center justify-center text-xs text-slate-400 mt-4">
              No channel data
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <div className="relative w-36 h-36 mx-auto">
                <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                  <circle cx="50" cy="50" r="38" fill="none" stroke="#e2e8f0" strokeWidth="12" />
                  {donutSlices.map((s, i) => (
                    <circle
                      key={i}
                      cx="50"
                      cy="50"
                      r="38"
                      fill="none"
                      stroke={s.color}
                      strokeWidth="12"
                      strokeDasharray={s.dash}
                      strokeDashoffset={s.dashOffset}
                    />
                  ))}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-[10px] font-bold text-slate-400 uppercase">Total</span>
                  <span className="text-xs font-black text-slate-900">
                    KES {data.totalSales.toLocaleString()}
                  </span>
                </div>
              </div>
              <div className="space-y-1.5">
                {donutSlices.map((s, i) => (
                  <div key={i} className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-2 text-slate-700 font-semibold truncate">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                      {s.channel}
                    </span>
                    <span className="font-bold text-slate-900">{Math.round(s.pct * 100)}%</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="xl:col-span-3 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">Top Medicines</h2>
              <p className="text-xs text-slate-500">By revenue</p>
            </div>
            <Link href="/dashboard/medicines" className="text-xs font-bold text-sky-600">
              View All
            </Link>
          </div>
          {data.topSelling.length === 0 ? (
            <div className="h-52 rounded-xl border border-dashed border-slate-200 bg-slate-50 flex items-center justify-center text-xs text-slate-400">
              No sales recorded
            </div>
          ) : (
            <div className="space-y-3">
              {data.topSelling.map((m, i) => (
                <div key={i} className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100 last:border-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-slate-900 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                      {i + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">{m.name}</p>
                      <p className="text-[11px] text-slate-500">{m.sold} units</p>
                    </div>
                  </div>
                  <span className="text-xs font-extrabold text-slate-900 shrink-0">
                    KES {Number(m.rev).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Queue Summary + Recent Activity + Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-extrabold text-slate-900">Dispensing Queue</h2>
            <Link href="/dashboard/pos" className="text-xs font-bold text-sky-600">
              Open Queue
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
            <div className="p-3 rounded-xl bg-sky-50 border border-sky-100">
              <p className="text-lg font-black text-sky-700">{data.activePrescriptions}</p>
              <p className="text-[11px] font-semibold text-slate-600">Pending</p>
            </div>
            <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-100">
              <p className="text-lg font-black text-indigo-700">{data.inProgressPrescriptions}</p>
              <p className="text-[11px] font-semibold text-slate-600">In Review</p>
            </div>
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-100">
              <p className="text-lg font-black text-amber-700">{data.expiringBatches}</p>
              <p className="text-[11px] font-semibold text-slate-600">Expiring</p>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-100">
              <p className="text-lg font-black text-emerald-700">{data.completedPrescriptions}</p>
              <p className="text-[11px] font-semibold text-slate-600">Completed</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-extrabold text-slate-900 inline-flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-sky-600" /> Recent Activity
            </h2>
            <Link href="/dashboard/sales" className="text-xs font-bold text-sky-600">
              Ledger
            </Link>
          </div>
          {filteredTransactions.length === 0 && data.auditTrail.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No recent activity for this filter.</p>
          ) : (
            <div className="space-y-2.5">
              {filteredTransactions.slice(0, 3).map((tx) => (
                <div key={tx.transactionId} className="flex items-center justify-between text-xs border-b border-slate-100 pb-2">
                  <div>
                    <p className="font-bold text-slate-800">{tx.receiptNumber || `TRX-${tx.transactionId}`}</p>
                    <p className="text-[11px] text-slate-500">{tx.customerName || 'Walk-in Patient'}</p>
                  </div>
                  <span className="font-mono font-bold text-slate-900">
                    KES {Number(tx.amount || 0).toLocaleString()}
                  </span>
                </div>
              ))}
              {data.auditTrail.slice(0, 2).map((a, idx) => (
                <div key={`audit-${idx}`} className="flex items-center justify-between text-xs text-slate-600">
                  <span className="truncate">{a.event} • {a.user}</span>
                  <span className="font-mono text-[11px] text-slate-400 shrink-0">{a.timestamp}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <h2 className="text-sm font-extrabold text-slate-900 mb-4">Quick Actions</h2>
          <div className="grid grid-cols-2 gap-2.5">
            <Link
              href="/dashboard/pos"
              className="p-3 rounded-xl border border-slate-200 hover:border-sky-400 hover:bg-sky-50/40 flex items-center gap-2 text-xs font-bold text-slate-800"
            >
              <Plus className="w-4 h-4 text-sky-600" /> New POS Sale
            </Link>
            <Link
              href="/dashboard/patients"
              className="p-3 rounded-xl border border-slate-200 hover:border-sky-400 hover:bg-sky-50/40 flex items-center gap-2 text-xs font-bold text-slate-800"
            >
              <ClipboardList className="w-4 h-4 text-emerald-600" /> Patient Records
            </Link>
            <Link
              href="/dashboard/inventory"
              className="p-3 rounded-xl border border-slate-200 hover:border-sky-400 hover:bg-sky-50/40 flex items-center gap-2 text-xs font-bold text-slate-800"
            >
              <Truck className="w-4 h-4 text-indigo-600" /> Post GRN / Stock
            </Link>
            <Link
              href="/dashboard/sales"
              className="p-3 rounded-xl border border-slate-200 hover:border-sky-400 hover:bg-sky-50/40 flex items-center gap-2 text-xs font-bold text-slate-800"
            >
              <FileText className="w-4 h-4 text-amber-600" /> eTIMS Invoices
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
