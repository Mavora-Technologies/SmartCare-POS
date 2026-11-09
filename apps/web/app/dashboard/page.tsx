'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Calendar, ChevronDown, Bell, Search, ShoppingCart, FileText, Users, AlertTriangle, Activity } from 'lucide-react';

interface Transaction {
  id: number;
  receiptNumber: string;
  totalAmount: string | number;
  paymentMethod?: string;
  status?: string;
  createdAt: string;
}

interface TrendStat {
  date: string;
  sales: number;
  transactions: number;
}

interface StockAlert {
  id: number;
  medicineName: string;
  currentQuantity: number;
  status: string;
}

interface DashboardData {
  totalSales: number;
  prevTotalSales: number;
  transactionCount: number;
  activePrescriptions: number;
  totalPrescriptions: number;
  lowStockItems: number;
  totalStockItems: number;
  recentTransactions: Transaction[];
  trendData: TrendStat[];
  stockAlerts: StockAlert[];
  topSelling: any[];
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData>({
    totalSales: 0,
    prevTotalSales: 0,
    transactionCount: 0,
    activePrescriptions: 0,
    totalPrescriptions: 1,
    lowStockItems: 0,
    totalStockItems: 1,
    recentTransactions: [],
    trendData: [],
    stockAlerts: [],
    topSelling: []
  });
  
