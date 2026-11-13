'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { RefreshCw, TrendingUp, Receipt, Pill, Package, Wallet, ArrowRight, ChevronDown, Wrench, Box, ShieldCheck } from 'lucide-react';
import { apiClient } from '@/lib/apiClient'; // Uses your secure client!

interface DashboardData {
  totalSales: number;
  prevTotalSales: number;
  transactionCount: number;
  activePrescriptions: number;
  totalPrescriptions: number;
  lowStockItems: number;
  totalStockItems: number;
  recentTransactions: any[];
  trendData: any[];
  stockAlerts: any[];
  topSelling: any[];
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData>({
    totalSales: 0, prevTotalSales: 0, transactionCount: 0,
    activePrescriptions: 0, totalPrescriptions: 0,
    lowStockItems: 0, totalStockItems: 0,
    recentTransactions: [], trendData: [], stockAlerts: [], topSelling: []
  });
  
  const [loading, setLoading] = useState(true);
  const [timeRange, setTimeRange] = useState('7D');
  const [tenantName, setTenantName] = useState('Enterprise Pharmacy');

  useEffect(() => {
    const userStr = typeof window !== 'undefined' ? localStorage.getItem('smartcare_user') : null;
    if (userStr) {
      try { 
        const parsed = JSON.parse(userStr);
        setTenantName(parsed.pharmacyName || parsed.tenantName || 'Enterprise Pharmacy');
      } catch (e) {}
    }
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      // SECURE API CALL: No x-tenant-id header injected. Handled by backend JWT.
      const res = await apiClient(`/api/dashboard/kpis?range=${timeRange}`);
      if (res) setData(res);
    } catch (error) {
      console.error('Failed to fetch telemetry', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [timeRange]);

  const maxSales = Math.max(...(data.trendData?.map(d => Number(d.sales) || 0) || []), 100); 

  const generateLinePath = () => {
    if (!data.trendData || data.trendData.length <= 1) return '';
    const points = data.trendData.map((item, index) => {
      const x = (index / (data.trendData.length - 1)) * 100;
      const y = 100 - ((Number(item.sales) / maxSales) * 100);
      return `${x},${y}`;
    });
    return `M${points.join(' L')}`;
  };

  return (
    <div className="w-full bg-[#f4f7f9] min-h-screen p-3 sm:p-5 lg:p-6 font-sans antialiased text-slate-800">
      
      {/* Header aligned with Enterprise Operations UI */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 mb-5 bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-200">
        <div>
          <div className="flex items-center gap-2 text-[10px] sm:text-xs font-bold text-[#1a56db] uppercase tracking-wider mb-1.5">
            <span className="w-2 h-2 rounded-full bg-[#1a56db]"></span> EXECUTIVE CONTROL TOWER <span className="text-slate-400 mx-1">&gt;</span> <span className="text-slate-600 truncate">{tenantName}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">Enterprise Operations & Analytics</h1>
          <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5 font-medium leading-relaxed">Consolidated telemetry across Point of Sale, Pharmacy Dispensing, Multi-Branch Stock, Procurement, and Tax Compliance.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto justify-start md:justify-end">
          <Link href="/dashboard/pos" className="bg-[#1a56db] hover:bg-[#1e40af] text-white px-4 py-2 rounded-xl text-xs sm:text-sm font-bold shadow-md shadow-blue-500/10 transition-all flex items-center gap-1.5">
            <Receipt className="w-3.5 h-3.5" /> Launch POS
          </Link>
          <div className="flex items-center gap-1.5 bg-white px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm font-bold text-slate-700 cursor-pointer hover:bg-slate-50">
            All Branch Locations <ChevronDown className="w-3.5 h-3.5 text-slate-400 ml-1" />
          </div>
          <select value={timeRange} onChange={(e) => setTimeRange(e.target.value)} className="bg-white px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm font-bold text-slate-700 outline-none cursor-pointer hover:bg-slate-50">
            <option value="7D">Today / 7 Days</option>
            <option value="30D">Last 30 Days</option>
            <option value="12M">This Year</option>
          </select>
          <button onClick={fetchDashboardData} className="p-2 bg-white border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 transition-colors">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex gap-2 mb-5 overflow-x-auto pb-1.5 scrollbar-hide">
        <button className="bg-[#0f172a] text-white px-4 py-2 rounded-full text-[11px] sm:text-xs font-bold whitespace-nowrap flex items-center gap-1.5 shadow-sm">
          <TrendingUp className="w-3.5 h-3.5" /> Executive Overview
        </button>
        <button className="bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 px-4 py-2 rounded-full text-[11px] sm:text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition-colors">
          <Pill className="w-3.5 h-3.5" /> Clinical & Rx
        </button>
        <button className="bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 px-4 py-2 rounded-full text-[11px] sm:text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition-colors">
          <Package className="w-3.5 h-3.5" /> Inventory & Procurement
        </button>
        <button className="bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 px-4 py-2 rounded-full text-[11px] sm:text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition-colors">
          <ShieldCheck className="w-3.5 h-3.5" /> Treasury & Compliance
        </button>
      </div>

      {/* 5-Column KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4 mb-5">
        
        <div className="bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-200 flex flex-col relative overflow-hidden group">
          <div className="flex justify-between items-start mb-3">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Gross Turnover</span>
            <div className="w-6 h-6 rounded-full bg-blue-50 flex items-center justify-center text-blue-600"><TrendingUp className="w-3 h-3" /></div>
          </div>
          <h3 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">KES {loading ? '...' : data.totalSales.toLocaleString()}</h3>
          <div className="mt-auto pt-3 flex justify-between items-center text-[11px] font-medium text-slate-500 border-t border-slate-100/60">
            <span>Avg Ticket:</span>
            <span className="font-bold text-slate-800">KES {data.transactionCount ? Math.round(data.totalSales / data.transactionCount).toLocaleString() : 0}</span>
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-200 flex flex-col relative overflow-hidden">
          <div className="flex justify-between items-start mb-3">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Tax & Levies</span>
            <div className="w-6 h-6 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600"><Receipt className="w-3 h-3" /></div>
          </div>
          <h3 className="text-lg sm:text-xl font-black text-emerald-600 tracking-tight">KES {loading ? '...' : (data.totalSales * 0.16).toLocaleString()}</h3>
          <div className="mt-auto pt-3 flex justify-between items-center text-[11px] font-medium text-slate-500 border-t border-slate-100/60">
            <span>eTIMS Signed:</span>
            <span className="font-bold text-emerald-600">{data.transactionCount}</span>
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-200 flex flex-col relative overflow-hidden">
          <div className="flex justify-between items-start mb-3">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Prescription Volume</span>
            <div className="w-6 h-6 rounded-full bg-orange-50 flex items-center justify-center text-orange-600"><Pill className="w-3 h-3" /></div>
          </div>
          <h3 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">{loading ? '...' : data.totalPrescriptions} Total Orders</h3>
          <p className="text-[10px] font-bold text-orange-600 mt-0.5">{data.activePrescriptions} Pending Verification</p>
          <div className="mt-auto pt-3 flex justify-between items-center text-[11px] font-medium text-slate-500 border-t border-slate-100/60">
            <span>Completed:</span>
            <span className="font-bold text-slate-800">{data.totalPrescriptions - data.activePrescriptions}</span>
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-200 flex flex-col relative overflow-hidden">
          <div className="flex justify-between items-start mb-3">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Stock Valuation</span>
            <div className="w-6 h-6 rounded-full bg-pink-50 flex items-center justify-center text-pink-600"><Package className="w-3 h-3" /></div>
          </div>
          <h3 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">{loading ? '...' : data.totalStockItems} SKUs</h3>
          <p className="text-[10px] font-bold text-red-500 mt-0.5">{data.lowStockItems} Low / Expiring</p>
          <div className="mt-auto pt-3 flex justify-between items-center text-[11px] font-medium text-slate-500 border-t border-slate-100/60">
            <span>Expiring Batches:</span>
            <span className="font-bold text-red-500">{data.lowStockItems}</span>
          </div>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-slate-200 flex flex-col relative overflow-hidden">
          <div className="flex justify-between items-start mb-3">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider">Accounts Payable</span>
            <div className="w-6 h-6 rounded-full bg-teal-50 flex items-center justify-center text-teal-600"><Wallet className="w-3 h-3" /></div>
          </div>
          <h3 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">KES 0</h3>
          <p className="text-[10px] font-medium text-slate-500 mt-0.5">0 Unpaid Vendor Bills</p>
          <div className="mt-auto pt-3 flex justify-between items-center text-[11px] font-medium text-slate-500 border-t border-slate-100/60">
            <span>Open POs:</span>
            <span className="font-bold text-slate-800">0</span>
          </div>
        </div>

      </div>

      {/* Middle Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5 mb-5">
        
        <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-slate-200 p-4 sm:p-5 flex flex-col">
          <div className="flex justify-between items-start mb-4">
            <div>
              <h2 className="text-xs sm:text-sm font-bold text-slate-900">Hourly Revenue & Ticket Velocity</h2>
              <p className="text-[10px] sm:text-[11px] text-slate-500 mt-0.5">Trading volume and throughput distribution</p>
            </div>
            <Link href="/dashboard/payments" className="text-[11px] sm:text-xs font-bold text-[#1a56db] flex items-center gap-1 hover:underline">View Ledger <ArrowRight className="w-3 h-3" /></Link>
          </div>
          
          <div className="flex-1 w-full relative min-h-[180px] sm:min-h-[220px] bg-slate-50/50 rounded-xl border border-slate-100 p-3">
            {loading ? (
              <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-400 animate-pulse">Syncing telemetry...</div>
            ) : data.trendData.length <= 1 ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-xs text-slate-400 font-medium">
                <TrendingUp className="w-7 h-7 mb-2 opacity-20" />
                No sales recorded for this timeframe
              </div>
            ) : (
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full p-4 overflow-visible">
                <path d={generateLinePath()} fill="none" stroke="#1a56db" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </div>
        </div>

        <div className="lg:col-span-1 bg-white rounded-2xl shadow-sm border border-slate-200 p-4 sm:p-5 flex flex-col">
          <div className="flex justify-between items-start mb-4">
            <div>
              <h2 className="text-xs sm:text-sm font-bold text-slate-900">Top Dispensed Products</h2>
              <p className="text-[10px] sm:text-[11px] text-slate-500 mt-0.5">Ranked by revenue contribution</p>
            </div>
            <Link href="/dashboard/inventory" className="text-[11px] sm:text-xs font-bold text-[#1a56db] hover:underline">Menu &rarr;</Link>
          </div>
          
          <div className="flex-1 overflow-y-auto max-h-[220px] sm:max-h-[240px] pr-1">
            {loading ? (
              <div className="text-center text-slate-400 text-xs animate-pulse py-8">Syncing products...</div>
            ) : data.topSelling.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-slate-400 bg-slate-50/50 border border-slate-100 rounded-xl min-h-[180px]">
                No sales recorded
              </div>
            ) : (
              <div className="space-y-3">
                {data.topSelling.map((med, idx) => (
                  <div key={idx} className="flex justify-between items-center pb-2.5 border-b border-slate-100 last:border-0 last:pb-0">
                    <div>
                      <h4 className="text-[11px] sm:text-xs font-bold text-slate-900 truncate max-w-[140px] sm:max-w-[160px]">{med.name}</h4>
                      <p className="text-[10px] text-slate-500">{med.sold} units dispensed</p>
                    </div>
                    <span className="text-[11px] sm:text-xs font-black text-slate-700">KES {Number(med.rev).toLocaleString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

      </div>

      {/* Control Centers - Bottom Section */}
      <div className="space-y-4">
        
        {/* FOH Command */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="bg-slate-50/80 px-4 sm:px-6 py-3.5 border-b border-slate-200 flex justify-between items-center">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-blue-100 text-blue-600 flex items-center justify-center"><Wrench className="w-3.5 h-3.5" /></div>
              <div>
                <h2 className="text-xs sm:text-sm font-bold text-slate-900">Front-of-House & Clinical Command</h2>
                <p className="text-[10px] text-slate-500">Live floor seating, order pipeline, Rx verification, and dispatch tracking</p>
              </div>
            </div>
            <Link href="/dashboard/pos" className="text-[11px] sm:text-xs font-bold text-[#1a56db] hover:underline">Orders Ledger &rarr;</Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-slate-100">
            <div className="p-4 sm:p-5">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Checkout Terminals</p>
              <h3 className="text-sm sm:text-base font-black text-slate-900">1 Active / 1 Free</h3>
              <p className="text-[11px] text-emerald-600 font-bold mt-0.5">Terminal 1 Online</p>
            </div>
            <div className="p-4 sm:p-5">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Pharmacist Console</p>
              <h3 className="text-sm sm:text-base font-black text-orange-600">{data.activePrescriptions} Pending Verifications</h3>
              <p className="text-[11px] text-emerald-600 font-bold mt-0.5">{data.totalPrescriptions - data.activePrescriptions} Completed Today</p>
            </div>
            <div className="p-4 sm:p-5">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Walk-in Queue</p>
              <h3 className="text-sm sm:text-base font-black text-[#1a56db]">{data.transactionCount} Patients Served</h3>
              <p className="text-[11px] text-slate-500 font-medium mt-0.5">Today's Throughput</p>
            </div>
            <div className="p-4 sm:p-5">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">3PL Dispatch & Deliveries</p>
              <h3 className="text-sm sm:text-base font-black text-slate-900">0 Couriers En Route</h3>
              <p className="text-[11px] text-slate-500 font-medium mt-0.5">Glovo, Bolt & Private Fleet</p>
            </div>
          </div>
        </div>

        {/* Materials Command */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="bg-slate-50/80 px-4 sm:px-6 py-3.5 border-b border-slate-200 flex justify-between items-center">
            <div className="flex items-center gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-600 flex items-center justify-center"><Box className="w-3.5 h-3.5" /></div>
              <div>
                <h2 className="text-xs sm:text-sm font-bold text-slate-900">Materials Management & Procure-to-Pay</h2>
                <p className="text-[10px] text-slate-500">Inventory levels, reorder par levels, inter-branch consignments, and vendor POs</p>
              </div>
            </div>
            <Link href="/dashboard/inventory" className="text-[11px] sm:text-xs font-bold text-emerald-600 hover:underline">Inventory Ledger &rarr;</Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-slate-100">
            <div className="p-4 sm:p-5">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Automated Stock Reorder</p>
              <h3 className="text-sm sm:text-base font-black text-red-600">{data.lowStockItems} Items Below Par</h3>
              <p className="text-[11px] text-slate-500 font-medium mt-0.5">{data.totalStockItems} Total Tracked SKUs</p>
            </div>
            <div className="p-4 sm:p-5">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">FIFO Batches & Waste</p>
              <h3 className="text-sm sm:text-base font-black text-amber-600">0 Batches Expiring</h3>
              <p className="text-[11px] text-slate-500 font-medium mt-0.5">Waste: KES 0</p>
            </div>
            <div className="p-4 sm:p-5">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Purchase Requisitions</p>
              <h3 className="text-sm sm:text-base font-black text-slate-900">0 Pending Approvals</h3>
              <p className="text-[11px] text-emerald-600 font-bold mt-0.5">0 Open Committed POs</p>
            </div>
            <div className="p-4 sm:p-5">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Inter-Branch Consignments</p>
              <h3 className="text-sm sm:text-base font-black text-slate-900">0 In-Transit Transfers</h3>
              <p className="text-[11px] text-slate-500 font-medium mt-0.5">0 Open Stock Audits</p>
            </div>
          </div>
        </div>

      </div>

    </div>
  );
}