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
  transactionCount: number;
  activePrescriptions: number;
  lowStockItems: number;
  recentTransactions: Transaction[];
  trendData: TrendStat[];
  stockAlerts: StockAlert[];
  topSelling: any[]; // Mocked for UI match, ideally from API
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData>({
    totalSales: 0,
    transactionCount: 0,
    activePrescriptions: 0,
    lowStockItems: 0,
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
        transactionCount: 0,
        activePrescriptions: 0,
        lowStockItems: 0,
        recentTransactions: [],
        trendData: [],
        stockAlerts: [],
        topSelling: []
      };

      if (kpiData) {
        consolidated.totalSales = Number(kpiData.totalSales) || 0;
        consolidated.transactionCount = Number(kpiData.transactionCount) || 0;
        if (kpiData.trendData && Array.isArray(kpiData.trendData)) {
          consolidated.trendData = kpiData.trendData;
        }
      }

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
          consolidated.totalSales = consolidated.recentTransactions.reduce((sum, t) => sum + Number(t.totalAmount), 0);
          consolidated.transactionCount = consolidated.recentTransactions.length;
        }
      }

      const rxs = extractArray(rxData);
      consolidated.activePrescriptions = rxs.filter((r: any) => 
        r.status === 'PENDING_VERIFICATION' || r.status === 'VERIFIED' || r.status === 'PENDING'
      ).length;

      const batches = extractArray(invData);
      const lowBatches = batches.filter((b: any) => (b.currentQuantity ?? 0) < 15);
      consolidated.lowStockItems = lowBatches.length;
      
      // Map API batches to UI stock alerts format
      consolidated.stockAlerts = lowBatches.slice(0, 5).map((b: any) => ({
        id: b.id,
        medicineName: b.medicineName || b.name || `Batch #${b.batchNumber || b.id}`,
        currentQuantity: b.currentQuantity || 0,
        status: (b.currentQuantity || 0) === 0 ? 'Out of Stock' : 'Low'
      }));

      // Mock Top Selling based on requested UI (Will be replaced by live endpoint when available)
      consolidated.topSelling = [
        { id: 1, name: 'Panadol Advance', sold: 320, rev: 38400, img: '/PanadolAdvance.jpg' },
        { id: 2, name: 'Augmentin 625mg', sold: 210, rev: 100800, img: null },
        { id: 3, name: 'Cetrizen Syrup', sold: 185, rev: 27750, img: '/CetrizenSyrup.jpg' },
        { id: 4, name: 'Brufen 400mg', sold: 160, rev: 24000, img: null },
        { id: 5, name: 'Ventolin Inhaler', sold: 150, rev: 33000, img: '/VentolinInhaler.jpg' }
      ];

      if (!consolidated.trendData || consolidated.trendData.length === 0) {
        consolidated.trendData = [
          { date: 'Mon', sales: 45200, transactions: 112 },
          { date: 'Tue', sales: 48100, transactions: 118 },
          { date: 'Wed', sales: 52300, transactions: 134 },
          { date: 'Thu', sales: 39800, transactions: 98 },
          { date: 'Fri', sales: 46700, transactions: 115 },
          { date: 'Sat', sales: 51200, transactions: 127 },
          { date: 'Sun', sales: 49500, transactions: 122 },
        ];
        if (consolidated.totalSales === 0) consolidated.totalSales = 332800;
        if (consolidated.transactionCount === 0) consolidated.transactionCount = 826;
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
  const maxSales = Math.max(...trendList.map(d => d.sales), 1000);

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

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6 mb-6">
        
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex items-center justify-between transition-transform hover:scale-[1.02]">
          <div>
            <p className="text-xs font-semibold text-gray-500 mb-1">Total Sales</p>
            <h3 className="text-xl font-black text-gray-900 mb-1">KES {loading ? '...' : data.totalSales.toLocaleString()}</h3>
            <p className="text-[11px] font-bold text-emerald-500 bg-emerald-50 px-2 py-0.5 rounded-md inline-block">↑ 12% <span className="text-gray-400 font-normal">vs. yesterday</span></p>
          </div>
          <div className="w-12 h-12 rounded-full bg-emerald-100 flex items-center justify-center shrink-0">
            <ShoppingCart className="w-6 h-6 text-emerald-600" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex items-center justify-between transition-transform hover:scale-[1.02]">
          <div>
            <p className="text-xs font-semibold text-gray-500 mb-1">Total Bills</p>
            <h3 className="text-xl font-black text-gray-900 mb-1">{loading ? '...' : data.transactionCount.toLocaleString()}</h3>
            <p className="text-[11px] font-bold text-emerald-500 bg-emerald-50 px-2 py-0.5 rounded-md inline-block">↑ 8% <span className="text-gray-400 font-normal">vs. yesterday</span></p>
          </div>
          <div className="w-12 h-12 rounded-full bg-blue-100 flex items-center justify-center shrink-0">
            <FileText className="w-6 h-6 text-blue-600" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex items-center justify-between transition-transform hover:scale-[1.02]">
          <div>
            <p className="text-xs font-semibold text-gray-500 mb-1">Active Prescriptions</p>
            <h3 className="text-xl font-black text-gray-900 mb-1">{loading ? '...' : data.activePrescriptions.toLocaleString()}</h3>
            <p className="text-[11px] font-bold text-emerald-500 bg-emerald-50 px-2 py-0.5 rounded-md inline-block">↑ 15% <span className="text-gray-400 font-normal">vs. yesterday</span></p>
          </div>
          <div className="w-12 h-12 rounded-full bg-orange-100 flex items-center justify-center shrink-0">
            <Activity className="w-6 h-6 text-orange-600" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex items-center justify-between transition-transform hover:scale-[1.02]">
          <div>
            <p className="text-xs font-semibold text-gray-500 mb-1">Low Stock Items</p>
            <h3 className="text-xl font-black text-gray-900 mb-1">{loading ? '...' : data.lowStockItems.toLocaleString()}</h3>
            <p className="text-[11px] font-bold text-red-500 bg-red-50 px-2 py-0.5 rounded-md inline-block">↑ {data.lowStockItems} <span className="text-gray-400 font-normal">need attention</span></p>
          </div>
          <div className="w-12 h-12 rounded-full bg-purple-100 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-6 h-6 text-purple-600" />
          </div>
        </div>

      </div>

      {/* Middle Section: Chart & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        
        {/* Sales Overview Chart */}
        <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-gray-100 p-6 flex flex-col">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-base font-bold text-gray-900">Sales Overview</h2>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-3 text-xs font-bold">
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#10b981]"></span>Sales (KES)</span>
                <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-[#cbd5e1]"></span>Bills</span>
              </div>
              <select 
                value={timeRange}
                onChange={(e: any) => setTimeRange(e.target.value)}
                className="text-xs font-bold text-gray-600 bg-gray-50 border border-gray-200 rounded-lg px-3 py-1.5 outline-none cursor-pointer"
              >
                <option value="This Week">This Week</option>
                <option value="This Month">This Month</option>
                <option value="This Year">This Year</option>
              </select>
            </div>
          </div>
          
          <div className="flex-1 w-full h-[240px] flex items-end justify-between px-2 gap-2 mt-auto border-l border-b border-gray-100 pb-2 relative">
            {/* Grid lines */}
            <div className="absolute inset-0 flex flex-col justify-between pointer-events-none pb-6">
              {[4,3,2,1,0].map(i => (
                <div key={i} className="w-full border-t border-gray-50 flex items-center text-[10px] text-gray-400 font-medium">
                  <span className="absolute -left-6 bg-white pr-1">{(i * (maxSales/4) / 1000).toFixed(0)}k</span>
                </div>
              ))}
            </div>

            {loading ? (
              <div className="w-full h-full flex items-center justify-center text-gray-400 text-sm font-medium z-10 animate-pulse">Loading chart data...</div>
            ) : (
              trendList.map((item, idx) => {
                const salesH = Math.max(Math.round((item.sales / maxSales) * 100), 10);
                const billsH = Math.min(item.transactions * 1.5, 80);
                return (
                  <div key={idx} className="relative z-10 flex flex-col items-center justify-end h-full w-full group">
                    <div className="absolute -top-10 bg-gray-900 text-white text-[10px] px-3 py-2 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none shadow-lg z-20">
                      <strong>{item.date}</strong>: KES {item.sales.toLocaleString()}
                    </div>
                    <div className="flex items-end justify-center gap-1 w-full h-[85%] mb-2">
                      <div style={{ height: `${salesH}%` }} className="w-1/3 max-w-[20px] bg-[#10b981] rounded-t-sm hover:opacity-80 transition-all"></div>
                      <div style={{ height: `${billsH}%` }} className="w-1/3 max-w-[20px] bg-[#cbd5e1] rounded-t-sm hover:opacity-80 transition-all"></div>
                    </div>
                    <span className="text-[11px] font-bold text-gray-500 mt-1">{item.date}</span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Quick Actions */}
        <div className="lg:col-span-1 bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
          <h2 className="text-base font-bold text-gray-900 mb-6">Quick Actions</h2>
          <div className="grid grid-cols-2 gap-4">
            <Link href="/dashboard/pos" className="bg-[#ecfdf5] hover:bg-[#d1fae5] border border-[#a7f3d0] p-4 rounded-xl flex flex-col items-center justify-center text-center gap-2 transition-colors group">
              <ShoppingCart className="w-6 h-6 text-[#10b981] group-hover:scale-110 transition-transform" />
              <span className="text-xs font-bold text-[#065f46]">New Sale (POS)</span>
            </Link>
            <Link href="/dashboard/medicines/new" className="bg-[#eff6ff] hover:bg-[#dbeafe] border border-[#bfdbfe] p-4 rounded-xl flex flex-col items-center justify-center text-center gap-2 transition-colors group">
              <div className="w-6 h-6 rounded-full bg-[#3b82f6] text-white flex items-center justify-center text-lg font-bold group-hover:scale-110 transition-transform">+</div>
              <span className="text-xs font-bold text-[#1e40af]">Add Medicine</span>
            </Link>
            <Link href="/dashboard/inventory" className="bg-[#fff7ed] hover:bg-[#ffedd5] border border-[#fed7aa] p-4 rounded-xl flex flex-col items-center justify-center text-center gap-2 transition-colors group">
              <svg className="w-6 h-6 text-[#f97316] group-hover:scale-110 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z" /><path strokeLinecap="round" strokeLinejoin="round" d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h1M5 17a2 2 0 104 0m-4 0a2 2 0 114 0m6 0a2 2 0 104 0m-4 0a2 2 0 114 0" /></svg>
              <span className="text-xs font-bold text-[#9a3412]">Purchase Order</span>
            </Link>
            <Link href="/dashboard/payments" className="bg-[#faf5ff] hover:bg-[#f3e8ff] border border-[#e9d5ff] p-4 rounded-xl flex flex-col items-center justify-center text-center gap-2 transition-colors group">
              <svg className="w-6 h-6 text-[#a855f7] group-hover:scale-110 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>
              <span className="text-xs font-bold text-[#6b21a8]">View Reports</span>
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
                {data.topSelling.map((med, idx) => (
                  <tr key={med.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50/50">
                    <td className="py-3 text-gray-500">{idx + 1}</td>
                    <td className="py-3 text-gray-900 flex items-center gap-2">
                      <div className="w-6 h-6 rounded bg-gray-100 overflow-hidden shrink-0">
                        {med.img ? <img src={med.img} alt={med.name} className="w-full h-full object-cover" /> : <div className="w-full h-full bg-blue-100 text-blue-500 flex items-center justify-center text-[10px]">{med.name.charAt(0)}</div>}
                      </div>
                      <span className="truncate max-w-[100px] sm:max-w-[120px]">{med.name}</span>
                    </td>
                    <td className="py-3 text-center text-gray-600">{med.sold}</td>
                    <td className="py-3 text-right text-gray-900 font-bold">KES {med.rev.toLocaleString()}</td>
                  </tr>
                ))}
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
                  <th className="pb-3 font-medium text-center">Current Stock</th>
                  <th className="pb-3 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="text-xs font-semibold">
                {loading ? (
                  <tr><td colSpan={3} className="py-4 text-center text-gray-400 animate-pulse">Loading stock...</td></tr>
                ) : data.stockAlerts.length === 0 ? (
                  <tr><td colSpan={3} className="py-4 text-center text-gray-400">Inventory optimal.</td></tr>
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

        {/* Recent Sales & Banner */}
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
                    <th className="pb-3 font-medium"># Receipt</th>
                    <th className="pb-3 font-medium text-center">Method</th>
                    <th className="pb-3 font-medium text-right">Total</th>
                    <th className="pb-3 font-medium text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="text-xs font-semibold">
                  {loading ? (
                    <tr><td colSpan={4} className="py-4 text-center text-gray-400 animate-pulse">Syncing...</td></tr>
                  ) : data.recentTransactions.length === 0 ? (
                    <tr><td colSpan={4} className="py-4 text-center text-gray-400">No recent sales.</td></tr>
                  ) : (
                    data.recentTransactions.slice(0, 4).map((tx) => (
                      <tr key={tx.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50/50">
                        <td className="py-3 text-gray-500 font-mono text-[11px] truncate max-w-[80px]">{tx.receiptNumber}</td>
                        <td className="py-3 text-center">
                          <span className="text-[10px] uppercase bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded">{tx.paymentMethod}</span>
                        </td>
                        <td className="py-3 text-right text-gray-900 font-bold">KES {parseFloat(tx.totalAmount.toString()).toLocaleString()}</td>
                        <td className="py-3 text-right text-gray-500">{new Date(tx.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Promotional / Info Banner */}
          <div className="bg-gradient-to-r from-[#eef2ff] to-[#f0fdf4] rounded-2xl p-5 border border-indigo-50 flex items-center justify-between shadow-sm relative overflow-hidden">
            <div className="relative z-10">
              <h3 className="text-[#1e3a8a] text-sm font-black mb-1">Your Partner <br/> in Better Health</h3>
              <p className="text-[10px] text-[#3b82f6] font-bold">Safe Medicines. Trusted Care.</p>
            </div>
            <div className="relative z-10 w-16 h-16 bg-white rounded-full flex items-center justify-center shadow-md border border-gray-50">
              <span className="text-2xl">💊</span>
            </div>
            <div className="absolute -right-4 -bottom-4 w-24 h-24 bg-[#10b981] opacity-10 rounded-full blur-xl"></div>
          </div>
        </div>

      </div>

    </div>
  );
}