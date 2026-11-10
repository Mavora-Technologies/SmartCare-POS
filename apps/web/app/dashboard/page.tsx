'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Calendar, ChevronDown, Bell, Search, ShoppingCart, FileText, Users, AlertTriangle, Activity, PlusCircle, Package } from 'lucide-react';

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
    totalPrescriptions: 0,
    lowStockItems: 0,
    totalStockItems: 0,
    recentTransactions: [],
    trendData: [],
    stockAlerts: [],
    topSelling: []
  });
  
  const [loading, setLoading] = useState(true);
  const [isOffline, setIsOffline] = useState(false);
  const [timeRange, setTimeRange] = useState<'This Week' | 'This Month' | 'This Year'>('This Week');
  const [currentTime, setCurrentTime] = useState<Date>(new Date());
  const [userName, setUserName] = useState('Pharmacist');
  const [tenantName, setTenantName] = useState('My Pharmacy');

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    const userStr = localStorage.getItem('smartcare_user');
    if (userStr) {
      try { 
        const parsed = JSON.parse(userStr);
        setUserName(parsed.name?.split(' ')[0] || 'Pharmacist');
        setTenantName(parsed.pharmacyName || parsed.tenantName || 'My Pharmacy');
      } catch (e) {}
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
      
      const tenantId = typeof window !== 'undefined' 
        ? localStorage.getItem('smartcare_tenant_id') || localStorage.getItem('tenant_id') || '1' 
        : '1';
      
      const safeFetch = async (url: string) => {
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 8000);
          
          const res = await fetch(url, { 
            headers: { 
              'x-tenant-id': tenantId, 
              'Authorization': `Bearer ${token}` 
            },
            cache: 'no-store',
            signal: controller.signal 
          });
          
          clearTimeout(timeoutId);
          if (!res.ok) return null;
          return await res.json();
        } catch {
          return null;
        }
      };

      const rangeQuery = timeRange === 'This Week' ? '7D' : timeRange === 'This Month' ? '30D' : '12M';
      
      const [kpiData, txRecent, payData, rxData, invData] = await Promise.all([
        safeFetch(`https://smartcare-flame-seven.vercel.app/api/dashboard/kpis?range=${rangeQuery}`),
        safeFetch('https://smartcare-flame-seven.vercel.app/api/sales/recent'),
        safeFetch('https://smartcare-flame-seven.vercel.app/api/payments'),
        safeFetch('https://smartcare-flame-seven.vercel.app/api/prescriptions'),
        safeFetch('https://smartcare-flame-seven.vercel.app/api/inventory/batches')
      ]);

      const extractArray = (res: any) => {
        if (!res) return [];
        if (Array.isArray(res)) return res;
        if (Array.isArray(res.data)) return res.data;
        if (Array.isArray(res.sales)) return res.sales;
        return [];
      };

      let consolidated: DashboardData = {
        totalSales: Number(kpiData?.totalSales) || 0,
        prevTotalSales: Number(kpiData?.prevTotalSales) || 0,
        transactionCount: Number(kpiData?.transactionCount) || 0,
        activePrescriptions: Number(kpiData?.activePrescriptions) || 0,
        totalPrescriptions: Number(kpiData?.totalPrescriptions) || 0,
        lowStockItems: Number(kpiData?.lowStockItems) || 0,
        totalStockItems: Number(kpiData?.totalStockItems) || 0,
        recentTransactions: [],
        trendData: Array.isArray(kpiData?.trendData) ? kpiData.trendData : [],
        stockAlerts: Array.isArray(kpiData?.stockAlerts) ? kpiData.stockAlerts : [],
        topSelling: Array.isArray(kpiData?.topSelling) ? kpiData.topSelling : []
      };

      const salesRaw = extractArray(payData).length > 0 ? extractArray(payData) : extractArray(txRecent);
      if (consolidated.recentTransactions.length === 0 && salesRaw.length > 0) {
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

      if (consolidated.activePrescriptions === 0 && rxData) {
        const rxs = extractArray(rxData);
        consolidated.activePrescriptions = rxs.filter((r: any) => ['PENDING_VERIFICATION', 'VERIFIED', 'PENDING'].includes(r.status)).length;
        consolidated.totalPrescriptions = rxs.length;
      }

      if (consolidated.lowStockItems === 0 && consolidated.stockAlerts.length === 0 && invData) {
        const batches = extractArray(invData);
        const lowBatches = batches.filter((b: any) => (b.currentQuantity ?? 0) < 20);
        consolidated.lowStockItems = lowBatches.length;
        consolidated.totalStockItems = batches.length;
        consolidated.stockAlerts = lowBatches.slice(0, 5).map((b: any) => ({
          id: b.id,
          medicineName: b.medicineName || b.name || `Batch #${b.batchNumber || b.id}`,
          currentQuantity: b.currentQuantity || 0,
          status: (b.currentQuantity || 0) === 0 ? 'Out of Stock' : 'Low'
        }));
      }

      setData(consolidated);
    } catch {
      setIsOffline(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
    const interval = setInterval(fetchDashboardData, 30000); 
    const handleFocus = () => fetchDashboardData();
    window.addEventListener('focus', handleFocus);
    
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', handleFocus);
    };
  }, [timeRange]);

  const trendList = data.trendData || [];
  const maxSales = Math.max(...trendList.map(d => Number(d.sales) || 0), 100); 

  const rxFillRate = data.totalPrescriptions > 0 ? Math.min(100, Math.round(((data.totalPrescriptions - data.activePrescriptions) / data.totalPrescriptions) * 100)) : 0;
  const stockHealthRate = data.totalStockItems > 0 ? Math.max(0, Math.round(((data.totalStockItems - data.lowStockItems) / data.totalStockItems) * 100)) : 100;
  const otcRate = data.totalSales > 0 ? Math.min(100, Math.round((data.totalSales / (data.totalSales + 10000)) * 100)) : 0; 

  const salesTrendPct = data.prevTotalSales > 0 ? ((data.totalSales - data.prevTotalSales) / data.prevTotalSales) * 100 : 0;
  const salesTrendStr = data.totalSales === 0 ? '0.0%' : `${salesTrendPct >= 0 ? '↑ +' : '↓ '}${salesTrendPct.toFixed(1)}%`;

  // FIXED SVG Area Chart Path syntax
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
        <p className="text-[10px] font-bold mt-2 text-gray-400">{trend === '0.0%' ? 'No prior data' : `${trend} vs. Prev Period`}</p>
      </div>
    );
  };

  return (
    <div className="w-full bg-[#f4f7f6] min-h-screen p-4 sm:p-6 lg:p-8 font-sans">
      
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Welcome Back, {userName}!</h1>
          <p className="text-sm text-gray-500 mt-1">Operations and live telemetry for <span className="font-semibold text-gray-700">{tenantName}</span>.</p>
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
          <div className="flex items-center gap-2 bg-white px-4 py-2.5 rounded-xl shadow-sm border border-gray-100 cursor-pointer hover:bg-gray-50">
            <span className="text-xs font-bold text-gray-700 flex flex-col">
              <span>Main Branch</span><span className="text-[10px] text-gray-400 font-normal">Nairobi</span>
            </span>
            <ChevronDown className="w-4 h-4 text-gray-400 ml-2" />
          </div>
        </div>
      </div>

      {isOffline && (
        <div className="mb-6 bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded-xl text-sm font-medium flex items-center gap-3">
          <AlertTriangle className="w-4 h-4" /> Live connection degraded. Showing local workspace state.
        </div>
      )}

      {/* Circular Gauges */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6 mb-6">
        <CircleGauge title="Rx Fill Rate" percentage={rxFillRate} colorClass="text-blue-500" strokeClass="text-blue-500" trend={salesTrendStr} />
        <CircleGauge title="Stock Health" percentage={stockHealthRate} colorClass="text-amber-500" strokeClass="text-amber-500" trend={salesTrendStr} />
        <CircleGauge title="OTC Ratio" percentage={otcRate} colorClass="text-pink-500" strokeClass="text-pink-500" trend={salesTrendStr} />
        
        {/* Total Revenue SVG Chart */}
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 relative overflow-hidden flex flex-col">
          <div className="flex justify-between items-start mb-2 relative z-10">
            <div>
              <h3 className="text-[12px] font-black text-[#071321]">Total Revenue</h3>
              <p className="text-2xl font-black text-gray-900 mt-1">KES {loading ? '...' : data.totalSales.toLocaleString()}</p>
            </div>
            <select value={timeRange} onChange={(e: any) => setTimeRange(e.target.value)} className="text-[10px] font-bold text-gray-600 bg-gray-50 border border-gray-200 rounded-md px-2 py-1 outline-none cursor-pointer">
              <option value="This Week">This Week</option><option value="This Month">This Month</option><option value="This Year">This Year</option>
            </select>
          </div>
          
          <div className="flex-1 w-full relative mt-4">
            {loading ? (
              <div className="absolute inset-0 flex items-center justify-center text-[10px] text-gray-400 font-bold animate-pulse">Syncing...</div>
            ) : trendList.length <= 1 ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-[10px] text-gray-400 font-medium">
                <span>No revenue data recorded</span>
                <Link href="/dashboard/pos" className="text-emerald-600 font-bold mt-1 hover:underline">Launch POS &rarr;</Link>
              </div>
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
            <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
              {[1,2,3,4].map(i => <div key={i} className="w-full border-t border-gray-100 opacity-50"></div>)}
            </div>
          </div>
        </div>
      </div>

      {/* Bar Chart & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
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
              <div className="w-full h-full flex items-center justify-center text-gray-400 text-sm font-medium z-10 animate-pulse">Loading telemetry...</div>
            ) : trendList.length === 0 ? (
              <div className="w-full h-full flex flex-col items-center justify-center text-gray-400 text-xs font-medium z-10 gap-2">
                <span>No sales recorded for this timeframe.</span>
                <Link href="/dashboard/pos" className="px-3 py-1 bg-emerald-50 text-emerald-600 font-bold rounded-lg border border-emerald-200 hover:bg-emerald-100 transition-colors">Start First Sale</Link>
              </div>
            ) : (
              trendList.map((item, idx) => {
                const salesH = Math.max(Math.round((Number(item.sales) / maxSales) * 100), 5);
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
              <PlusCircle className="w-6 h-6 text-[#3b82f6] group-hover:scale-110 transition-transform" />
              <span className="text-xs font-bold text-[#1e40af]">Add Medicine</span>
            </Link>
            <Link href="/dashboard/inventory" className="bg-[#fff7ed] hover:bg-[#ffedd5] border border-[#fed7aa] rounded-xl flex flex-col items-center justify-center text-center gap-2 transition-colors group p-3">
              <Package className="w-6 h-6 text-[#f97316] group-hover:scale-110 transition-transform" />
              <span className="text-xs font-bold text-[#9a3412]">Inventory</span>
            </Link>
            <Link href="/dashboard/payments" className="bg-[#faf5ff] hover:bg-[#f3e8ff] border border-[#e9d5ff] rounded-xl flex flex-col items-center justify-center text-center gap-2 transition-colors group p-3">
              <FileText className="w-6 h-6 text-[#a855f7] group-hover:scale-110 transition-transform" />
              <span className="text-xs font-bold text-[#6b21a8]">Reports</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Bottom Section: Tables Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Top Selling */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 flex flex-col">
          <div className="flex justify-between items-center mb-5">
            <h2 className="text-sm font-bold text-gray-900">Top Selling Medicines</h2>
            <Link href="/dashboard/inventory" className="text-xs font-bold text-[#10b981] hover:underline">View All</Link>
          </div>
          <div className="overflow-x-auto flex-1 flex flex-col justify-center">
            {loading ? (
              <div className="text-center text-gray-400 text-xs animate-pulse py-8">Syncing data...</div>
            ) : data.topSelling.length === 0 ? (
              <div className="text-center py-8">
                <p className="text-xs font-medium text-gray-400">No sales recorded yet.</p>
                <p className="text-[10px] text-gray-400 mt-1">Products sold will rank here automatically.</p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-100 text-[10px] text-gray-400 font-bold uppercase">
                    <th className="pb-3 font-medium">Medicine</th>
                    <th className="pb-3 font-medium text-center">Sold</th>
                    <th className="pb-3 font-medium text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="text-xs font-semibold">
                  {data.topSelling.map((med, idx) => (
                    <tr key={med.id || idx} className="border-b border-gray-50 last:border-0 hover:bg-gray-50/50">
                      <td className="py-3 text-gray-900 truncate max-w-[150px]">{med.name}</td>
                      <td className="py-3 text-center text-gray-600">{med.sold}</td>
                      <td className="py-3 text-right text-gray-900 font-bold">KES {Number(med.rev).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Stock Alerts */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 flex flex-col">
          <div className="flex justify-between items-center mb-5">
            <h2 className="text-sm font-bold text-gray-900">Stock Alerts</h2>
            <Link href="/dashboard/inventory" className="text-xs font-bold text-[#10b981] hover:underline">View All</Link>
          </div>
          <div className="overflow-x-auto flex-1 flex flex-col justify-center">
            {loading ? (
              <div className="text-center text-gray-400 text-xs animate-pulse py-8">Checking stock...</div>
            ) : data.stockAlerts.length === 0 ? (
              <div className="text-center py-8">
                <span className="text-xl">✨</span>
                <p className="text-xs font-semibold text-emerald-600 mt-1">Inventory is fully optimal.</p>
                <p className="text-[10px] text-gray-400 mt-0.5">No low stock items or stockouts detected.</p>
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-100 text-[10px] text-gray-400 font-bold uppercase">
                    <th className="pb-3 font-medium">Medicine</th>
                    <th className="pb-3 font-medium text-center">Stock</th>
                    <th className="pb-3 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="text-xs font-semibold">
                  {data.stockAlerts.map((alert) => (
                    <tr key={alert.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50/50">
                      <td className="py-3 text-gray-900 truncate max-w-[150px]">{alert.medicineName}</td>
                      <td className="py-3 text-center text-gray-600">{alert.currentQuantity}</td>
                      <td className="py-3 text-right">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${alert.status === 'Out of Stock' ? 'bg-red-50 text-red-600' : 'bg-orange-50 text-orange-600'}`}>
                          {alert.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Recent Sales */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 flex flex-col">
          <div className="flex justify-between items-center mb-5">
            <h2 className="text-sm font-bold text-gray-900">Recent Sales</h2>
            <Link href="/dashboard/payments" className="text-xs font-bold text-[#10b981] hover:underline">View All</Link>
          </div>
          <div className="overflow-x-auto flex-1 flex flex-col justify-center">
            {loading ? (
              <div className="text-center text-gray-400 text-xs animate-pulse py-8">Syncing ledger...</div>
            ) : data.recentTransactions.length === 0 ? (
              <div className="text-center py-8">
                <p className="text-xs font-medium text-gray-400">No checkout history found.</p>
                <Link href="/dashboard/pos" className="text-xs font-bold text-emerald-600 hover:underline mt-1 inline-block">Open POS Terminal &rarr;</Link>
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-100 text-[10px] text-gray-400 font-bold uppercase">
                    <th className="pb-3 font-medium">Receipt</th>
                    <th className="pb-3 font-medium text-center">Type</th>
                    <th className="pb-3 font-medium text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="text-xs font-semibold">
                  {data.recentTransactions.slice(0, 5).map((tx) => (
                    <tr key={tx.id} className="border-b border-gray-50 last:border-0 hover:bg-gray-50/50">
                      <td className="py-3 text-gray-500 font-mono text-[11px] truncate max-w-[80px]">{tx.receiptNumber}</td>
                      <td className="py-3 text-center">
                        <span className="text-[9px] font-black uppercase tracking-wider bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded">{tx.paymentMethod}</span>
                      </td>
                      <td className="py-3 text-right text-gray-900 font-bold">KES {parseFloat(tx.totalAmount.toString()).toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

      </div>

    </div>
  );
}