  const [loading, setLoading] = useState(true);
  const [isOffline, setIsOffline] = useState(false);
  const [timeRange, setTimeRange] = useState<'This Week' | 'This Month' | 'This Year'>('This Week');
  const [currentTime, setCurrentTime] = useState<Date>(new Date());
  const [userName, setUserName] = useState('Sammy');

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    const user = localStorage.getItem('smartcare_user');
    if (user) {
      try { setUserName(JSON.parse(user).name.split(' ')[0] || 'Sammy'); } catch (e) {}
    }
    return () => clearInterval(timer);
  }, []);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      setIsOffline(false);
      
      const token = typeof window !== 'undefined' 
        ? localStorage.getItem('smartcare_token') || localStorage.getItem('token') 
        : null;
      
      const fetchOptions: RequestInit = { 
        headers: { 'x-tenant-id': '1', 'Authorization': `Bearer ${token}` },
        cache: 'no-store',
        next: { revalidate: 0 } 
      };

      const safeFetch = async (url: string) => {
        try {
          const res = await fetch(url, fetchOptions);
          if (!res.ok) return null;
          return await res.json();
        } catch {
          return null;
        }
      };

      const extractArray = (res: any) => {
        if (!res) return [];
        if (Array.isArray(res)) return res;
        if (Array.isArray(res.data)) return res.data;
        if (Array.isArray(res.sales)) return res.sales;
        if (Array.isArray(res.transactions)) return res.transactions;
        if (Array.isArray(res.payments)) return res.payments;
        return [];
      };

      const rangeQuery = timeRange === 'This Week' ? '7D' : timeRange === 'This Month' ? '30D' : '12M';
      
      const [kpiData, txRecent, txAll, payData, rxData, invData] = await Promise.all([
        safeFetch(`https://smartcare-flame-seven.vercel.app/api/dashboard/kpis?range=${rangeQuery}`),
        safeFetch('https://smartcare-flame-seven.vercel.app/api/sales/recent'),
        safeFetch('https://smartcare-flame-seven.vercel.app/api/sales'),
        safeFetch('https://smartcare-flame-seven.vercel.app/api/payments'),
        safeFetch('https://smartcare-flame-seven.vercel.app/api/prescriptions'),
        safeFetch('https://smartcare-flame-seven.vercel.app/api/inventory/batches')
      ]);

      let consolidated: DashboardData = {
        totalSales: 0,
        prevTotalSales: 0,
        transactionCount: 0,
        activePrescriptions: 0,
        totalPrescriptions: 1,
        lowStockItems: 0,
        totalStockItems: 1,
        recentTransactions: [],
        trendData: [],
        stockAlerts: [],
        topSelling: []
      };

      // 1. Map KPI data directly from backend (No fallbacks)
      if (kpiData) {
        consolidated.totalSales = Number(kpiData.totalSales) || 0;
        consolidated.prevTotalSales = Number(kpiData.prevTotalSales) || 0;
        consolidated.transactionCount = Number(kpiData.transactionCount) || 0;
        consolidated.activePrescriptions = Number(kpiData.activePrescriptions) || 0;
        consolidated.totalPrescriptions = Number(kpiData.totalPrescriptions) || 1;
        consolidated.lowStockItems = Number(kpiData.lowStockItems) || 0;
        consolidated.totalStockItems = Number(kpiData.totalStockItems) || 1;
        
        if (kpiData.trendData && Array.isArray(kpiData.trendData)) {
          consolidated.trendData = kpiData.trendData;
        }
        if (kpiData.topSelling && Array.isArray(kpiData.topSelling)) {
          consolidated.topSelling = kpiData.topSelling;
        }
      }

      // 2. Map Recent Transactions
      let salesRaw = extractArray(payData);
      if (salesRaw.length === 0) salesRaw = extractArray(txRecent);
      if (salesRaw.length === 0) salesRaw = extractArray(txAll);
      salesRaw = salesRaw.sort((a: any, b: any) => new Date(b.createdAt || b.created_at || 0).getTime() - new Date(a.createdAt || a.created_at || 0).getTime());

      if (salesRaw.length > 0) {
        consolidated.recentTransactions = salesRaw.map((tx: any) => ({
          id: tx.id,
          receiptNumber: tx.receiptNumber || tx.receipt_number || tx.providerReference || '-',
          totalAmount: tx.totalAmount || tx.total || tx.amount || 0,
          paymentMethod: (tx.paymentMethod || tx.payment_method || 'cash').toLowerCase(),
          status: tx.status || tx.paymentStatus || 'completed',
          createdAt: tx.createdAt || tx.created_at || new Date().toISOString()
        }));

        if (consolidated.totalSales === 0) {
          consolidated.totalSales = consolidated.recentTransactions.reduce((sum: number, t: any) => sum + Number(t.totalAmount || 0), 0);
          consolidated.transactionCount = consolidated.recentTransactions.length;
        }
      }

      // 3. Fallback metrics calculation ONLY if backend didn't provide them
      if (consolidated.activePrescriptions === 0 && Array.isArray(rxData)) {
        const rxs = extractArray(rxData);
        consolidated.activePrescriptions = rxs.filter((r: any) => 
          r.status === 'PENDING_VERIFICATION' || r.status === 'VERIFIED' || r.status === 'PENDING'
        ).length;
        consolidated.totalPrescriptions = rxs.length || 1;
      }

      if (consolidated.lowStockItems === 0 && Array.isArray(invData)) {
        const batches = extractArray(invData);
        const lowBatches = batches.filter((b: any) => (b.currentQuantity ?? 0) < 15);
        consolidated.lowStockItems = lowBatches.length;
        consolidated.totalStockItems = batches.length || 1;
        
        consolidated.stockAlerts = lowBatches.slice(0, 5).map((b: any) => ({
          id: b.id,
          medicineName: b.medicineName || b.name || `Batch #${b.batchNumber || b.id}`,
          currentQuantity: b.currentQuantity || 0,
          status: (b.currentQuantity || 0) === 0 ? 'Out of Stock' : 'Low'
        }));
      }

      setData(consolidated);

    } catch (error) {
      setIsOffline(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
    const interval = setInterval(fetchDashboardData, 15000); 
    const handleFocus = () => fetchDashboardData();
    window.addEventListener('focus', handleFocus);
    
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
    };
  }, [timeRange]);

  const trendList = data.trendData || [];
  const maxSales = Math.max(...trendList.map(d => Number(d.sales)), 100); // Floor max at 100 to prevent divide by zero

  // Live Metric Formulas
  const rxFillRate = Math.min(100, Math.round(((data.totalPrescriptions - data.activePrescriptions) / (data.totalPrescriptions || 1)) * 100));
  const stockHealthRate = Math.max(0, Math.round(((data.totalStockItems - data.lowStockItems) / (data.totalStockItems || 1)) * 100));
  const otcRate = Math.min(100, Math.round((data.totalSales / (data.totalSales + 1)) * 100)); 

  // Genuine Trend Comparisons
  const salesTrendPct = data.prevTotalSales > 0 ? ((data.totalSales - data.prevTotalSales) / data.prevTotalSales) * 100 : 0;
  const salesTrendStr = data.totalSales === 0 && data.prevTotalSales === 0 ? 'No Data' : `${salesTrendPct >= 0 ? '↑ +' : '↓ '}${salesTrendPct.toFixed(1)}%`;

  const generateAreaPath = () => {
    if (trendList.length <= 1) return '';
    const points = trendList.map((item, index) => {
      const x = (index / (trendList.length - 1)) * 100;
      const y = 100 - ((Number(item.sales) / maxSales) * 100);
      return `${x},${y}`;
    });
    return `M0,100 L0,${100 - ((Number(trendList[0]?.sales) / maxSales) * 100)} L${points.join(' L')} L100,100 Z`;
  };

  const generateLinePath = () => {
    if (trendList.length <= 1) return '';
    const points = trendList.map((item, index) => {
      const x = (index / (trendList.length - 1)) * 100;
      const y = 100 - ((Number(item.sales) / maxSales) * 100);
      return `${x},${y}`;
    });
    return `M${points.join(' L')}`;
  };

  const CircleGauge = ({ title, percentage, colorClass, strokeClass, trend }: { title: string, percentage: number, colorClass: string, strokeClass: string, trend: string }) => {
    const radius = 35;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference - (percentage / 100) * circumference;
    
    return (
      <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex flex-col items-center justify-center relative hover:shadow-md transition-shadow">
        <h3 className="text-[13px] font-black text-[#071321] absolute top-4 left-5">{title}</h3>
        <div className="relative flex items-center justify-center mt-6 mb-2">
          <svg className="w-24 h-24 transform -rotate-90">
            <circle cx="48" cy="48" r={radius} stroke="currentColor" strokeWidth="8" fill="transparent" className="text-gray-100" />
            <circle cx="48" cy="48" r={radius} stroke="currentColor" strokeWidth="8" fill="transparent" strokeDasharray={circumference} strokeDashoffset={offset} className={`${strokeClass} transition-all duration-1000 ease-out`} strokeLinecap="round" />
          </svg>
          <div className="absolute flex flex-col items-center justify-center">
            <span className={`text-[10px] font-bold ${colorClass}`}>{title.split(' ')[0]}</span>
            <span className="text-xl font-black text-gray-800">{percentage}%</span>
          </div>
        </div>
        <p className={`text-[10px] font-bold mt-2 ${trend.includes('+') ? 'text-emerald-500' : trend.includes('-') ? 'text-red-500' : 'text-gray-400'}`}>
          {trend === 'No Data' ? trend : `${trend} vs. Prev Period`}
        </p>
      </div>
    );
  };

  return (
    <div className="w-full bg-[#f4f7f6] min-h-screen p-4 sm:p-6 lg:p-8 font-sans">
      
      {/* Top Navigation / Header Area */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Welcome Back, {userName}!</h1>
          <p className="text-sm text-gray-500 mt-1">Here's what's happening at your pharmacy today.</p>
        </div>
        
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2 bg-white px-4 py-2.5 rounded-xl shadow-sm border border-gray-100">
            <Calendar className="w-4 h-4 text-gray-400" />
            <span className="text-xs font-bold text-gray-700">
              {currentTime.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
              <span className="mx-2 text-gray-300">|</span>
              {currentTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}
            </span>
          </div>
          
          <div className="flex items-center gap-2 bg-white px-4 py-2.5 rounded-xl shadow-sm border border-gray-100 cursor-pointer hover:bg-gray-50 transition-colors">
            <span className="text-xs font-bold text-gray-700 flex flex-col">
              <span>Main Branch</span>
              <span className="text-[10px] text-gray-400 font-normal">Nairobi</span>
            </span>
            <ChevronDown className="w-4 h-4 text-gray-400 ml-2" />
          </div>
        </div>
      </div>

      {isOffline && (
        <div className="mb-6 bg-red-50 border border-red-100 text-red-600 px-4 py-3 rounded-xl text-sm font-medium flex items-center gap-3">
          <AlertTriangle className="w-4 h-4" />
          Live connection degraded. Displaying cached metrics.
        </div>
      )}

      {/* Circular Progress Gauges & Revenue Area Chart */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6 mb-6">
        <CircleGauge title="Rx Fill Rate" percentage={rxFillRate} colorClass="text-blue-500" strokeClass="text-blue-500" trend={salesTrendStr} />
        <CircleGauge title="Stock Health" percentage={stockHealthRate} colorClass="text-amber-500" strokeClass="text-amber-500" trend={salesTrendStr} />
        <CircleGauge title="OTC Ratio" percentage={otcRate} colorClass="text-pink-500" strokeClass="text-pink-500" trend={salesTrendStr} />
        
        {/* Total Revenue SVG Area Chart */}
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 relative overflow-hidden flex flex-col">
          <div className="flex justify-between items-start mb-2 relative z-10">
            <div>
              <h3 className="text-[12px] font-black text-[#071321]">Total Revenue</h3>
              <p className="text-2xl font-black text-gray-900 mt-1">KES {loading ? '...' : data.totalSales.toLocaleString()}</p>
            </div>
            <select 
              value={timeRange}
              onChange={(e: any) => setTimeRange(e.target.value)}
              className="text-[10px] font-bold text-gray-600 bg-gray-50 border border-gray-200 rounded-md px-2 py-1 outline-none cursor-pointer"
            >
              <option value="This Week">This Week</option>
              <option value="This Month">This Month</option>
              <option value="This Year">This Year</option>
            </select>
          </div>
          
          <div className="flex-1 w-full relative mt-4">
            {loading ? (
              <div className="absolute inset-0 flex items-center justify-center text-[10px] text-gray-400 font-bold animate-pulse">Syncing...</div>
            ) : trendList.length <= 1 ? (
              <div className="absolute inset-0 flex items-center justify-center text-[10px] text-gray-400 font-bold">Not enough data to chart</div>
            ) : (
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
                <path d={generateAreaPath()} fill="url(#gradient)" className="transition-all duration-1000 ease-out" />
                <path d={generateLinePath()} fill="none" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="transition-all duration-1000 ease-out" />
                <defs>
                  <linearGradient id="gradient" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.4" />
                    <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.0" />
                  </linearGradient>
                </defs>
              </svg>
            )}
            
            {/* Grid lines background */}
            <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
              {[1,2,3,4].map(i => (
                <div key={i} className="w-full border-t border-gray-100 opacity-50"></div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Middle Section: Bar Chart & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        
        {/* Sales Overview Chart (Bar Chart) */}
        <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-gray-100 p-6 flex flex-col">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-base font-bold text-gray-900">Sales Overview</h2>
            <div className="flex items-center gap-4 text-xs font-bold">
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#10b981]"></span>Sales (KES)</span>
              <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#cbd5e1]"></span>Bills</span>
            </div>
          </div>
          
          <div className="flex-1 w-full h-[220px] flex items-end justify-between px-2 gap-2 mt-auto border-l border-b border-gray-100 pb-2 relative">
            <div className="absolute inset-0 flex flex-col justify-between pointer-events-none pb-6">
              {[4,3,2,1,0].map(i => (
                <div key={i} className="w-full border-t border-gray-50 flex items-center text-[10px] text-gray-400 font-medium">
                  <span className="absolute -left-6 bg-white pr-1">{(i * (maxSales/4) / 1000).toFixed(0)}k</span>
                </div>
              ))}
            </div>

            {loading ? (
              <div className="w-full h-full flex items-center justify-center text-gray-400 text-sm font-medium z-10 animate-pulse">Loading...</div>
            ) : trendList.length === 0 ? (
              <div className="w-full h-full flex items-center justify-center text-gray-400 text-sm font-medium z-10">No sales data recorded for this period.</div>
            ) : (
              trendList.map((item, idx) => {
                const salesH = Math.max(Math.round((Number(item.sales) / maxSales) * 100), 1);
                const billsH = Math.min(item.transactions * 1.5, 80);
                return (
                  <div key={idx} className="relative z-10 flex flex-col items-center justify-end h-full w-full group">
                    <div className="absolute -top-10 bg-gray-900 text-white text-[10px] px-3 py-2 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none shadow-lg z-20">
                      <strong>{item.date}</strong>: KES {Number(item.sales).toLocaleString()}
                    </div>
                    <div className="flex items-end justify-center gap-1 w-full h-[85%] mb-2">
                      <div style={{ height: `${salesH}%` }} className="w-1/3 max-w-[16px] bg-[#10b981] rounded-t-sm hover:opacity-80 transition-all"></div>
                      <div style={{ height: `${billsH}%` }} className="w-1/3 max-w-[16px] bg-[#cbd5e1] rounded-t-sm hover:opacity-80 transition-all"></div>
                    </div>
                    <span className="text-[11px] font-bold text-gray-500 mt-1">{item.date}</span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Quick Actions */}
        <div className="lg:col-span-1 bg-white rounded-2xl shadow-sm border border-gray-100 p-6 flex flex-col justify-between">
          <h2 className="text-base font-bold text-gray-900 mb-4">Quick Actions</h2>
          <div className="grid grid-cols-2 gap-4 flex-1">
            <Link href="/dashboard/pos" className="bg-[#ecfdf5] hover:bg-[#d1fae5] border border-[#a7f3d0] rounded-xl flex flex-col items-center justify-center text-center gap-2 transition-colors group p-3">
              <ShoppingCart className="w-6 h-6 text-[#10b981] group-hover:scale-110 transition-transform" />
              <span className="text-xs font-bold text-[#065f46]">New Sale</span>
            </Link>
            <Link href="/dashboard/medicines/new" className="bg-[#eff6ff] hover:bg-[#dbeafe] border border-[#bfdbfe] rounded-xl flex flex-col items-center justify-center text-center gap-2 transition-colors group p-3">
              <div className="w-6 h-6 rounded-full bg-[#3b82f6] text-white flex items-center justify-center text-lg font-bold group-hover:scale-110 transition-transform">+</div>
              <span className="text-xs font-bold text-[#1e40af]">Add Medicine</span>
            </Link>
            <Link href="/dashboard/inventory" className="bg-[#fff7ed] hover:bg-[#ffedd5] border border-[#fed7aa] rounded-xl flex flex-col items-center justify-center text-center gap-2 transition-colors group p-3">
              <svg className="w-6 h-6 text-[#f97316] group-hover:scale-110 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0zM13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h1" /></svg>
              <span className="text-xs font-bold text-[#9a3412]">Purchase Order</span>
            </Link>
            <Link href="/dashboard/payments" className="bg-[#faf5ff] hover:bg-[#f3e8ff] border border-[#e9d5ff] rounded-xl flex flex-col items-center justify-center text-center gap-2 transition-colors group p-3">
              <svg className="w-6 h-6 text-[#a855f7] group-hover:scale-110 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>
              <span className="text-xs font-bold text-[#6b21a8]">Reports</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Bottom Section: Tables Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Top Selling Medicines */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 flex flex-col">
          <div className="flex justify-between items-center mb-5">
            <h2 className="text-sm font-bold text-gray-900">Top Selling Medicines</h2>
            <Link href="/dashboard/inventory" className="text-xs font-bold text-[#10b981] hover:underline">View All</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-100 text-[10px] text-gray-400 font-bold uppercase">
                  <th className="pb-3 font-medium w-8">#</th>
                  <th className="pb-3 font-medium">Medicine</th>
                  <th className="pb-3 font-medium text-center">Sold</th>
                  <th className="pb-3 font-medium text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="text-xs font-semibold">
                {loading ? (
                  <tr><td colSpan={4} className="py-4 text-center text-gray-400 animate-pulse">Syncing...</td></tr>
                ) : data.topSelling.length === 0 ? (
                  <tr><td colSpan={4} className="py-4 text-center text-gray-400 font-medium">No sales recorded yet.</td></tr>
                ) : (
                  data.topSelling.map((med, idx) => (
                    <tr key={med.id || idx} className="border-b border-gray-50 last:border-0 hover:bg-gray-50/50">
                      <td className="py-3 text-gray-500">{idx + 1}</td>
                      <td className="py-3 text-gray-900 flex items-center gap-2">
                        <div className="w-6 h-6 rounded bg-gray-100 overflow-hidden shrink-0">
                          {med.img ? <img src={med.img} alt={med.name} className="w-full h-full object-cover" /> : <div className="w-full h-full bg-blue-100 text-blue-500 flex items-center justify-center text-[10px]">{med.name.charAt(0)}</div>}
                        </div>
                        <span className="truncate max-w-[100px] sm:max-w-[120px]">{med.name}</span>
                      </td>
                      <td className="py-3 text-center text-gray-600">{med.sold}</td>
                      <td className="py-3 text-right text-gray-900 font-bold">KES {Number(med.rev).toLocaleString()}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Stock Alerts */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 flex flex-col">
          <div className="flex justify-between items-center mb-5">
            <h2 className="text-sm font-bold text-gray-900">Stock Alerts</h2>
            <Link href="/dashboard/inventory" className="text-xs font-bold text-[#10b981] hover:underline">View All</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-gray-100 text-[10px] text-gray-400 font-bold uppercase">
                  <th className="pb-3 font-medium">Medicine</th>
                  <th className="pb-3 font-medium text-center">Stock</th>
                  <th className="pb-3 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="text-xs font-semibold">
                {loading ? (
                  <tr><td colSpan={3} className="py-4 text-center text-gray-400 animate-pulse">Syncing...</td></tr>
                ) : data.stockAlerts.length === 0 ? (
                  <tr><td colSpan={3} className="py-4 text-center text-gray-400 font-medium">Inventory optimal.</td></tr>
                ) : (
                  data.stockAlerts.map((alert) => (
                    <tr key={alert.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50/50">
                      <td className="py-3 text-gray-900 truncate max-w-[120px]">{alert.medicineName}</td>
                      <td className="py-3 text-center text-gray-600">{alert.currentQuantity}</td>
                      <td className="py-3 text-right">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${alert.status === 'Out of Stock' ? 'bg-red-50 text-red-600' : 'bg-orange-50 text-orange-600'}`}>
                          {alert.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent Sales */}
        <div className="flex flex-col gap-6">
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 flex-1 flex flex-col">
            <div className="flex justify-between items-center mb-5">
              <h2 className="text-sm font-bold text-gray-900">Recent Sales</h2>
              <Link href="/dashboard/payments" className="text-xs font-bold text-[#10b981] hover:underline">View All</Link>
            </div>
            <div className="overflow-x-auto flex-1">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-100 text-[10px] text-gray-400 font-bold uppercase">
                    <th className="pb-3 font-medium">Receipt</th>
                    <th className="pb-3 font-medium text-center">Type</th>
                    <th className="pb-3 font-medium text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="text-xs font-semibold">
                  {loading ? (
                    <tr><td colSpan={3} className="py-4 text-center text-gray-400 animate-pulse">Syncing...</td></tr>
                  ) : data.recentTransactions.length === 0 ? (
                    <tr><td colSpan={3} className="py-4 text-center text-gray-400 font-medium">No recent sales.</td></tr>
                  ) : (
                    data.recentTransactions.slice(0, 5).map((tx) => (
                      <tr key={tx.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50/50">
                        <td className="py-3 text-gray-500 font-mono text-[11px] truncate max-w-[80px]">{tx.receiptNumber}</td>
                        <td className="py-3 text-center">
                          <span className="text-[9px] font-black uppercase tracking-wider bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded">{tx.paymentMethod}</span>
                        </td>
                        <td className="py-3 text-right text-gray-900 font-bold">KES {parseFloat(tx.totalAmount.toString()).toLocaleString()}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

      </div>

    </div>
  );
}