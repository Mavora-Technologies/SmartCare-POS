'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Activity, ArrowRight, Bell, CalendarDays, ChevronDown, ClipboardList,
  Clock3, Home, Menu, Package, Pill, RefreshCw, Search, ShieldCheck,
  ShoppingBag, Stethoscope, TrendingUp, Users, Wallet, X, UserPlus,
  FileText, Truck, Settings, BarChart3, CheckCircle2, FlaskConical,
  Receipt, CircleAlert, Building2,
} from 'lucide-react';
import { apiClient } from '@/lib/apiClient';

interface DashboardData {
  totalSales: number;
  transactionCount: number;
  activePrescriptions: number;
  totalPrescriptions: number;
  lowStockItems: number;
  totalStockItems: number;
  activeTills: number;
  openDrawerAmount: number;
  netDrift: number;
  enrolledPatients: number;
  vatAmount: number;
  signedInvoicesCount: number;
  stockValuation: number;
  expiringBatches: number;
  pendingClaims: number;
  availableBranches: string[];
  recentTransactions: any[];
  trendData: { label: string; sales: number }[];
  channelData: { channel: string; amount: number }[];
  topSelling: { name: string; sold: number; rev: number }[];
  auditTrail: { event: string; user: string; timestamp: string }[];
}

const initialData: DashboardData = {
  totalSales: 0,
  transactionCount: 0,
  activePrescriptions: 0,
  totalPrescriptions: 0,
  lowStockItems: 0,
  totalStockItems: 0,
  activeTills: 0,
  openDrawerAmount: 0,
  netDrift: 0,
  enrolledPatients: 0,
  vatAmount: 0,
  signedInvoicesCount: 0,
  stockValuation: 0,
  expiringBatches: 0,
  pendingClaims: 0,
  availableBranches: ['All Branch Locations'],
  recentTransactions: [],
  trendData: [],
  channelData: [],
  topSelling: [],
  auditTrail: [],
};

const money = (value: number) =>
  `KSh ${Number(value || 0).toLocaleString('en-KE', {
    maximumFractionDigits: 0,
  })}`;

const number = (value: number) =>
  Number(value || 0).toLocaleString('en-KE');

function getTransactionLabel(item: any) {
  return (
    item?.invoiceNumber ||
    item?.receiptNumber ||
    item?.transactionId ||
    item?.reference ||
    item?.patientName ||
    item?.customerName ||
    item?.name ||
    'POS transaction'
  );
}

function getTransactionDetail(item: any) {
  return (
    item?.status ||
    item?.paymentMethod ||
    item?.channel ||
    item?.createdAt ||
    item?.timestamp ||
    item?.date ||
    'Recent transaction'
  );
}

