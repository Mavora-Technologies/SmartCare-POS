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
  Stethoscope,
  CreditCard,
  BarChart3,
  Clock,
  CheckCircle2,
  AlertCircle,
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
  return {
    text: `${pct >= 0 ? '↑' : '↓'} ${Math.abs(pct).toFixed(1)}%`,
    positive: pct >= 0,
  };
}

function formatRelativeTime(iso?: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMins = Math.max(1, Math.floor((Date.now() - date.getTime()) / 60000));
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHrs = Math.floor(diffMins / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  return `${Math.floor(diffHrs / 24)}d ago`;
}

export default function DashboardPage() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialRangeCode = (searchParams?.get('range') || '30D').toUpperCase();
  const initialBranch = searchParams?.get('branch') || 'All Branch Locations';
  const initialChannel = searchParams?.get('channel') || 'All Service Channels';
  const initialStart = searchParams?.get('startDate') || '';
  const initialEnd = searchParams?.get('endDate') || '';

  const [data, setData] = useState<DashboardData>(INITIAL_DATA);
  const [loading, setLoading] = useState(true);
  const [tenantName, setTenantName] = useState('SmartCare Pharmacy');
  const [userName, setUserName] = useState('Clinician');
  const [searchTerm, setSearchTerm] = useState('');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const [selectedBranch, setSelectedBranch] = useState(initialBranch);
  const [selectedChannel, setSelectedChannel] = useState(initialChannel);
  const [selectedTime, setSelectedTime] = useState(RANGE_TO_LABEL[initialRangeCode] || 'Past 30 Days');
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
    const r = (searchParams?.get('range') || '30D').toUpperCase();
    const b = searchParams?.get('branch') || 'All Branch Locations';
    const c = searchParams?.get('channel') || 'All Service Channels';
    const sd = searchParams?.get('startDate') || '';
    const ed = searchParams?.get('endDate') || '';

    setSelectedTime(RANGE_TO_LABEL[r] || 'Past 30 Days');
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
      const rangeCode = LABEL_TO_RANGE[selectedTime] || '30D';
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
    const rangeCode = LABEL_TO_RANGE[selectedTime] || '30D';
    if (rangeCode !== 'CUSTOM' || (startDate && endDate)) {
      fetchDashboard();
    }
  }, [selectedTime, selectedBranch, selectedChannel, startDate, endDate, fetchDashboard]);

  // Trend chart geometry
  const svgW = 920;
  const svgH = 260;
  const pad = { top: 24, right: 24, bottom: 38, left: 68 };
  const plotW = svgW - pad.left - pad.right;
  const plotH = svgH - pad.top - pad.bottom;
  const maxSales = data.trendData.length
    ? Math.max(...data.trendData.map((d) => Number(d.sales || 0)), 10)
    : 0;

  const trendPoints = data.trendData.map((pt, i) => ({
    x: pad.left + (data.trendData.length > 1 ? (i / (data.trendData.length - 1)) * plotW : plotW / 2),
    y: pad.top + plotH - (Number(pt.sales || 0) / (maxSales || 1)) * plotH,
    label: pt.label,
    sales: Number(pt.sales || 0),
    transactions: Number(pt.transactions || 0),
  }));

  const activePoint =
    hoveredIdx !== null && trendPoints[hoveredIdx]
      ? trendPoints[hoveredIdx]
      : trendPoints.length > 0
        ? trendPoints[Math.floor(trendPoints.length / 2)]
        : null;

  const linePath = trendPoints
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    trendPoints.length > 0
      ? `${linePath} L ${trendPoints[trendPoints.length - 1].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} L ${trendPoints[0].x.toFixed(1)} ${(pad.top + plotH).toFixed(1)} Z`
      : '';

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((pct) => ({
    y: pad.top + plotH - pct * plotH,
    val: maxSales * pct,
  }));

  // Donut Distribution
  const channelSum = data.channelData.reduce((acc, c) => acc + Number(c.amount || 0), 0);
  const palette = ['#0284c7', '#10b981', '#6366f1', '#f59e0b'];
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

  const sparkValues =
    data.trendData.length >= 2 ? data.trendData.slice(-6).map((d) => Number(d.sales || 0)) : null;

  const kpiCards = [
    {
      label: 'Enrolled Patients',
      value: data.enrolledPatients.toLocaleString(),
      sub: `${data.pendingClaims} pending claims`,
      delta: formatDelta(data.enrolledPatients, data.previousEnrolledPatients),
      icon: Users,
      iconBg: 'from-blue-500 to-blue-600 shadow-blue-500/25',
      cardBg: 'from-sky-50/90 via-white to-white border-sky-100',
      stroke: '#2563eb',
      fill: 'rgba(37,99,235,0.14)',
    },
    {
      label: 'Orders / Rx',
      value: data.transactionCount.toLocaleString(),
      sub: `${data.activePrescriptions} pending Rx`,
      delta: formatDelta(data.transactionCount, data.previousTransactionCount),
      icon: Pill,
      iconBg: 'from-cyan-500 to-teal-600 shadow-teal-500/25',
      cardBg: 'from-cyan-50/90 via-white to-white border-cyan-100',
      stroke: '#0d9488',
      fill: 'rgba(13,148,136,0.14)',
    },
    {
      label: 'Active Tills',
      value: data.activeTills.toLocaleString(),
      sub: `KES ${data.openDrawerAmount.toLocaleString()} open`,
      delta: formatDelta(data.activeTills, data.previousActiveTills),
      icon: Activity,
      iconBg: 'from-violet-500 to-purple-600 shadow-purple-500/25',
      cardBg: 'from-violet-50/90 via-white to-white border-violet-100',
      stroke: '#7c3aed',
      fill: 'rgba(124,58,237,0.14)',
    },
    {
      label: 'Stock Items',
      value: data.totalStockItems.toLocaleString(),
      sub: `${data.lowStockItems} low alerts`,
      delta: formatDelta(data.totalStockItems, data.previousStockItems),
      icon: Package,
      iconBg: 'from-emerald-500 to-green-600 shadow-emerald-500/25',
      cardBg: 'from-emerald-50/90 via-white to-white border-emerald-100',
      stroke: '#059669',
      fill: 'rgba(5,150,105,0.14)',
    },
    {
      label: 'Gross Revenue',
      value: `KES ${data.totalSales.toLocaleString()}`,
      sub: `VAT: KES ${data.vatAmount.toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`,
      delta: formatDelta(data.totalSales, data.previousTotalSales),
      icon: TrendingUp,
      iconBg: 'from-amber-500 to-orange-500 shadow-orange-500/25',
      cardBg: 'from-amber-50/90 via-white to-white border-amber-100',
      stroke: '#ea580c',
      fill: 'rgba(234,88,12,0.14)',
    },
  ];

  const quickActions = [
    { label: 'New POS Sale', href: '/dashboard/pos', icon: Plus, tint: 'bg-sky-50 text-sky-600 border-sky-100' },
    { label: 'Patient Records', href: '/dashboard/patients', icon: ClipboardList, tint: 'bg-emerald-50 text-emerald-600 border-emerald-100' },
    { label: 'Post GRN / Stock', href: '/dashboard/inventory', icon: Truck, tint: 'bg-indigo-50 text-indigo-600 border-indigo-100' },
    { label: 'Prescriptions', href: '/dashboard/prescriptions', icon: Stethoscope, tint: 'bg-cyan-50 text-cyan-700 border-cyan-100' },
    { label: 'eTIMS Invoices', href: '/dashboard/sales', icon: FileText, tint: 'bg-amber-50 text-amber-600 border-amber-100' },
    { label: 'Analytics', href: '/dashboard/analytics', icon: BarChart3, tint: 'bg-violet-50 text-violet-600 border-violet-100' },
  ];

  return (
    <div className="min-h-screen bg-[#e9f1f8] p-4 sm:p-6 text-slate-800 space-y-5">
      {/* Filter & Search Bar */}
      <div className="bg-white/95 backdrop-blur rounded-2xl border border-slate-200/80 shadow-sm px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-1">
          <div className="relative w-full max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search receipts, patients, or channels..."
              className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-sky-200"
            />
          </div>
          <span className="hidden md:inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 bg-sky-50 border border-sky-100 px-3 py-1.5 rounded-xl">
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
              <span className="max-w-[165px] truncate">{selectedBranch}</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>
            {branchOpen && (
              <div className="absolute right-0 mt-1.5 w-60 bg-white border border-slate-200 rounded-xl shadow-xl z-40 py-1">
                {data.availableBranches.map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => {
                      setSelectedBranch(b);
                      setBranchOpen(false);
                      syncUrlFilters({
                        rangeCode: LABEL_TO_RANGE[selectedTime] || '30D',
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
              <span className="max-w-[165px] truncate">{selectedChannel}</span>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            </button>
            {channelOpen && (
              <div className="absolute right-0 mt-1.5 w-60 bg-white border border-slate-200 rounded-xl shadow-xl z-40 py-1">
                {['All Service Channels', 'Over The Counter (OTC)', 'Delivery'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setSelectedChannel(c);
                      setChannelOpen(false);
                      syncUrlFilters({
                        rangeCode: LABEL_TO_RANGE[selectedTime] || '30D',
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
              <div className="absolute right-0 mt-1.5 w-44 bg-white border border-slate-200 rounded-xl shadow-xl z-40 py-1">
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
            className="px-3.5 py-2 bg-sky-600 hover:bg-sky-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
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
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0b4a7d] via-[#0e6ba8] to-[#00a896] text-white p-6 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="relative z-10 space-y-1">
          <div className="inline-flex items-center gap-2 text-[11px] uppercase tracking-widest text-sky-100 font-bold">
            <span className="w-2 h-2 rounded-full bg-emerald-300" />
            Live Tenant Telemetry • {selectedBranch}
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Welcome back, {userName}</h1>
          <p className="text-xs sm:text-sm text-sky-100/95">
            Consolidated operations for <span className="font-bold text-white">{tenantName}</span> • Stock Valuation:{' '}
            <span className="font-bold text-white">KES {data.stockValuation.toLocaleString()}</span> • Avg Ticket:{' '}
            <span className="font-bold text-white">KES {Math.round(data.averageTransaction).toLocaleString()}</span>
          </p>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            href="/dashboard/inventory"
            className="px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold backdrop-blur-sm border border-white/20"
          >
            Inventory &amp; GRNs
          </Link>
          <Link
            href="/dashboard/sales"
            className="px-4 py-2.5 rounded-xl bg-white text-[#0b4a7d] text-xs font-extrabold shadow-sm"
          >
            Sales Ledger
          </Link>
        </div>
      </div>

      {/* 5-Card KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          const sparkMax = sparkValues ? Math.max(...sparkValues, 1) : 1;
          const sparkLine = sparkValues
            ? sparkValues
                .map((v, i) => {
                  const x = (i / (sparkValues.length - 1)) * 124;
                  const y = 36 - (v / sparkMax) * 26;
                  return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
                })
                .join(' ')
            : '';

          return (
            <div
              key={card.label}
              className={`relative overflow-hidden rounded-2xl border bg-gradient-to-br ${card.cardBg} p-4 shadow-[0_8px_22px_rgba(15,23,42,0.06)] flex items-center gap-3.5`}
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
                <div className="flex items-center gap-1.5 mt-1 text-[11px]">
                  {card.delta && (
                    <span className={`font-bold ${card.delta.positive ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {card.delta.text}
                    </span>
                  )}
                  <span className="text-slate-500 truncate">{card.sub}</span>
                </div>
              </div>

              {sparkLine && (
                <svg
                  viewBox="0 0 124 40"
                  className="w-28 h-10 absolute right-0 bottom-0 pointer-events-none opacity-85"
                  aria-hidden="true"
                >
                  <path d={`${sparkLine} L 124 40 L 0 40 Z`} fill={card.fill} />
                  <path d={sparkLine} fill="none" stroke={card.stroke} strokeWidth="2.2" strokeLinecap="round" />
                </svg>
              )}
            </div>
          );
        })}
      </div>

      {/* Middle Row: Trend Area + Donut + Top Medicines */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-6 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">Revenue &amp; Dispensing Trend</h2>
              <p className="text-xs text-slate-500">
                {selectedTime} • {data.transactionCount} orders • VAT KES {data.vatAmount.toLocaleString()}
              </p>
            </div>
            <Link href="/dashboard/sales" className="text-xs font-bold text-sky-600 inline-flex items-center gap-1">
              View All <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {trendPoints.length === 0 || data.totalSales === 0 ? (
            <div className="h-64 rounded-xl border border-dashed border-slate-200 bg-slate-50 flex items-center justify-center text-xs text-slate-400">
              No sales activity recorded for this period.
            </div>
          ) : (
            <div className="relative flex-1 min-h-[250px]">
              {activePoint && (
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-sky-50 border border-sky-200 text-[11px] font-bold text-sky-800 mb-2">
                  <span>{activePoint.label}:</span>
                  <span className="font-black">KES {activePoint.sales.toLocaleString()}</span>
                  <span className="text-sky-600">({activePoint.transactions} tx)</span>
                </div>
              )}
              <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-60 overflow-visible">
                <defs>
                  <linearGradient id="trendAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0284c7" stopOpacity="0.26" />
                    <stop offset="100%" stopColor="#0284c7" stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                {yTicks.map((t, i) => (
                  <g key={i}>
                    <line
                      x1={pad.left}
                      y1={t.y}
                      x2={svgW - pad.right}
                      y2={t.y}
                      stroke="#e2e8f0"
                      strokeDasharray="4 4"
                    />
                    <text x={pad.left - 10} y={t.y + 4} textAnchor="end" fontSize="10" fill="#64748b">
                      {t.val >= 1000 ? `${(t.val / 1000).toFixed(1)}k` : Math.round(t.val)}
                    </text>
                  </g>
                ))}
                <path d={areaPath} fill="url(#trendAreaGrad)" />
                <path d={linePath} fill="none" stroke="#0284c7" strokeWidth="3.5" strokeLinecap="round" />
                {trendPoints.map((p, idx) => (
                  <g
                    key={idx}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={hoveredIdx === idx ? 7 : 5}
                      fill="#fff"
                      stroke="#0284c7"
                      strokeWidth="3"
                    />
                    <text x={p.x} y={svgH - 8} textAnchor="middle" fontSize="11" fill="#475569" fontWeight="600">
                      {p.label}
                    </text>
                  </g>
                ))}
              </svg>
            </div>
          )}
        </div>

        {/* Donut Distribution */}
        <div className="xl:col-span-3 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">Channel Distribution</h2>
            <p className="text-xs text-slate-500">OTC vs Delivery split</p>
          </div>

          {donutSlices.length === 0 ? (
            <div className="h-56 rounded-xl border border-dashed border-slate-200 bg-slate-50 flex items-center justify-center text-xs text-slate-400 mt-4">
              No channel data
            </div>
          ) : (
            <div className="mt-3 space-y-4">
              <div className="relative w-40 h-40 mx-auto">
                <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                  <circle cx="50" cy="50" r="38" fill="none" stroke="#e2e8f0" strokeWidth="13" />
                  {donutSlices.map((s, i) => (
                    <circle
                      key={i}
                      cx="50"
                      cy="50"
                      r="38"
                      fill="none"
                      stroke={s.color}
                      strokeWidth="13"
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

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                {donutSlices.map((s, i) => (
                  <div key={i} className="rounded-xl bg-slate-50 px-2.5 py-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 truncate">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                      <span className="truncate">{s.channel}</span>
                    </div>
                    <p className="text-xs font-black text-slate-900 mt-0.5">
                      {Math.round(s.pct * 100)}%{' '}
                      <span className="text-[10px] font-semibold text-slate-500">
                        (KES {Number(s.amount).toLocaleString()})
                      </span>
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Top Dispensed Medicines */}
        <div className="xl:col-span-3 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">Top Medicines</h2>
              <p className="text-xs text-slate-500">Ranked by revenue</p>
            </div>
            <Link href="/dashboard/medicines" className="text-xs font-bold text-sky-600">
              View All
            </Link>
          </div>

          {data.topSelling.length === 0 ? (
            <div className="h-56 rounded-xl border border-dashed border-slate-200 bg-slate-50 flex items-center justify-center text-xs text-slate-400">
              No sales recorded
            </div>
          ) : (
            <div className="space-y-3 flex-1">
              {data.topSelling.map((m, i) => (
                <div
                  key={i}
                  className="flex items-center justify-between gap-2.5 pb-2.5 border-b border-slate-100 last:border-0"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-lg bg-[#0f172a] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                      {i + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 truncate">{m.name}</p>
                      <p className="text-[11px] text-slate-500">{m.sold} units dispensed</p>
                    </div>
                  </div>
                  <span className="text-xs font-extrabold text-slate-900 shrink-0 font-mono">
                    KES {Number(m.rev).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Queue + Recent Activities + Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Queue Summary */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-extrabold text-slate-900 inline-flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-sky-600" /> Dispensing &amp; Stock Queue
            </h2>
            <Link href="/dashboard/pos" className="text-xs font-bold text-sky-600">
              Open Queue →
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2.5">
            <div className="p-3.5 rounded-xl bg-sky-50/80 border border-sky-100 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold text-slate-600">Pending Rx</p>
                <p className="text-xl font-black text-sky-700">{data.activePrescriptions}</p>
              </div>
              <Clock className="w-5 h-5 text-sky-500" />
            </div>
            <div className="p-3.5 rounded-xl bg-indigo-50/80 border border-indigo-100 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold text-slate-600">In Review</p>
                <p className="text-xl font-black text-indigo-700">{data.inProgressPrescriptions}</p>
              </div>
              <Activity className="w-5 h-5 text-indigo-500" />
            </div>
            <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-100 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold text-slate-600">Expiring</p>
                <p className="text-xl font-black text-amber-700">{data.expiringBatches}</p>
              </div>
              <AlertCircle className="w-5 h-5 text-amber-500" />
            </div>
            <div className="p-3.5 rounded-xl bg-emerald-50/80 border border-emerald-100 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold text-slate-600">Completed</p>
                <p className="text-xl font-black text-emerald-700">{data.completedPrescriptions}</p>
              </div>
              <CheckCircle2 className="w-5 h-5 text-emerald-500" />
            </div>
          </div>
        </div>

        {/* Recent Activities */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-extrabold text-slate-900 inline-flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-emerald-600" /> Recent Activities
            </h2>
            <Link href="/dashboard/sales" className="text-xs font-bold text-sky-600">
              View All →
            </Link>
          </div>

          {filteredTransactions.length === 0 && data.auditTrail.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">No recent activity for this filter.</p>
          ) : (
            <div className="space-y-3">
              {filteredTransactions.slice(0, 3).map((tx) => (
                <div key={tx.transactionId} className="flex items-center justify-between gap-2 text-xs pb-2.5 border-b border-slate-100">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 mt-1 shrink-0" />
                    <div className="min-w-0">
                      <p className="font-bold text-slate-800 truncate">
                        Sale {tx.receiptNumber || `TRX-${tx.transactionId}`} — {tx.customerName || 'Walk-in Patient'}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        KES {Number(tx.amount || 0).toLocaleString()} • {tx.channel}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] text-slate-400 shrink-0">{formatRelativeTime(tx.createdAt)}</span>
                </div>
              ))}
              {data.auditTrail.slice(0, 2).map((a, idx) => (
                <div key={`audit-${idx}`} className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-sky-500 shrink-0" />
                    <span className="text-slate-700 truncate">
                      {a.event} — <span className="font-semibold">{a.user}</span>
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400 shrink-0">{a.timestamp}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Quick Actions Grid */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-extrabold text-slate-900 inline-flex items-center gap-1.5">
              <CreditCard className="w-4 h-4 text-indigo-600" /> Quick Actions
            </h2>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2.5">
            {quickActions.map((act) => {
              const Icon = act.icon;
              return (
                <Link
                  key={act.label}
                  href={act.href}
                  className="p-3 rounded-xl border border-slate-200/90 hover:border-sky-400 hover:bg-sky-50/40 transition-all flex items-center gap-2.5 text-xs font-bold text-slate-800"
                >
                  <span className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${act.tint}`}>
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="truncate">{act.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
