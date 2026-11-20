'use client';

import { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import {
  RefreshCw, TrendingUp, Receipt, Pill, Package, Wallet, ArrowRight,
  ChevronDown, Activity, Box, ShieldCheck, Award, Scale,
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

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData>({
    totalSales: 0, transactionCount: 0, activePrescriptions: 0, totalPrescriptions: 0,
    lowStockItems: 0, totalStockItems: 0, activeTills: 0, openDrawerAmount: 0, netDrift: 0,
    enrolledPatients: 0, vatAmount: 0, signedInvoicesCount: 0, stockValuation: 0,
    expiringBatches: 0, pendingClaims: 0, availableBranches: ['All Branch Locations'],
    recentTransactions: [], trendData: [], channelData: [], topSelling: [], auditTrail: [],
  });

  const [loading, setLoading] = useState(true);
  const [tenantName, setTenantName] = useState('SmartCare Pharmacy');
  const [activeTab, setActiveTab] = useState('Executive Overview');

  const [branchOpen, setBranchOpen] = useState(false);
  const [selectedBranch, setSelectedBranch] = useState('All Branch Locations');

  const [channelOpen, setChannelOpen] = useState(false);
  const [selectedChannel, setSelectedChannel] = useState('All Service Channels');

  const [timeOpen, setTimeOpen] = useState(false);
  const [selectedTime, setSelectedTime] = useState('Today');

  const [showCustomPicker, setShowCustomPicker] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const branchRef = useRef<HTMLDivElement>(null);
  const channelRef = useRef<HTMLDivElement>(null);
  const timeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const userStr = typeof window !== 'undefined' ? localStorage.getItem('smartcare_user') : null;
    if (userStr) {
      try {
        const parsed = JSON.parse(userStr);
        setTenantName(parsed.pharmacyName || parsed.tenantName || 'SmartCare Pharmacy');
      } catch {}
    }

    const handleClickOutside = (event: MouseEvent) => {
      if (branchRef.current && !branchRef.current.contains(event.target as Node)) setBranchOpen(false);
      if (channelRef.current && !channelRef.current.contains(event.target as Node)) setChannelOpen(false);
      if (timeRef.current && !timeRef.current.contains(event.target as Node)) setTimeOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const rangeMap: Record<string, string> = {
        'Today': '1D',
        'Yesterday': '1D_PREV',
        'Past 7 Days': '7D',
        'Past 30 Days': '30D',
        'Custom Range': 'CUSTOM',
      };
      const apiRange = rangeMap[selectedTime] || '1D';

      let queryUrl = `/api/dashboard/kpis?range=${apiRange}&branch=${encodeURIComponent(selectedBranch)}&channel=${encodeURIComponent(selectedChannel)}`;
      if (selectedTime === 'Custom Range' && startDate && endDate) {
        queryUrl += `&startDate=${startDate}&endDate=${endDate}`;
      }

      const [res, branchesRes] = await Promise.all([
        apiClient(queryUrl),
        apiClient('/api/branches').catch(() => null),
      ]);

      let mergedBranches: string[] = Array.isArray(res?.availableBranches)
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

      if (res) {
        setData((prev) => ({
          ...prev,
          ...res,
          totalSales: res.totalSales || 0,
          transactionCount: res.transactionCount || 0,
          netDrift: res.netDrift || 0,
          signedInvoicesCount: res.signedInvoicesCount ?? res.transactionCount ?? 0,
          trendData: res.trendData || [],
          channelData: res.channelData || [],
          topSelling: res.topSelling || [],
          auditTrail: res.auditTrail || [],
          availableBranches: mergedBranches,
        }));
      }
    } catch (error) {
      console.error('Failed to fetch telemetry', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedTime !== 'Custom Range' || (startDate && endDate)) {
      fetchDashboardData();
    }
  }, [selectedTime, selectedBranch, selectedChannel, startDate, endDate]);

  // --- DYNAMIC SVG AREA GRAPH RENDERER ---
  const isGraphEmpty = data.trendData.length === 0 || data.totalSales === 0;
  const svgWidth = 1000;
  const svgHeight = 350;
  const pad = { top: 20, right: 20, bottom: 40, left: 80 };
  const chartW = svgWidth - pad.left - pad.right;
  const chartH = svgHeight - pad.top - pad.bottom;

  const maxSalesValue = isGraphEmpty ? 0 : Math.max(...data.trendData.map((d) => Number(d.sales)), 10);
  const gridLines = [0, 0.25, 0.5, 0.75, 1].map((pct) => ({
    y: pad.top + chartH - pct * chartH,
    val: maxSalesValue * pct,
  }));

  const points = data.trendData.map((item, index) => ({
    x: pad.left + (data.trendData.length > 1 ? (index / (data.trendData.length - 1)) * chartW : chartW / 2),
    y: pad.top + chartH - (Number(item.sales) / (maxSalesValue || 1)) * chartH,
    label: item.label,
  }));

  let linePath = '';
  let areaPath = '';
  if (!isGraphEmpty && points.length > 1) {
    linePath = `M ${points[0].x},${points[0].y}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const cp1x = p0.x + (p1.x - p0.x) / 3;
      const cp2x = p1.x - (p1.x - p0.x) / 3;
      linePath += ` C ${cp1x},${p0.y} ${cp2x},${p1.y} ${p1.x},${p1.y}`;
    }
    areaPath = `${linePath} L ${points[points.length - 1].x},${pad.top + chartH} L ${points[0].x},${pad.top + chartH} Z`;
  } else if (!isGraphEmpty && points.length === 1) {
    linePath = `M ${points[0].x - 20},${points[0].y} L ${points[0].x + 20},${points[0].y}`;
    areaPath = `M ${points[0].x - 20},${pad.top + chartH} L ${points[0].x - 20},${points[0].y} L ${points[0].x + 20},${points[0].y} L ${points[0].x + 20},${pad.top + chartH} Z`;
  }

  // --- DYNAMIC DONUT CHART RENDERER ---
  const getDonutSegments = () => {
    const channelTotal = data.channelData.reduce((sum, ch) => sum + Number(ch.amount || 0), 0);
    if (data.channelData.length === 0 || channelTotal === 0) return [];
    let currentOffset = 0;
    const circumference = 2 * Math.PI * 40;
    const colors = ['#10b981', '#1a56db', '#f59e0b', '#8b5cf6'];

    return data.channelData.map((ch, i) => {
      const percentage = Number(ch.amount) / channelTotal;
      const strokeDasharray = `${percentage * circumference} ${circumference}`;
      const strokeDashoffset = -currentOffset;
      currentOffset += percentage * circumference;
      return { ...ch, percentage, strokeDasharray, strokeDashoffset, color: colors[i % colors.length] };
    });
  };
  const donutSegments = getDonutSegments();

  const getDropdownBtnClass = (isOpen: boolean) =>
    `flex items-center justify-between bg-white px-3 py-2.5 rounded-lg border text-xs sm:text-sm font-semibold transition-all w-full md:w-auto ${
      isOpen ? 'border-slate-800 ring-1 ring-slate-800 text-slate-900 shadow-sm' : 'border-slate-300 text-slate-700 hover:border-slate-400'
    }`;

  const tabs = [
    { name: 'Executive Overview', icon: TrendingUp },
    { name: 'Pharmacy & Clinical', icon: Pill },
    { name: 'Inventory & Procurement', icon: Package },
    { name: 'Treasury & Compliance', icon: ShieldCheck },
  ];

  return (
    <div className="w-full bg-[#f4f7f9] min-h-screen p-3 sm:p-5 lg:p-6 font-sans antialiased text-slate-800">
      {/* Header */}
      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4 mb-6 bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-200">
        <div className="w-full xl:w-auto">
          <div className="flex items-center gap-2 text-[10px] sm:text-[11px] font-bold text-[#1a56db] uppercase tracking-wider mb-2">
            <span className="w-2 h-2 rounded-full bg-[#1a56db]"></span> EXECUTIVE CONTROL TOWER <span className="text-slate-300 mx-1">&gt;</span> <span className="text-slate-500 truncate">{tenantName}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">Enterprise Operations &amp; Analytics</h1>
          <p className="text-[11px] sm:text-xs text-slate-500 mt-1 font-medium">Consolidated telemetry across POS, Shift Custody, Multi-Branch Stock, Procurement, Expenses, and KRA Compliance.</p>
        </div>

        <div className="flex flex-col md:flex-row flex-wrap items-stretch md:items-center gap-2.5 w-full xl:w-auto">
          <Link href="/dashboard/pos" className="bg-[#1a56db] hover:bg-[#1e40af] text-white px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold shadow-md shadow-blue-500/20 transition-all flex items-center justify-center gap-1.5 w-full md:w-auto">
            <Receipt className="w-4 h-4" /> Launch POS
          </Link>

          {/* Branch Dropdown (Dynamic from System Branches) */}
          <div className="relative w-full md:w-auto" ref={branchRef}>
            <button onClick={() => setBranchOpen(!branchOpen)} className={`md:min-w-[220px] ${getDropdownBtnClass(branchOpen)}`}>
              <span className="truncate">{selectedBranch}</span>
              <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 ml-2 transition-transform ${branchOpen ? 'rotate-180 text-slate-800' : ''}`} />
            </button>
            {branchOpen && (
              <div className="absolute top-full left-0 mt-1.5 w-full bg-white border border-slate-200 rounded-lg shadow-xl z-50 py-1.5 max-h-60 overflow-y-auto">
                {data.availableBranches.map((opt) => (
                  <button
                    key={opt}
                    onClick={() => {
                      setSelectedBranch(opt);
                      setBranchOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 text-xs transition-colors ${selectedBranch === opt ? 'bg-[#1a56db] text-white font-medium' : 'text-slate-700 hover:bg-slate-50'}`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Channel Dropdown: Over The Counter (OTC) & Delivery */}
          <div className="relative w-full md:w-auto" ref={channelRef}>
            <button onClick={() => setChannelOpen(!channelOpen)} className={`md:min-w-[210px] ${getDropdownBtnClass(channelOpen)}`}>
              <span className="truncate">{selectedChannel}</span>
              <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 ml-2 transition-transform ${channelOpen ? 'rotate-180 text-slate-800' : ''}`} />
            </button>
            {channelOpen && (
              <div className="absolute top-full left-0 mt-1.5 w-full bg-white border border-slate-200 rounded-lg shadow-xl z-50 py-1.5">
                {['All Service Channels', 'Over The Counter (OTC)', 'Delivery'].map((opt) => (
                  <button
                    key={opt}
                    onClick={() => {
                      setSelectedChannel(opt);
                      setChannelOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 text-xs transition-colors ${selectedChannel === opt ? 'bg-[#1a56db] text-white font-medium' : 'text-slate-700 hover:bg-slate-50'}`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Time Filter & Custom Range Picker Dropdown */}
          <div className="relative w-full md:w-auto" ref={timeRef}>
            <button onClick={() => setTimeOpen(!timeOpen)} className={`md:min-w-[140px] ${getDropdownBtnClass(timeOpen)}`}>
              <span>{selectedTime}</span>
              <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 ml-2 transition-transform ${timeOpen ? 'rotate-180 text-slate-800' : ''}`} />
            </button>
            {timeOpen && (
              <div className="absolute top-full right-0 mt-1.5 w-full md:w-[220px] bg-white border border-slate-200 rounded-lg shadow-xl z-50 py-1.5">
                {['Today', 'Yesterday', 'Past 7 Days', 'Past 30 Days', 'Custom Range'].map((opt) => (
                  <button
                    key={opt}
                    onClick={() => {
                      setSelectedTime(opt);
                      if (opt === 'Custom Range') {
                        setShowCustomPicker(true);
                        setTimeOpen(false);
                      } else {
                        setShowCustomPicker(false);
                        setTimeOpen(false);
                      }
                    }}
                    className={`w-full text-left px-3 py-2 text-xs transition-colors ${selectedTime === opt ? 'bg-[#1a56db] text-white font-medium' : 'text-slate-700 hover:bg-slate-50'}`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button onClick={fetchDashboardData} className="w-full md:w-auto p-2.5 bg-white border border-slate-300 rounded-lg text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors shadow-sm flex items-center justify-center">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Custom Range Date Picker Bar */}
      {showCustomPicker && (
        <div className="mb-6 bg-white p-4 rounded-xl border border-blue-200 shadow-sm flex flex-wrap items-center gap-4">
          <div className="text-xs font-bold text-slate-700 uppercase tracking-wide">Custom Date Range:</div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-medium">From:</span>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-blue-100 outline-none" />
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-medium">To:</span>
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold focus:ring-2 focus:ring-blue-100 outline-none" />
          </div>
          <button onClick={() => { if (startDate && endDate) fetchDashboardData(); }} className="bg-[#1a56db] hover:bg-[#1e40af] text-white px-4 py-1.5 rounded-lg text-xs font-bold shadow-sm transition-all">
            Apply Range
          </button>
          <button onClick={() => { setShowCustomPicker(false); setSelectedTime('Today'); }} className="text-xs text-slate-500 hover:text-slate-800 font-medium underline ml-auto">
            Cancel
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 mb-6 overflow-x-auto pb-2 scrollbar-hide">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.name;
          return (
            <button
              key={tab.name}
              onClick={() => setActiveTab(tab.name)}
              className={`px-5 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-2 shadow-sm transition-colors ${
                isActive ? 'bg-[#0f172a] text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? (tab.name === 'Executive Overview' ? 'text-blue-400' : 'text-slate-300') : 'text-slate-400'}`} /> {tab.name}
            </button>
          );
        })}
      </div>

      {/* --- EXECUTIVE OVERVIEW --- */}
      {activeTab === 'Executive Overview' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4 mb-6">
            <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 flex flex-col relative">
              <div className="flex justify-between items-start mb-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Gross Turnover</span>
                <div className="w-7 h-7 rounded-full bg-blue-50 flex items-center justify-center text-blue-600 border border-blue-100"><TrendingUp className="w-3.5 h-3.5" /></div>
              </div>
              <h3 className="text-xl font-black text-slate-900 tracking-tight">KES {loading ? '...' : data.totalSales.toLocaleString()}</h3>
              <p className="text-[10px] font-medium text-slate-500 mt-1">VAT: KES {data.vatAmount.toLocaleString()}</p>
              <div className="mt-4 pt-3 flex justify-between items-center text-[11px] font-medium text-slate-500 border-t border-slate-100">
                <span>Avg Ticket:</span>
                <span className="font-bold text-slate-800">KES {data.transactionCount ? Math.round(data.totalSales / data.transactionCount).toLocaleString() : 0}</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 flex flex-col relative">
              <div className="flex justify-between items-start mb-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Order Volume</span>
                <div className="w-7 h-7 rounded-full bg-orange-50 flex items-center justify-center text-orange-600 border border-orange-100"><Pill className="w-3.5 h-3.5" /></div>
              </div>
              <h3 className="text-xl font-black text-slate-900 tracking-tight">{loading ? '...' : data.transactionCount} Total Orders</h3>
              <p className="text-[10px] font-bold text-orange-600 mt-1">{data.activePrescriptions} In Verification Queue</p>
              <div className="mt-4 pt-3 flex justify-between items-center text-[11px] font-medium text-slate-500 border-t border-slate-100">
                <span>Completed:</span>
                <span className="font-bold text-[#1a56db]">{data.totalPrescriptions}</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 flex flex-col relative">
              <div className="flex justify-between items-start mb-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Active Tills</span>
                <div className="w-7 h-7 rounded-full bg-indigo-50 flex items-center justify-center text-indigo-600 border border-indigo-100"><Scale className="w-3.5 h-3.5" /></div>
              </div>
              <h3 className="text-xl font-black text-[#1a56db] tracking-tight">KES {loading ? '...' : data.openDrawerAmount.toLocaleString()}</h3>
              <p className="text-[10px] font-medium text-slate-500 mt-1">{data.activeTills} Open Shifts</p>
              <div className="mt-4 pt-3 flex justify-between items-center text-[11px] font-medium text-slate-500 border-t border-slate-100">
                <span>Net Drift:</span>
                <span className={`font-bold ${data.netDrift < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                  KES {data.netDrift.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 flex flex-col relative">
              <div className="flex justify-between items-start mb-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Stock Valuation</span>
                <div className="w-7 h-7 rounded-full bg-rose-50 flex items-center justify-center text-rose-600 border border-rose-100"><Box className="w-3.5 h-3.5" /></div>
              </div>
              <h3 className="text-xl font-black text-slate-900 tracking-tight">KES {loading ? '...' : data.stockValuation.toLocaleString()}</h3>
              <p className="text-[10px] font-bold text-rose-600 mt-1">{data.lowStockItems} Low Alerts</p>
              <div className="mt-4 pt-3 flex justify-between items-center text-[11px] font-medium text-slate-500 border-t border-slate-100">
                <span>Expiring Batches:</span>
                <span className="font-bold text-rose-600">{data.expiringBatches}</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 flex flex-col relative">
              <div className="flex justify-between items-start mb-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Tax &amp; Levies</span>
                <div className="w-7 h-7 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600 border border-emerald-100"><Receipt className="w-3.5 h-3.5" /></div>
              </div>
              <h3 className="text-xl font-black text-emerald-600 tracking-tight">KES {loading ? '...' : data.vatAmount.toLocaleString()}</h3>
              <p className="text-[10px] font-medium text-slate-500 mt-1">eTIMS Compliance</p>
              <div className="mt-4 pt-3 flex justify-between items-center text-[11px] font-medium text-slate-500 border-t border-slate-100">
                <span>Invoices Signed:</span>
                <span className="font-bold text-emerald-600">{data.signedInvoicesCount}</span>
              </div>
            </div>

            <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-200 flex flex-col relative">
              <div className="flex justify-between items-start mb-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Patients &amp; CRM</span>
                <div className="w-7 h-7 rounded-full bg-amber-50 flex items-center justify-center text-amber-600 border border-amber-100"><Award className="w-3.5 h-3.5" /></div>
              </div>
              <h3 className="text-xl font-black text-slate-900 tracking-tight">{loading ? '...' : data.enrolledPatients} Enrolled</h3>
              <p className="text-[10px] font-medium text-slate-500 mt-1">Patient Profiles &amp; Insurances</p>
              <div className="mt-4 pt-3 flex justify-between items-center text-[11px] font-medium text-slate-500 border-t border-slate-100">
                <span>Pending Claims:</span>
                <span className="font-bold text-[#1a56db]">{data.pendingClaims}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 mb-6">
            <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-slate-200 p-5 flex flex-col">
              <div className="flex justify-between items-start mb-6">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Revenue &amp; Ticket Velocity</h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">Trading volume and throughput distribution</p>
                </div>
                <Link href="/dashboard/sales" className="text-[11px] font-bold text-[#1a56db] flex items-center gap-1 hover:underline">
                  View Ledger <ArrowRight className="w-3 h-3" />
                </Link>
              </div>

              <div className="flex-1 w-full relative min-h-[300px]">
                {loading ? (
                  <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-400 animate-pulse bg-slate-50 border border-dashed border-slate-200 rounded-xl">Syncing telemetry...</div>
                ) : isGraphEmpty ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-50 border border-dashed border-slate-200 rounded-xl p-6 text-center">
                    <TrendingUp className="w-8 h-8 mb-3 text-slate-300" />
                    <p className="text-xs font-bold text-slate-500">No dispensing activity recorded for this period.</p>
                  </div>
                ) : (
                  <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="w-full h-full overflow-visible">
                    <defs>
                      <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#1a56db" stopOpacity={0.25} />
                        <stop offset="100%" stopColor="#1a56db" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    {gridLines.map((line, i) => (
                      <g key={`grid-${i}`}>
                        <line x1={pad.left} y1={line.y} x2={svgWidth - pad.right} y2={line.y} stroke="#f1f5f9" strokeDasharray="4 4" strokeWidth="2" />
                        <text x={pad.left - 15} y={line.y + 4} textAnchor="end" fill="#94a3b8" fontSize="11" fontWeight="600">
                          {line.val === 0 ? '0' : line.val >= 1000 ? `${(line.val / 1000).toFixed(1)}k` : Math.round(line.val).toLocaleString()}
                        </text>
                      </g>
                    ))}
                    <path d={areaPath} fill="url(#colorSales)" />
                    <path d={linePath} fill="none" stroke="#1a56db" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
                    {points.map((p, i) => (
                      <g key={`point-${i}`}>
                        <circle cx={p.x} cy={p.y} r="6" fill="#ffffff" stroke="#1a56db" strokeWidth="4" />
                        <text x={p.x} y={svgHeight - 10} textAnchor="middle" fill="#94a3b8" fontSize="11" fontWeight="600">
                          {p.label}
                        </text>
                      </g>
                    ))}
                  </svg>
                )}
              </div>
            </div>

            <div className="lg:col-span-1 bg-white rounded-2xl shadow-sm border border-slate-200 p-5 flex flex-col">
              <div className="flex justify-between items-start mb-6">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Channel Distribution</h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">Over The Counter (OTC) vs Delivery</p>
                </div>
              </div>
              <div className="flex-1 w-full relative min-h-[260px] flex flex-col items-center justify-center">
                {donutSegments.length === 0 ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-50 rounded-xl border border-dashed border-slate-200 text-center p-4">
                    <p className="text-xs font-medium text-slate-400">No channel data</p>
                  </div>
                ) : (
                  <>
                    <div className="relative w-40 h-40">
                      <svg viewBox="0 0 100 100" className="w-full h-full transform -rotate-90">
                        <circle cx="50" cy="50" r="40" fill="none" stroke="#f1f5f9" strokeWidth="12" />
                        {donutSegments.map((seg, i) => (
                          <circle key={i} cx="50" cy="50" r="40" fill="none" stroke={seg.color} strokeWidth="12" strokeDasharray={seg.strokeDasharray} strokeDashoffset={seg.strokeDashoffset} />
                        ))}
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">Total</span>
                        <span className="text-[15px] font-black text-slate-900 mt-0.5">KES {data.totalSales.toLocaleString()}</span>
                      </div>
                    </div>
                    <div className="w-full mt-6 space-y-2 px-2 max-h-[80px] overflow-y-auto">
                      {donutSegments.map((seg, i) => (
                        <div key={i} className="flex justify-between items-center text-xs">
                          <span className="flex items-center gap-2 font-semibold text-slate-700">
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: seg.color }}></span> {seg.channel}
                          </span>
                          <span className="font-black text-slate-900">{Math.round(seg.percentage * 100)}%</span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="lg:col-span-1 bg-white rounded-2xl shadow-sm border border-slate-200 p-5 flex flex-col">
              <div className="flex justify-between items-start mb-5">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Top Dispensed Medicines</h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">Ranked by revenue contribution</p>
                </div>
                <Link href="/dashboard/medicines" className="text-[11px] font-bold text-[#1a56db] hover:underline">Ledger &rarr;</Link>
              </div>

              <div className="flex-1 overflow-y-auto max-h-[260px] pr-2 custom-scrollbar">
                {loading ? (
                  <div className="text-center text-slate-400 text-xs animate-pulse py-8">Syncing records...</div>
                ) : data.topSelling.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center p-4 bg-slate-50 border border-dashed border-slate-200 rounded-xl min-h-[200px]">
                    <p className="text-xs font-medium text-slate-400">No sales recorded</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {data.topSelling.map((med, idx) => (
                      <div key={idx} className="flex justify-between items-start pb-3 border-b border-slate-100 last:border-0 last:pb-0">
                        <div className="flex items-start gap-3">
                          <div className="w-5 h-5 rounded bg-[#0f172a] text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">{idx + 1}</div>
                          <div>
                            <h4 className="text-[11px] font-bold text-[#1e293b] leading-tight mb-1">{med.name}</h4>
                            <p className="text-[10px] text-slate-500">{med.sold} units dispensed</p>
                          </div>
                        </div>
                        <span className="text-[11px] font-black text-[#1e293b] shrink-0">KES {Number(med.rev).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="bg-white px-4 sm:px-5 py-4 border-b border-slate-200 flex justify-between items-center">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#1a56db] border border-blue-100 flex items-center justify-center"><Activity className="w-4 h-4" /></div>
                  <div>
                    <h2 className="text-sm font-bold text-[#1e293b]">Dispensary &amp; Patient Command</h2>
                    <p className="text-[11px] text-slate-500 mt-0.5">Walk-in queue, active prescriptions, verification tickets, and dispatch</p>
                  </div>
                </div>
                <Link href="/dashboard/sales" className="text-[11px] font-bold text-[#1a56db] hover:underline whitespace-nowrap ml-2">Orders Ledger &rarr;</Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 bg-white">
                <div className="p-4 sm:p-6">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">WALK-IN PATIENT QUEUE</p>
                  <h3 className="text-xl font-black text-[#1e293b]">{data.transactionCount} Served</h3>
                  <p className="text-[11px] text-orange-600 font-bold mt-1">{selectedTime} Activity</p>
                </div>
                <div className="p-4 sm:p-6">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">PHARMACIST VERIFICATION</p>
                  <h3 className="text-xl font-black text-orange-600">{data.activePrescriptions} Active Tickets</h3>
                  <p className="text-[11px] text-emerald-600 font-bold mt-1">{data.totalPrescriptions} Total Scripts</p>
                </div>
                <div className="p-4 sm:p-6 border-t xl:border-t-0 border-slate-100">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">INSURANCE AUTHORIZATIONS</p>
                  <h3 className="text-xl font-black text-[#1e293b]">{data.pendingClaims} Pending Claims</h3>
                  <p className="text-[11px] text-[#1a56db] font-bold mt-1">{selectedTime} Queue</p>
                </div>
                <div className="p-4 sm:p-6 border-t xl:border-t-0 border-slate-100">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">PATIENTS ENROLLED</p>
                  <h3 className="text-xl font-black text-[#1e293b]">{data.enrolledPatients} New Profiles</h3>
                  <p className="text-[11px] text-slate-500 font-medium mt-1">Scoped to {selectedTime}</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="bg-white px-4 sm:px-5 py-4 border-b border-slate-200 flex justify-between items-center">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center"><Box className="w-4 h-4" /></div>
                  <div>
                    <h2 className="text-sm font-bold text-[#1e293b]">Materials Management &amp; Procure-to-Pay</h2>
                    <p className="text-[11px] text-slate-500 mt-0.5">Inventory levels, reorder par levels, and FEFO expiry watch</p>
                  </div>
                </div>
                <Link href="/dashboard/inventory" className="text-[11px] font-bold text-emerald-600 hover:underline whitespace-nowrap ml-2">Inventory Ledger &rarr;</Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 bg-white">
                <div className="p-4 sm:p-6">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">AUTOMATED STOCK REORDER</p>
                  <h3 className="text-xl font-black text-red-600">{data.lowStockItems} Items Below Par</h3>
                  <p className="text-[11px] text-slate-500 font-medium mt-1">{data.totalStockItems} Total Tracked Batches</p>
                </div>
                <div className="p-4 sm:p-6">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">FEFO BATCHES EXPIRING</p>
                  <h3 className="text-xl font-black text-amber-600">{data.expiringBatches} Batches ≤30 Days</h3>
                  <p className="text-[11px] text-slate-500 font-medium mt-1">Active Stock Only</p>
                </div>
                <div className="p-4 sm:p-6 border-t xl:border-t-0 border-slate-100">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">STOCK VALUATION</p>
                  <h3 className="text-xl font-black text-[#1e293b]">KES {data.stockValuation.toLocaleString()}</h3>
                  <p className="text-[11px] text-emerald-600 font-bold mt-1">At Purchase Cost</p>
                </div>
                <div className="p-4 sm:p-6 border-t xl:border-t-0 border-slate-100">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">BRANCH SCOPE</p>
                  <h3 className="text-xl font-black text-[#1e293b] truncate">{selectedBranch}</h3>
                  <p className="text-[11px] text-slate-500 font-medium mt-1">Tenant-Isolated Stock</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="bg-white px-4 sm:px-5 py-4 border-b border-slate-200 flex justify-between items-center">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center"><Wallet className="w-4 h-4" /></div>
                  <div>
                    <h2 className="text-sm font-bold text-[#1e293b]">Treasury, Cash Custody &amp; Governance</h2>
                    <p className="text-[11px] text-slate-500 mt-0.5">Cash drawer sessions, Z-report reconciliation, and KRA eTIMS</p>
                  </div>
                </div>
                <Link href="/dashboard/payments/z-report" className="text-[11px] font-bold text-indigo-600 hover:underline whitespace-nowrap ml-2">EOD Z-Report Cockpit &rarr;</Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 bg-white">
                <div className="p-4 sm:p-6">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">ACTIVE CASH TILL REGISTERS</p>
                  <h3 className="text-xl font-black text-[#1e293b]">{data.activeTills} Open Registers</h3>
                  <p className="text-[11px] text-emerald-600 font-bold mt-1">Expected: KES {data.openDrawerAmount.toLocaleString()}</p>
                </div>
                <div className="p-4 sm:p-6">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">NET TILL VARIANCE</p>
                  <h3 className={`text-xl font-black ${data.netDrift < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                    KES {data.netDrift.toLocaleString()}
                  </h3>
                  <p className="text-[11px] text-slate-500 font-medium mt-1">Scoped to {selectedTime}</p>
                </div>
                <div className="p-4 sm:p-6 border-t xl:border-t-0 border-slate-100">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">TAX COLLECTED (VAT)</p>
                  <h3 className="text-xl font-black text-emerald-600">KES {data.vatAmount.toLocaleString()}</h3>
                  <p className="text-[11px] text-slate-500 font-medium mt-1">Period Fiscal Total</p>
                </div>
                <div className="p-4 sm:p-6 border-t xl:border-t-0 border-slate-100">
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">KRA ETIMS INVOICES</p>
                  <h3 className="text-xl font-black text-[#1e293b]">{data.signedInvoicesCount} Invoices Signed</h3>
                  <p className="text-[11px] text-amber-600 font-bold mt-1">{selectedTime} Telemetry</p>
                </div>
              </div>

              <div className="border-t border-slate-200">
                <div className="px-4 sm:px-5 py-3 border-b border-slate-100 flex items-center gap-2 text-[10px] font-bold text-[#1e293b] uppercase tracking-wider bg-white">
                  <Activity className="w-3.5 h-3.5 text-[#1a56db]" /> LIVE GOVERNANCE &amp; CUSTODY AUDIT TRAIL
                </div>
                <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 bg-white">
                  {data.auditTrail.length === 0 ? (
                    <div className="col-span-1 md:col-span-2 xl:col-span-4 text-[11px] text-slate-400 font-medium py-2">No auditable transactions recorded for this period.</div>
                  ) : (
                    data.auditTrail.map((log, i) => (
                      <div key={i} className="bg-white border border-slate-200 rounded-lg p-3 flex justify-between items-center shadow-sm">
                        <div>
                          <h4 className="text-[10px] font-bold text-slate-900 uppercase">{log.event}</h4>
                          <p className="text-[10px] text-slate-500 mt-0.5">{log.user}</p>
                        </div>
                        <span className="text-[10px] text-slate-400 font-medium">{log.timestamp}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* --- OTHER TABS --- */}
      {activeTab === 'Pharmacy & Clinical' && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8 min-h-[400px]">
          <h2 className="text-lg font-black text-slate-900 mb-4">Pharmacy &amp; Clinical Operations</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-5 border border-slate-200 rounded-xl bg-slate-50">
              <h4 className="text-xs font-bold text-slate-700 uppercase mb-1">Active Prescriptions</h4>
              <p className="text-2xl font-black text-[#1a56db]">{data.activePrescriptions}</p>
            </div>
            <div className="p-5 border border-slate-200 rounded-xl bg-slate-50">
              <h4 className="text-xs font-bold text-slate-700 uppercase mb-1">Total Prescriptions</h4>
              <p className="text-2xl font-black text-slate-900">{data.totalPrescriptions}</p>
            </div>
            <div className="p-5 border border-slate-200 rounded-xl bg-slate-50">
              <h4 className="text-xs font-bold text-slate-700 uppercase mb-1">Enrolled Patients</h4>
              <p className="text-2xl font-black text-emerald-600">{data.enrolledPatients}</p>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'Inventory & Procurement' && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8 min-h-[400px]">
          <h2 className="text-lg font-black text-slate-900 mb-4">Inventory &amp; Procurement Operations</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-5 border border-slate-200 rounded-xl bg-slate-50">
              <h4 className="text-xs font-bold text-slate-700 uppercase mb-1">Total Stock Batches</h4>
              <p className="text-2xl font-black text-slate-900">{data.totalStockItems}</p>
            </div>
            <div className="p-5 border border-slate-200 rounded-xl bg-slate-50">
              <h4 className="text-xs font-bold text-slate-700 uppercase mb-1">Low Stock Alerts</h4>
              <p className="text-2xl font-black text-red-600">{data.lowStockItems}</p>
            </div>
            <div className="p-5 border border-slate-200 rounded-xl bg-slate-50">
              <h4 className="text-xs font-bold text-slate-700 uppercase mb-1">Expiring Batches</h4>
              <p className="text-2xl font-black text-amber-600">{data.expiringBatches}</p>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'Treasury & Compliance' && (
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-8 min-h-[400px]">
          <h2 className="text-lg font-black text-slate-900 mb-4">Treasury &amp; Compliance Operations</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-5 border border-slate-200 rounded-xl bg-slate-50">
              <h4 className="text-xs font-bold text-slate-700 uppercase mb-1">Active Tills / Shifts</h4>
              <p className="text-2xl font-black text-[#1a56db]">{data.activeTills}</p>
            </div>
            <div className="p-5 border border-slate-200 rounded-xl bg-slate-50">
              <h4 className="text-xs font-bold text-slate-700 uppercase mb-1">Expected Drawer Total</h4>
              <p className="text-2xl font-black text-slate-900">KES {data.openDrawerAmount.toLocaleString()}</p>
            </div>
            <div className="p-5 border border-slate-200 rounded-xl bg-slate-50">
              <h4 className="text-xs font-bold text-slate-700 uppercase mb-1">Tax Collected (VAT)</h4>
              <p className="text-2xl font-black text-emerald-600">KES {data.vatAmount.toLocaleString()}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}