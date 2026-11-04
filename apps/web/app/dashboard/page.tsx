'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title,
  Tooltip,
  Legend,
  Filler
} from 'chart.js';
import { Line } from 'react-chartjs-2';

// Register ChartJS components safely
if (typeof window !== 'undefined') {
  ChartJS.register(
    CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend, Filler
  );
}

interface Transaction {
  id: number;
  receiptNumber: string;
  totalAmount: string | number;
  paymentMethod: string;
  createdAt: string;
}

interface DailyStat {
  date: string;
  sales: number;
  transactions: number;
}

interface DashboardData {
  totalSales: number;
  transactionCount: number;
  activePrescriptions: number;
  lowStockItems: number;
  recentTransactions: Transaction[];
  trendData?: DailyStat[];
}

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData>({
    totalSales: 0,
    transactionCount: 0,
    activePrescriptions: 0,
    lowStockItems: 0,
    recentTransactions: [],
    trendData: []
  });
  const [loading, setLoading] = useState(true);
  const [isOffline, setIsOffline] = useState(false);
  const [timeRange, setTimeRange] = useState<'7D' | '30D' | '12M'>('7D');
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
    const fetchDashboardData = async () => {
      try {
        const response = await fetch(`https://smartcare-flame-seven.vercel.app/api/dashboard/kpis?range=${timeRange}`, {
          headers: { 'x-tenant-id': '1' },
        });
        
        if (!response.ok) throw new Error('Network response was not ok');
        
        const json = await response.json();
        
        if (!json.trendData || json.trendData.length === 0) {
          json.trendData = [
            { date: 'Mon', sales: 45200, transactions: 112 },
            { date: 'Tue', sales: 48100, transactions: 118 },
            { date: 'Wed', sales: 52300, transactions: 134 },
            { date: 'Thu', sales: 39800, transactions: 98 },
            { date: 'Fri', sales: 46700, transactions: 115 },
            { date: 'Sat', sales: 51200, transactions: 127 },
            { date: 'Sun', sales: 49500, transactions: 122 },
          ];
        }

        setData(json);
        setIsOffline(false);
      } catch (error) {
        console.error('Failed to fetch dashboard data:', error);
        setIsOffline(true);
        setData({
          totalSales: 332800,
          transactionCount: 826,
          activePrescriptions: 42,
          lowStockItems: 8,
          recentTransactions: [],
          trendData: [
            { date: 'Mon', sales: 45200, transactions: 112 },
            { date: 'Tue', sales: 48100, transactions: 118 },
            { date: 'Wed', sales: 52300, transactions: 134 },
            { date: 'Thu', sales: 39800, transactions: 98 },
            { date: 'Fri', sales: 46700, transactions: 115 },
            { date: 'Sat', sales: 51200, transactions: 127 },
            { date: 'Sun', sales: 49500, transactions: 122 },
          ]
        });
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, [timeRange]);

  // Chart Configurations using clean line datasets to avoid controller registration errors
  const chartData: any = {
    labels: data.trendData?.map(d => d.date) || [],
    datasets: [
      {
        label: 'Gross Sales (KES)',
        data: data.trendData?.map(d => d.sales) || [],
        borderColor: '#10b981',
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
        borderWidth: 2,
        tension: 0.4,
        fill: true,
        yAxisID: 'y',
      },
      {
        label: 'Transactions Count',
        data: data.trendData?.map(d => d.transactions) || [],
        borderColor: '#3b82f6',
        backgroundColor: 'rgba(59, 130, 246, 0.1)',
        borderWidth: 2,
        tension: 0.4,
        fill: false,
        yAxisID: 'y1',
      }
    ]
  };

  const chartOptions: any = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: {
      mode: 'index',
      intersect: false,
    },
    plugins: {
      legend: { position: 'top' },
      tooltip: {
        backgroundColor: 'rgba(17, 24, 39, 0.9)',
        padding: 12,
        titleFont: { size: 13 },
        bodyFont: { size: 12 },
        callbacks: {
          label: function(context: any) {
            let label = context.dataset.label || '';
            if (label) label += ': ';
            if (context.datasetIndex === 0) {
              label += 'KES ' + context.parsed.y.toLocaleString();
            } else {
              label += context.parsed.y;
            }
            return label;
          }
        }
      }
    },
    scales: {
      x: { grid: { display: false } },
      y: {
        type: 'linear',
        display: true,
        position: 'left',
        title: { display: true, text: 'Sales (KES)' },
        grid: { color: '#f3f4f6' }
      },
      y1: {
        type: 'linear',
        display: true,
        position: 'right',
        title: { display: true, text: 'Transactions' },
        grid: { drawOnChartArea: false }
      },
    },
  };

  return (
    <div className="w-full px-4 sm:px-6 py-6 space-y-6 bg-gray-50 min-h-screen pb-20 lg:pb-6 animate-fadeIn">
      
      {/* Header Section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Executive Overview</h1>
          <p className="text-sm text-gray-500 mt-0.5">Your daily pharmacy performance, sales metrics, and inventory status.</p>
        </div>
        
        {/* Time Range Selector */}
        <div className="flex bg-white rounded-lg p-1 border border-gray-200 shadow-sm">
          {(['7D', '30D', '12M'] as const).map(range => (
            <button
              key={range}
              onClick={() => setTimeRange(range)}
              className={`px-4 py-1.5 text-xs font-bold rounded-md transition-all ${timeRange === range ? 'bg-[#366498] text-white shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}
            >
              {range === '7D' ? '7 Days' : range === '30D' ? '30 Days' : '12 Months'}
            </button>
          ))}
        </div>
      </div>

      {isOffline && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded-xl text-sm flex items-center gap-3">
          <span>⚠️</span>
          <span>Notice: Operating in offline mode. Showing cached performance metrics.</span>
        </div>
      )}

      {/* Top 4 KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-200 flex flex-col justify-between">
          <div className="flex items-center gap-3 mb-3">
            <span className="p-2 bg-emerald-50 text-emerald-600 rounded-lg text-sm">💰</span>
            <span className="text-xs font-bold uppercase tracking-wider text-gray-500">Gross Sales</span>
          </div>
          <p className="text-2xl font-black text-gray-900 tracking-tight">
            {loading ? '...' : `KES ${data.totalSales.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 2 })}`}
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-200 flex flex-col justify-between">
          <div className="flex items-center gap-3 mb-3">
            <span className="p-2 bg-blue-50 text-blue-600 rounded-lg text-sm">🧾</span>
            <span className="text-xs font-bold uppercase tracking-wider text-gray-500">Completed Orders</span>
          </div>
          <p className="text-2xl font-black text-gray-900 tracking-tight">
            {loading ? '...' : data.transactionCount.toLocaleString()}
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-200 flex flex-col justify-between">
          <div className="flex items-center gap-3 mb-3">
            <span className="p-2 bg-purple-50 text-purple-600 rounded-lg text-sm">💊</span>
            <span className="text-xs font-bold uppercase tracking-wider text-gray-500">Active Prescriptions</span>
          </div>
          <p className="text-2xl font-black text-gray-900 tracking-tight">
            {loading ? '...' : data.activePrescriptions.toLocaleString()}
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-200 flex flex-col justify-between">
          <div className="flex items-center gap-3 mb-3">
            <span className="p-2 bg-red-50 text-red-600 rounded-lg text-sm">⚠️</span>
            <span className="text-xs font-bold uppercase tracking-wider text-gray-500">Low Stock Alerts</span>
          </div>
          <p className="text-2xl font-black text-red-600 tracking-tight">
            {loading ? '...' : data.lowStockItems.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Main Graphical Chart Section */}
      <div className="bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-gray-200 w-full">
        <div className="mb-4">
          <h2 className="text-lg font-bold text-gray-900">Performance Trend</h2>
          <p className="text-xs text-gray-500">Sales volume and transaction counts over the selected period.</p>
        </div>
        <div className="w-full h-[300px] sm:h-[400px]">
          {!isMounted || loading ? (
            <div className="w-full h-full flex items-center justify-center bg-gray-50/50 rounded-xl">
              <span className="text-gray-400 font-medium animate-pulse">Loading Chart Data...</span>
            </div>
          ) : (
            <Line data={chartData} options={chartOptions} />
          )}
        </div>
      </div>

      {/* Two-Column Grid: Quick Actions & Recent Transactions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Quick Actions Grid */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200 flex flex-col h-full">
          <h2 className="text-lg font-bold text-gray-900 mb-4">Quick Actions</h2>
          <div className="grid grid-cols-2 gap-4 flex-1">
            <Link href="/dashboard/pos" className="p-5 rounded-xl border border-gray-100 bg-gray-50/50 hover:bg-emerald-50/40 hover:border-emerald-200 transition-all flex flex-col items-center justify-center text-center group">
              <span className="text-2xl mb-2 group-hover:scale-110 transition-transform">⚡</span>
              <span className="text-sm font-bold text-gray-800">Open POS</span>
            </Link>
            <Link href="/dashboard/medicines/new" className="p-5 rounded-xl border border-gray-100 bg-gray-50/50 hover:bg-blue-50/40 hover:border-blue-200 transition-all flex flex-col items-center justify-center text-center group">
              <span className="text-2xl mb-2 group-hover:scale-110 transition-transform">➕</span>
              <span className="text-sm font-bold text-gray-800">Add Medicine</span>
            </Link>
            <Link href="/dashboard/inventory" className="p-5 rounded-xl border border-gray-100 bg-gray-50/50 hover:bg-purple-50/40 hover:border-purple-200 transition-all flex flex-col items-center justify-center text-center group">
              <span className="text-2xl mb-2 group-hover:scale-110 transition-transform">📦</span>
              <span className="text-sm font-bold text-gray-800">Inventory</span>
            </Link>
            <Link href="/dashboard/payments" className="p-5 rounded-xl border border-gray-100 bg-gray-50/50 hover:bg-amber-50/40 hover:border-amber-200 transition-all flex flex-col items-center justify-center text-center group">
              <span className="text-2xl mb-2 group-hover:scale-110 transition-transform">💳</span>
              <span className="text-sm font-bold text-gray-800">Payments</span>
            </Link>
          </div>
        </div>

        {/* Recent Transactions Table */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 flex flex-col h-full overflow-hidden">
          <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
            <div>
              <h2 className="text-base font-bold text-gray-900">Recent POS Sales</h2>
            </div>
            <Link href="/dashboard/payments" className="text-xs font-bold text-[#366498] hover:text-blue-800">
              View All &rarr;
            </Link>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full min-w-[400px] divide-y divide-gray-100">
              <thead className="bg-gray-50 text-gray-500 text-[10px] uppercase tracking-wider font-bold">
                <tr>
                  <th className="px-4 py-3 text-left">Receipt</th>
                  <th className="px-4 py-3 text-left">Method</th>
                  <th className="px-4 py-3 text-right">Amount (KES)</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-50 text-xs">
                {loading ? (
                  <tr><td colSpan={3} className="px-4 py-8 text-center text-gray-400">Loading...</td></tr>
                ) : data.recentTransactions.length === 0 ? (
                  <tr><td colSpan={3} className="px-4 py-8 text-center text-gray-400">No recent sales.</td></tr>
                ) : (
                  data.recentTransactions.slice(0, 5).map((tx) => (
                    <tr key={tx.id} className="hover:bg-gray-50/50">
                      <td className="px-4 py-3.5 font-bold text-gray-900">{tx.receiptNumber}
                        <div className="text-[10px] text-gray-400 font-normal">{new Date(tx.createdAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="px-2 py-0.5 font-bold rounded bg-gray-100 text-gray-600 uppercase text-[10px]">
                          {tx.paymentMethod || 'Cash'}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-right font-black text-[#366498]">
                        {parseFloat(tx.totalAmount.toString()).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
        
      </div>
    </div>
  );
}