function getTransactionAmount(item: any) {
  return Number(
    item?.totalAmount ??
      item?.amount ??
      item?.total ??
      item?.grandTotal ??
      0
  );
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData>(initialData);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [tenantName, setTenantName] = useState('SmartCare Pharmacy');
  const [userName, setUserName] = useState('Pharmacy Administrator');
  const [userRole, setUserRole] = useState('Administrator');

  const [selectedBranch, setSelectedBranch] = useState(
    'All Branch Locations'
  );
  const [selectedChannel, setSelectedChannel] = useState(
    'All Service Channels'
  );
  const [selectedTime, setSelectedTime] = useState('Today');

  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [showCustomPicker, setShowCustomPicker] = useState(false);
  const [mobileSidebar, setMobileSidebar] = useState(false);
  const [search, setSearch] = useState('');

  const [branchOpen, setBranchOpen] = useState(false);
  const [channelOpen, setChannelOpen] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);

  const branchRef = useRef<HTMLDivElement>(null);
  const channelRef = useRef<HTMLDivElement>(null);
  const timeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem('smartcare_user');

      if (!raw) return;

      const user = JSON.parse(raw);

      setTenantName(
        user.pharmacyName ||
          user.tenantName ||
          user.branchName ||
          'SmartCare Pharmacy'
      );

      setUserName(
        user.fullName ||
          user.name ||
          user.username ||
          'Pharmacy Administrator'
      );

      setUserRole(user.role || user.jobTitle || 'Administrator');
    } catch {
      // Use default profile values if localStorage is invalid.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const closeDropdowns = (event: MouseEvent) => {
      const target = event.target as Node;

      if (
        branchRef.current &&
        !branchRef.current.contains(target)
      ) {
        setBranchOpen(false);
      }

      if (
        channelRef.current &&
        !channelRef.current.contains(target)
      ) {
        setChannelOpen(false);
      }

      if (
        timeRef.current &&
        !timeRef.current.contains(target)
      ) {
        setTimeOpen(false);
      }
    };

    document.addEventListener('mousedown', closeDropdowns);

    return () => {
      document.removeEventListener('mousedown', closeDropdowns);
    };
  }, []);

  const fetchDashboardData = useCallback(async () => {
    if (
      selectedTime === 'Custom Range' &&
      (!startDate || !endDate)
    ) {
      return;
    }

    try {
      setLoading(true);
      setError('');

      const rangeMap: Record<string, string> = {
        Today: '1D',
        Yesterday: '1D_PREV',
        'Past 7 Days': '7D',
        'Past 30 Days': '30D',
        'Custom Range': 'CUSTOM',
      };

      const params = new URLSearchParams({
        range: rangeMap[selectedTime] || '1D',
        branch: selectedBranch,
        channel: selectedChannel,
      });

      if (selectedTime === 'Custom Range') {
        params.set('startDate', startDate);
        params.set('endDate', endDate);
      }

      const [kpiResponse, branchResponse] = await Promise.all([
        apiClient(`/api/dashboard/kpis?${params.toString()}`),
        apiClient('/api/branches').catch(() => null),
      ]);

      const branches = Array.isArray(
        kpiResponse?.availableBranches
      )
        ? kpiResponse.availableBranches
        : ['All Branch Locations'];

      let mergedBranches = branches;

      if (
        mergedBranches.length <= 1 &&
        Array.isArray(branchResponse)
      ) {
        const names = branchResponse
          .map(
            (branch: any) =>
              branch.branchName ||
              branch.branch_name ||
              branch.name
          )
          .filter(Boolean);

        if (names.length) {
          mergedBranches = [
            'All Branch Locations',
            ...Array.from(new Set(names)),
          ];
        }
      }

      if (kpiResponse) {
        setData((previous) => ({
          ...previous,
          ...kpiResponse,

          totalSales: Number(kpiResponse.totalSales ?? 0),
          transactionCount: Number(
            kpiResponse.transactionCount ?? 0
          ),
          activePrescriptions: Number(
            kpiResponse.activePrescriptions ?? 0
          ),
          totalPrescriptions: Number(
            kpiResponse.totalPrescriptions ?? 0
          ),
          lowStockItems: Number(
            kpiResponse.lowStockItems ?? 0
          ),
          totalStockItems: Number(
            kpiResponse.totalStockItems ?? 0
          ),
          activeTills: Number(
            kpiResponse.activeTills ?? 0
          ),
          openDrawerAmount: Number(
            kpiResponse.openDrawerAmount ?? 0
          ),
          netDrift: Number(kpiResponse.netDrift ?? 0),
          enrolledPatients: Number(
            kpiResponse.enrolledPatients ?? 0
          ),
          vatAmount: Number(kpiResponse.vatAmount ?? 0),
          signedInvoicesCount: Number(
            kpiResponse.signedInvoicesCount ??
              kpiResponse.transactionCount ??
              0
          ),
          stockValuation: Number(
            kpiResponse.stockValuation ?? 0
          ),
          expiringBatches: Number(
            kpiResponse.expiringBatches ?? 0
          ),
          pendingClaims: Number(
            kpiResponse.pendingClaims ?? 0
          ),

          recentTransactions: Array.isArray(
            kpiResponse.recentTransactions
          )
            ? kpiResponse.recentTransactions
            : [],

          trendData: Array.isArray(kpiResponse.trendData)
            ? kpiResponse.trendData
            : [],

          channelData: Array.isArray(
            kpiResponse.channelData
          )
            ? kpiResponse.channelData
            : [],

          topSelling: Array.isArray(kpiResponse.topSelling)
            ? kpiResponse.topSelling
            : [],

          auditTrail: Array.isArray(kpiResponse.auditTrail)
            ? kpiResponse.auditTrail
            : [],

          availableBranches: mergedBranches,
        }));
      }
    } catch (e) {
      console.error('Dashboard data fetch failed:', e);

      setError(
        'Unable to refresh dashboard data. Check your connection and try again.'
      );
    } finally {
      setLoading(false);
    }
  }, [
    selectedTime,
    selectedBranch,
    selectedChannel,
    startDate,
    endDate,
  ]);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  const channelTotal = data.channelData.reduce(
    (sum, item) => sum + Number(item.amount || 0),
    0
  );

  const channelColors = [
    '#10b981',
    '#1a56db',
    '#f59e0b',
    '#8b5cf6',
    '#06b6d4',
  ];

  const donutSegments = useMemo(() => {
    let offset = 0;

    const circumference = 2 * Math.PI * 40;

    return data.channelData.map((item, index) => {
      const amount = Number(item.amount || 0);

      const percentage = channelTotal
        ? amount / channelTotal
        : 0;

      const segment = {
        ...item,
        percentage,
        dash: `${percentage * circumference} ${circumference}`,
        offset: -offset,
        color: channelColors[index % channelColors.length],
      };

      offset += percentage * circumference;

      return segment;
    });
  }, [data.channelData, channelTotal]);

  const chartWidth = 800;
  const chartHeight = 280;

  const pad = {
    top: 20,
    right: 25,
    bottom: 35,
    left: 55,
  };

  const chartW = chartWidth - pad.left - pad.right;
  const chartH = chartHeight - pad.top - pad.bottom;

  const maxSales = Math.max(
    1,
    ...data.trendData.map((item) =>
      Number(item.sales || 0)
    )
  );

  const points = data.trendData.map((item, index) => ({
    x:
      pad.left +
      (data.trendData.length > 1
        ? (index / (data.trendData.length - 1)) *
          chartW
        : chartW / 2),

    y:
      pad.top +
      chartH -
      (Number(item.sales || 0) / maxSales) * chartH,

    label: item.label,
  }));

  let linePath = '';

  if (points.length) {
    linePath = `M ${points[0].x} ${points[0].y}`;

    points.slice(1).forEach((point) => {
      linePath += ` L ${point.x} ${point.y}`;
    });
  }

  const areaPath = points.length
    ? `${linePath} L ${
        points[points.length - 1].x
      } ${pad.top + chartH} L ${points[0].x} ${
        pad.top + chartH
      } Z`
    : '';

  const kpis = [
    {
      label: 'Total Patients',
      value: number(data.enrolledPatients),
      change: 'Patient records',
      icon: Users,
      color: 'blue',
    },
    {
      label: 'Orders Today',
      value: number(data.transactionCount),
      change: 'POS transactions',
      icon: CalendarDays,
      color: 'cyan',
    },
    {
      label: 'Active Prescriptions',
      value: number(data.activePrescriptions),
      change: 'In verification queue',
      icon: Pill,
      color: 'purple',
    },
    {
      label: 'Dispensing Today',
      value: number(data.totalPrescriptions),
      change: 'Completed prescriptions',
      icon: Stethoscope,
      color: 'green',
    },
    {
      label: 'Revenue',
      value: money(data.totalSales),
      change: 'Selected date range',
      icon: Wallet,
      color: 'orange',
    },
  ];

  const navGroups = [
    {
      title: 'Patient Management',
      links: [
        {
          label: 'Patient Records',
          href: '/dashboard/patients',
          icon: Users,
        },
        {
          label: 'Appointments',
          href: '/dashboard/appointments',
          icon: CalendarDays,
        },
        {
          label: 'Patient Portal',
          href: '/dashboard/patient-portal',
          icon: ClipboardList,
        },
      ],
    },
    {
      title: 'Clinical Operations',
      links: [
        {
          label: 'Consultations',
          href: '/dashboard/consultations',
          icon: Stethoscope,
        },
        {
          label: 'Prescriptions',
          href: '/dashboard/prescriptions',
          icon: FileText,
        },
        {
          label: 'Lab & Radiology',
          href: '/dashboard/lab',
          icon: FlaskConical,
        },
        {
          label: 'Vaccinations',
          href: '/dashboard/vaccinations',
          icon: ShieldCheck,
        },
      ],
    },
    {
      title: 'Pharmacy & Inventory',
      links: [
        {
          label: 'Pharmacy / POS',
          href: '/dashboard/pos',
          icon: Pill,
        },
        {
          label: 'Inventory',
          href: '/dashboard/inventory',
          icon: Package,
        },
        {
          label: 'Suppliers',
          href: '/dashboard/suppliers',
          icon: Truck,
        },
      ],
    },
    {
      title: 'Finance & Billing',
      links: [
        {
          label: 'Billing & Invoices',
          href: '/dashboard/billing',
          icon: Receipt,
        },
        {
          label: 'Payments',
          href: '/dashboard/payments',
          icon: Wallet,
        },
        {
          label: 'Insurance Claims',
          href: '/dashboard/insurance',
          icon: ShieldCheck,
        },
      ],
    },
    {
      title: 'Administration',
      links: [
        {
          label: 'Staff Management',
          href: '/dashboard/staff',
          icon: Users,
        },
        {
          label: 'Reports',
          href: '/dashboard/reports',
          icon: BarChart3,
        },
        {
          label: 'Settings',
          href: '/dashboard/settings',
          icon: Settings,
        },
      ],
    },
  ];

  const Dropdown = ({
    label,
    value,
    options,
    open,
    setOpen,
    onSelect,
    refObj,
  }: any) => (
    <div className="relative" ref={refObj}>
      <button
        onClick={() => setOpen(!open)}
        className="flex min-w-[145px] items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 shadow-sm hover:border-blue-300"
      >
        <span className="truncate">
          {label ? `${label}: ` : ''}
          {value}
        </span>

        <ChevronDown className="h-4 w-4 text-slate-400" />
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 max-h-60 min-w-full overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
          {options.map((option: string) => (
            <button
              key={option}
              onClick={() => {
                onSelect(option);
                setOpen(false);
              }}
              className={`block w-full whitespace-nowrap px-4 py-2.5 text-left text-xs hover:bg-blue-50 ${
                value === option
                  ? 'font-bold text-blue-700'
                  : 'text-slate-600'
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f3f7fc] text-slate-800">
      {mobileSidebar && (
        <button
          aria-label="Close menu"
          onClick={() => setMobileSidebar(false)}
          className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden"
        />
      )}

      {/* Sidebar */}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[245px] flex-col bg-gradient-to-b from-[#064b91] via-[#073b72] to-[#062c59] text-white shadow-xl transition-transform lg:translate-x-0 ${
          mobileSidebar
            ? 'translate-x-0'
            : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-5">
          <Link
            href="/dashboard"
            className="flex items-center gap-3"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-blue-700">
              <Activity className="h-8 w-8" />
            </div>

            <div>
              <div className="text-lg font-extrabold leading-tight">
                SmartCare
              </div>

              <div className="text-base font-bold leading-tight">
                POS+
              </div>

              <div className="mt-1 text-[8px] font-semibold tracking-wider text-cyan-200">
                SMARTER SALES | BETTER CARE
              </div>
            </div>
          </Link>

          <button
            onClick={() => setMobileSidebar(false)}
            className="lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4">
          <Link
            href="/dashboard"
            onClick={() => setMobileSidebar(false)}
            className="mb-5 flex items-center gap-3 rounded-xl bg-blue-500 px-4 py-3 text-sm font-bold shadow-lg shadow-blue-950/20"
          >
            <Home className="h-4 w-4" />
            Dashboard
          </Link>

          {navGroups.map((group) => (
            <div key={group.title} className="mb-5">
              <p className="mb-2 px-3 text-[11px] font-bold text-cyan-100/80">
                {group.title}
              </p>

              {group.links.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={() => setMobileSidebar(false)}
                  className="flex items-center gap-3 rounded-lg px-3 py-2 text-[12px] font-medium text-blue-50/90 transition hover:bg-white/10 hover:text-white"
                >
                  <item.icon className="h-4 w-4 opacity-90" />
                  {item.label}
                </Link>
              ))}
            </div>
          ))}

          <div className="mt-3 rounded-xl border border-cyan-300/20 bg-blue-950/30 p-3">
            <div className="flex items-center gap-2 text-xs font-bold">
              <Activity className="h-4 w-4 text-cyan-300" />
              SmartCare Support
            </div>

            <p className="mt-1 text-[10px] text-blue-100/70">
              Need help? Contact your system administrator.
            </p>
          </div>
        </nav>

        <div className="border-t border-white/10 p-3 text-[10px] text-blue-100/60">
          SmartCare POS+ · Healthcare operations
        </div>
      </aside>

      {/* Main dashboard */}

      <main className="min-w-0 lg:ml-[245px]">
        {/* Top navigation */}

        <header className="sticky top-0 z-30 flex min-h-[72px] items-center justify-between gap-4 border-b border-slate-200/80 bg-white/95 px-4 shadow-sm backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setMobileSidebar(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="hidden items-center gap-2 text-blue-700 sm:flex">
              <Building2 className="h-7 w-7" />

              <span className="max-w-[230px] truncate text-sm font-bold text-slate-800">
                {tenantName}
              </span>

              <ChevronDown className="h-4 w-4 text-slate-400" />
            </div>
          </div>

          <div className="relative hidden max-w-[420px] flex-1 md:block">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search patients, medicines, services or records..."
              className="w-full rounded-full border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-xs outline-none focus:border-blue-300 focus:bg-white focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <div className="flex items-center gap-3 sm:gap-5">
            <button
              className="relative rounded-full p-2 text-slate-600 hover:bg-slate-100"
              aria-label="Notifications"
            >
              <Bell className="h-5 w-5" />

              <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" />
            </button>

            <div className="flex items-center gap-2 border-l border-slate-200 pl-3 sm:pl-5">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 text-sm font-extrabold text-blue-700">
                {userName
                  .split(' ')
                  .map((part) => part[0])
                  .slice(0, 2)
                  .join('')
                  .toUpperCase()}
              </div>

              <div className="hidden sm:block">
                <p className="max-w-[150px] truncate text-xs font-bold text-slate-900">
                  {userName}
                </p>

                <p className="text-[10px] text-slate-500">
                  {userRole}
                </p>
              </div>

              <ChevronDown className="hidden h-4 w-4 text-slate-400 sm:block" />
            </div>
          </div>
        </header>

        <div className="space-y-5 p-4 sm:p-6">
          {/* Welcome banner */}

          <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0878c9] via-[#0a9bd2] to-[#31c5d0] px-6 py-6 text-white shadow-md sm:px-8 sm:py-7">
            <div className="absolute -right-8 -top-20 h-64 w-64 rounded-full border-[35px] border-white/10" />

            <div className="absolute right-[22%] top-[-30%] h-72 w-72 rounded-full bg-cyan-200/10 blur-2xl" />

            <div className="relative z-10 max-w-2xl">
              <p className="mb-2 text-xs font-semibold text-cyan-50">
                SMARTCARE POS+ · HEALTHCARE OPERATIONS
              </p>

              <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                Welcome back, {userName.split(' ')[0]}!
              </h1>

              <p className="mt-1 text-sm text-blue-50">
                Here&apos;s what&apos;s happening at {tenantName} today.
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs font-semibold text-white/90">
                <CalendarDays className="h-4 w-4" />

                {new Date().toLocaleDateString('en-KE', {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}

                <span className="text-white/60">•</span>

                <Clock3 className="h-4 w-4" />

                Live dashboard
              </div>
            </div>

            <div className="relative z-10 mt-5 flex items-center gap-3 sm:absolute sm:bottom-7 sm:right-8 sm:mt-0">
              <div className="rounded-full bg-white/20 p-3 backdrop-blur">
                <ShieldCheck className="h-8 w-8" />
              </div>

              <div>
                <p className="font-bold">
                  Smarter Sales. Better Care.
                </p>

                <p className="text-xs text-cyan-50">
                  Connected pharmacy operations
                </p>
              </div>
            </div>
          </section>

          {/* Dashboard filters */}

          <section className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:flex-row sm:items-center">
            <div className="flex flex-wrap items-center gap-2">
              <Dropdown
                value={selectedBranch}
                options={data.availableBranches}
                open={branchOpen}
                setOpen={setBranchOpen}
                onSelect={setSelectedBranch}
                refObj={branchRef}
              />

              <Dropdown
                value={selectedChannel}
                options={[
                  'All Service Channels',
                  'Over The Counter (OTC)',
                  'Delivery',
                ]}
                open={channelOpen}
                setOpen={setChannelOpen}
                onSelect={setSelectedChannel}
                refObj={channelRef}
              />

              <Dropdown
                value={selectedTime}
                options={[
                  'Today',
                  'Yesterday',
                  'Past 7 Days',
                  'Past 30 Days',
                  'Custom Range',
                ]}
                open={timeOpen}
                setOpen={setTimeOpen}
                onSelect={(value: string) => {
                  setSelectedTime(value);
                  setShowCustomPicker(value === 'Custom Range');
                }}
                refObj={timeRef}
              />
            </div>

            <button
              onClick={fetchDashboardData}
              disabled={loading}
              className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-4 w-4 ${
                  loading ? 'animate-spin' : ''
                }`}
              />
              Refresh
            </button>
          </section>

          {showCustomPicker && (
            <section className="flex flex-wrap items-center gap-3 rounded-xl border border-blue-200 bg-white p-4">
              <label className="text-xs font-bold">
                From

                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="ml-2 rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                />
              </label>

              <label className="text-xs font-bold">
                To

                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="ml-2 rounded-lg border border-slate-200 px-2 py-1.5 text-xs"
                />
              </label>

              <button
                onClick={fetchDashboardData}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-bold text-white"
              >
                Apply range
              </button>

              <button
                onClick={() => {
                  setShowCustomPicker(false);
                  setSelectedTime('Today');
                }}
                className="text-xs text-slate-500 underline"
              >
                Cancel
              </button>
            </section>
          )}

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
              <CircleAlert className="h-4 w-4" />
              {error}
            </div>
          )}

          {/* KPI cards */}

          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
            {kpis.map((kpi) => {
              const Icon = kpi.icon;

              const colorMap: Record<string, string> = {
                blue: 'bg-blue-600',
                cyan: 'bg-cyan-500',
                purple: 'bg-violet-600',
                green: 'bg-emerald-600',
                orange: 'bg-orange-500',
              };

              const tintMap: Record<string, string> = {
                blue: 'text-blue-600',
                cyan: 'text-cyan-600',
                purple: 'text-violet-600',
                green: 'text-emerald-600',
                orange: 'text-orange-600',
              };

              return (
                <article
                  key={kpi.label}
                  className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:p-5"
                >
                  <div className="flex items-start justify-between">
                    <p className="text-xs font-semibold text-slate-500">
                      {kpi.label}
                    </p>

                    <div
                      className={`flex h-11 w-11 items-center justify-center rounded-xl ${colorMap[kpi.color]} text-white shadow-sm`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                  </div>

                  <p className="mt-3 break-words text-2xl font-extrabold tracking-tight text-slate-900">
                    {loading ? '—' : kpi.value}
                  </p>

                  <p
                    className={`mt-2 text-[10px] font-semibold ${tintMap[kpi.color]}`}
                  >
                    {kpi.change}
                  </p>
                </article>
              );
            })}
          </section>

          {/* Analytics */}

          <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            {/* Trend chart */}

            <article className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm xl:col-span-6">
              <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">
                    Sales & Patient Activity Trends
                  </h2>

                  <p className="mt-1 text-[11px] text-slate-500">
                    Revenue trend for the selected period
                  </p>
                </div>

                <Link
                  href="/dashboard/sales"
                  className="flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline"
                >
                  View ledger
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>

              <div className="min-h-[260px]">
                {loading ? (
                  <div className="flex h-[260px] items-center justify-center text-xs text-slate-400">
                    Loading live analytics…
                  </div>
                ) : points.length < 1 || data.totalSales === 0 ? (
                  <div className="flex h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-center">
                    <TrendingUp className="mb-2 h-8 w-8 text-slate-300" />

                    <p className="text-xs font-semibold text-slate-500">
                      No sales trend data for this period
                    </p>

                    <p className="mt-1 text-[10px] text-slate-400">
                      Data will appear here when transactions are recorded.
                    </p>
                  </div>
                ) : (
                  <svg
                    viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                    className="h-[260px] w-full overflow-visible"
                  >
                    <defs>
                      <linearGradient
                        id="smartcareTrendFill"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="0%"
                          stopColor="#1684e8"
                          stopOpacity=".24"
                        />

                        <stop
                          offset="100%"
                          stopColor="#1684e8"
                          stopOpacity="0"
                        />
                      </linearGradient>
                    </defs>

                    {[0, 0.25, 0.5, 0.75, 1].map((pct) => (
                      <g key={pct}>
                        <line
                          x1={pad.left}
                          y1={pad.top + chartH - pct * chartH}
                          x2={chartWidth - pad.right}
                          y2={pad.top + chartH - pct * chartH}
                          stroke="#e8eef5"
                          strokeDasharray="4 4"
                        />

                        <text
                          x={pad.left - 8}
                          y={pad.top + chartH - pct * chartH + 4}
                          textAnchor="end"
                          fill="#94a3b8"
                          fontSize="10"
                        >
                          {Math.round(maxSales * pct).toLocaleString()}
                        </text>
                      </g>
                    ))}

                    <path
                      d={areaPath}
                      fill="url(#smartcareTrendFill)"
                    />

                    <path
                      d={linePath}
                      fill="none"
                      stroke="#1684e8"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />

                    {points.map((point, index) => (
                      <g key={index}>
                        <circle
                          cx={point.x}
                          cy={point.y}
                          r="5"
                          fill="white"
                          stroke="#1684e8"
                          strokeWidth="3"
                        />

                        <text
                          x={point.x}
                          y={chartHeight - 8}
                          textAnchor="middle"
                          fill="#94a3b8"
                          fontSize="10"
                        >
                          {point.label}
                        </text>
                      </g>
                    ))}
                  </svg>
                )}
              </div>
            </article>

            {/* Channel donut */}

            <article className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm xl:col-span-3">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900">
                  Sales Channel Mix
                </h2>

                <p className="mt-1 text-[11px] text-slate-500">
                  Distribution across active channels
                </p>
              </div>

              <div className="flex min-h-[260px] flex-col items-center justify-center">
                {donutSegments.length === 0 ? (
                  <div className="flex h-[220px] flex-col items-center justify-center text-center">
                    <div className="mb-3 flex h-36 w-36 items-center justify-center rounded-full border-[18px] border-slate-100 text-xs font-bold text-slate-400">
                      No channel data
                    </div>

                    <p className="text-[10px] text-slate-400">
                      Channel breakdown will appear when returned by the API.
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="relative h-40 w-40">
                      <svg
                        viewBox="0 0 100 100"
                        className="h-full w-full -rotate-90"
                      >
                        <circle
                          cx="50"
                          cy="50"
                          r="40"
                          fill="none"
                          stroke="#eef2f7"
                          strokeWidth="12"
                        />

                        {donutSegments.map((segment, index) => (
                          <circle
                            key={index}
                            cx="50"
                            cy="50"
                            r="40"
                            fill="none"
                            stroke={segment.color}
                            strokeWidth="12"
                            strokeDasharray={segment.dash}
                            strokeDashoffset={segment.offset}
                          />
                        ))}
                      </svg>

                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-[10px] font-bold uppercase text-slate-400">
                          Sales total
                        </span>

                        <span className="mt-1 text-sm font-extrabold text-slate-900">
                          {money(channelTotal)}
                        </span>
                      </div>
                    </div>

                    <div className="mt-5 w-full space-y-3">
                      {donutSegments.map((segment, index) => (
                        <div
                          key={index}
                          className="flex items-center justify-between text-xs"
                        >
                          <span className="flex items-center gap-2 font-semibold text-slate-600">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{
                                background: segment.color,
                              }}
                            />

                            {segment.channel}
                          </span>

                          <span className="font-extrabold text-slate-800">
                            {Math.round(segment.percentage * 100)}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </article>

            {/* Top medicines */}

            <article className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm xl:col-span-3">
              <div className="mb-4 flex items-start justify-between">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">
                    Top Medicines
                  </h2>

                  <p className="mt-1 text-[11px] text-slate-500">
                    Best-selling medicines by revenue
                  </p>
                </div>

                <Link
                  href="/dashboard/medicines"
                  className="text-xs font-bold text-blue-600 hover:underline"
                >
                  View all
                </Link>
              </div>

              <div className="space-y-4">
                {loading ? (
                  <p className="py-10 text-center text-xs text-slate-400">
                    Loading…
                  </p>
                ) : data.topSelling.length === 0 ? (
                  <div className="flex min-h-[200px] items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
                    No medicine sales to display
                  </div>
                ) : (
                  data.topSelling.slice(0, 5).map((medicine, index) => (
                    <div
                      key={`${medicine.name}-${index}`}
                      className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 last:border-0"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-blue-50 text-[10px] font-extrabold text-blue-700">
                          {index + 1}
                        </span>

                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-slate-800">
                            {medicine.name}
                          </p>

                          <p className="mt-1 text-[10px] text-slate-500">
                            {number(medicine.sold)} units sold
                          </p>
                        </div>
                      </div>

                      <span className="shrink-0 text-xs font-extrabold text-slate-800">
                        {money(medicine.rev)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </article>
          </section>

          {/* Operations */}

          <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            {/* Queue */}

            <article className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm xl:col-span-4">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">
                    Today&apos;s Queue & Operations
                  </h2>

                  <p className="mt-1 text-[11px] text-slate-500">
                    Pharmacy and dispensing activity
                  </p>
                </div>

                <ClipboardList className="h-5 w-5 text-blue-600" />
              </div>

              <div className="grid grid-cols-2 gap-3">
                {[
                  {
                    label: 'POS Orders',
                    value: data.transactionCount,
                    icon: ShoppingBag,
                    color: 'blue',
                  },
                  {
                    label: 'Prescriptions Pending',
                    value: data.activePrescriptions,
                    icon: Clock3,
                    color: 'orange',
                  },
                  {
                    label: 'Completed Scripts',
                    value: data.totalPrescriptions,
                    icon: CheckCircle2,
                    color: 'green',
                  },
                  {
                    label: 'Pending Claims',
                    value: data.pendingClaims,
                    icon: ShieldCheck,
                    color: 'purple',
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl bg-slate-50 p-4"
                  >
                    <item.icon
                      className={`mb-2 h-5 w-5 ${
                        item.color === 'blue'
                          ? 'text-blue-600'
                          : item.color === 'orange'
                            ? 'text-orange-500'
                            : item.color === 'green'
                              ? 'text-emerald-600'
                              : 'text-violet-600'
                      }`}
                    />

                    <p className="text-[10px] font-semibold text-slate-500">
                      {item.label}
                    </p>

                    <p className="mt-1 text-2xl font-extrabold text-slate-900">
                      {loading ? '—' : number(item.value)}
                    </p>
                  </div>
                ))}
              </div>
            </article>

            {/* Recent activities */}

            <article className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm xl:col-span-5">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">
                    Recent Activities
                  </h2>

                  <p className="mt-1 text-[11px] text-slate-500">
                    Latest transactions from your system
                  </p>
                </div>

                <Link
                  href="/dashboard/sales"
                  className="flex items-center gap-1 text-xs font-bold text-blue-600 hover:underline"
                >
                  View all
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>

              <div className="space-y-3">
                {data.recentTransactions.length === 0 ? (
                  <div className="flex min-h-[190px] items-center justify-center text-center text-xs text-slate-400">
                    {loading
                      ? 'Loading recent activity…'
                      : 'No recent transactions returned by the dashboard API.'}
                  </div>
                ) : (
                  data.recentTransactions
                    .slice(0, 5)
                    .map((item, index) => (
                      <div
                        key={
                          item.id ||
                          item.transactionId ||
                          index
                        }
                        className="flex items-center gap-3 border-b border-slate-100 pb-3 last:border-0"
                      >
                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                            index % 2
                              ? 'bg-cyan-50 text-cyan-600'
                              : 'bg-blue-50 text-blue-600'
                          }`}
                        >
                          <Receipt className="h-4 w-4" />
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-bold text-slate-800">
                            {getTransactionLabel(item)}
                          </p>

                          <p className="mt-1 truncate text-[10px] text-slate-500">
                            {getTransactionDetail(item)}
                          </p>
                        </div>

                        <span className="shrink-0 text-xs font-extrabold text-slate-800">
                          {money(getTransactionAmount(item))}
                        </span>
                      </div>
                    ))
                )}
              </div>
            </article>

            {/* Quick actions */}

            <article className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm xl:col-span-3">
              <div className="mb-4">
                <h2 className="text-sm font-extrabold text-slate-900">
                  Quick Actions
                </h2>

                <p className="mt-1 text-[11px] text-slate-500">
                  Jump straight into common tasks
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {[
                  {
                    label: 'New Patient',
                    href: '/dashboard/patients/new',
                    icon: UserPlus,
                    color: 'blue',
                  },
                  {
                    label: 'Book Appointment',
                    href: '/dashboard/appointments/new',
                    icon: CalendarDays,
                    color: 'green',
                  },
                  {
                    label: 'New Prescription',
                    href: '/dashboard/prescriptions/new',
                    icon: Pill,
                    color: 'purple',
                  },
                  {
                    label: 'Launch POS',
                    href: '/dashboard/pos',
                    icon: ShoppingBag,
                    color: 'orange',
                  },
                  {
                    label: 'Request Lab Test',
                    href: '/dashboard/lab',
                    icon: FlaskConical,
                    color: 'cyan',
                  },
                  {
                    label: 'View Reports',
                    href: '/dashboard/reports',
                    icon: BarChart3,
                    color: 'blue',
                  },
                ].map((action) => (
                  <Link
                    key={action.label}
                    href={action.href}
                    className="flex min-h-[90px] flex-col items-center justify-center gap-2 rounded-xl bg-slate-50 p-3 text-center transition hover:bg-blue-50 hover:shadow-sm"
                  >
                    <action.icon
                      className={`h-5 w-5 ${
                        action.color === 'green'
                          ? 'text-emerald-600'
                          : action.color === 'purple'
                            ? 'text-violet-600'
                            : action.color === 'orange'
                              ? 'text-orange-500'
                              : action.color === 'cyan'
                                ? 'text-cyan-600'
                                : 'text-blue-600'
                      }`}
                    />

                    <span className="text-[10px] font-bold text-slate-700">
                      {action.label}
                    </span>
                  </Link>
                ))}
              </div>
            </article>
          </section>

          {/* Inventory, treasury and audit */}

          <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* Inventory */}

            <article className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <Package className="h-5 w-5 text-emerald-600" />

                <h2 className="text-sm font-extrabold">
                  Inventory Monitoring
                </h2>
              </div>

              <div className="flex items-end justify-between">
                <div>
                  <p className="text-xs text-slate-500">
                    Low-stock alerts
                  </p>

                  <p className="mt-1 text-2xl font-extrabold text-rose-600">
                    {number(data.lowStockItems)}
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-xs text-slate-500">
                    Tracked items
                  </p>

                  <p className="mt-1 text-xl font-extrabold text-slate-800">
                    {number(data.totalStockItems)}
                  </p>
                </div>
              </div>

              <div className="mt-4 border-t border-slate-100 pt-3">
                <p className="text-xs text-slate-500">
                  Expiring batches (30 days)
                </p>

                <p className="mt-1 font-extrabold text-amber-600">
                  {number(data.expiringBatches)}
                </p>

                <p className="mt-3 text-xs text-slate-500">
                  Stock valuation
                </p>

                <p className="mt-1 font-extrabold">
                  {money(data.stockValuation)}
                </p>

                <Link
                  href="/dashboard/inventory"
                  className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-blue-600"
                >
                  Open inventory
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </article>

            {/* Treasury */}

            <article className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <Wallet className="h-5 w-5 text-indigo-600" />

                <h2 className="text-sm font-extrabold">
                  Treasury & Compliance
                </h2>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-slate-500">
                    Open tills
                  </p>

                  <p className="mt-1 text-xl font-extrabold">
                    {number(data.activeTills)}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">
                    Drawer amount
                  </p>

                  <p className="mt-1 text-xl font-extrabold">
                    {money(data.openDrawerAmount)}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">
                    Net drift
                  </p>

                  <p
                    className={`mt-1 text-xl font-extrabold ${
                      data.netDrift < 0
                        ? 'text-rose-600'
                        : 'text-emerald-600'
                    }`}
                  >
                    {money(data.netDrift)}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">
                    VAT collected
                  </p>

                  <p className="mt-1 text-xl font-extrabold text-emerald-600">
                    {money(data.vatAmount)}
                  </p>
                </div>
              </div>

              <div className="mt-4 border-t border-slate-100 pt-3">
                <p className="text-xs text-slate-500">
                  KRA eTIMS invoices signed
                </p>

                <p className="mt-1 font-extrabold">
                  {number(data.signedInvoicesCount)}
                </p>

                <Link
                  href="/dashboard/payments/z-report"
                  className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-blue-600"
                >
                  View Z-report
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            </article>

            {/* Audit */}

            <article className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <Activity className="h-5 w-5 text-blue-600" />

                <h2 className="text-sm font-extrabold">
                  Audit & Activity Trail
                </h2>
              </div>

              {data.auditTrail.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  {loading
                    ? 'Loading audit records…'
                    : 'No audit trail records for this period.'}
                </p>
              ) : (
                <div className="space-y-3">
                  {data.auditTrail
                    .slice(0, 4)
                    .map((log, index) => (
                      <div
                        key={index}
                        className="border-b border-slate-100 pb-3 last:border-0"
                      >
                        <p className="text-xs font-bold text-slate-800">
                          {log.event}
                        </p>

                        <p className="mt-1 text-[10px] text-slate-500">
                          {log.user} · {log.timestamp}
                        </p>
                      </div>
                    ))}
                </div>
              )}

              <Link
                href="/dashboard/reports"
                className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-blue-600"
              >
                Audit reports
                <ArrowRight className="h-3 w-3" />
              </Link>
            </article>
          </section>

          <footer className="pb-4 pt-1 text-center text-[10px] text-slate-400">
            SmartCare POS+ · Live dashboard data · {tenantName}
          </footer>
        </div>
      </main>
    </div>
  );
}