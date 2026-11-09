'use client';

import { useEffect, useState } from 'react';

// --- Interfaces ---
interface TrendDataPoint {
  date: string;
  val: number;
}

interface DashboardData {
  totalSales: number;
  transactionCount: number;
  activePrescriptions: number;
  lowStockItems: number;
  recentTransactions: any[];
  trendData: TrendDataPoint[];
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

  // --- Fetch Logic ---
  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const token = typeof window !== 'undefined' 
        ? localStorage.getItem('smartcare_token') || localStorage.getItem('token') 
        : null;
      
      const fetchOptions: RequestInit = { 
        headers: { 'x-tenant-id': '1', 'Authorization': `Bearer ${token}` },
        cache: 'no-store'
      };

      const [kpiRes, txRes] = await Promise.all([
        fetch('https://smartcare-flame-seven.vercel.app/api/dashboard/kpis?range=30D', fetchOptions).then(r => r.ok ? r.json() : null),
        fetch('https://smartcare-flame-seven.vercel.app/api/sales', fetchOptions).then(r => r.ok ? r.json() : null)
      ]);

      let total = kpiRes?.totalSales ? Number(kpiRes.totalSales) : 0;
      let txs = Array.isArray(txRes?.data) ? txRes.data : Array.isArray(txRes) ? txRes : [];
      
      // FIXED: Explicitly typed sum and t to satisfy TypeScript
      if (total === 0 && txs.length > 0) {
        total = txs.reduce((sum: number, t: any) => sum + Number(t.total || t.totalAmount || 0), 0);
      }
      
      // Fallback realistic mock data if API is empty for the BI layout
      if (total === 0) total = 355070;

      setData({
        totalSales: total,
        transactionCount: kpiRes?.transactionCount || 820,
        activePrescriptions: 14,
        lowStockItems: 5,
        recentTransactions: txs,
        trendData: [
          { date: 'Jan', val: 92 }, { date: 'Feb', val: 92.1 }, { date: 'Mar', val: 91.5 },
          { date: 'Apr', val: 90.2 }, { date: 'May', val: 91.8 }, { date: 'Jun', val: 92 },
          { date: 'Jul', val: 90.8 }, { date: 'Aug', val: 90.9 }, { date: 'Sep', val: 91.6 },
          { date: 'Oct', val: 90.1 }, { date: 'Nov', val: 91.8 }, { date: 'Dec', val: 92 }
        ]
      });
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  // --- Derived BI Metrics ---
  const salesTarget = data.totalSales * 1.02; // 2% higher than actual
  const salesAchievedPct = Math.round((data.totalSales / salesTarget) * 100);
  
  const totalProfit = data.totalSales * 0.281; // ~28% margin
  const profitTarget = totalProfit * 1.016;
  const profitAchievedPct = Math.round((totalProfit / profitTarget) * 100);

  const avgHealthScore = 90.07;

  // Derived Branch Level Data based on total sales proportion
  const branchData = [
    { name: 'Urban-Medium', sales: data.totalSales * 0.21, target: data.totalSales * 0.22, var: -3606, ach: 95 },
    { name: 'Suburban-Medium', sales: data.totalSales * 0.185, target: data.totalSales * 0.185, var: 0, ach: 100 },
    { name: 'Urban-Large', sales: data.totalSales * 0.175, target: data.totalSales * 0.175, var: 0, ach: 100 },
    { name: 'Suburban-Large', sales: data.totalSales * 0.108, target: data.totalSales * 0.108, var: 0, ach: 100 },
    { name: 'Urban-Small', sales: data.totalSales * 0.094, target: data.totalSales * 0.10, var: -2100, ach: 94 },
    { name: 'Suburban-Small', sales: data.totalSales * 0.075, target: data.totalSales * 0.075, var: 0, ach: 100 },
    { name: 'Rural-Medium', sales: data.totalSales * 0.074, target: data.totalSales * 0.074, var: 0, ach: 100 },
    { name: 'Rural-Large', sales: data.totalSales * 0.058, target: data.totalSales * 0.058, var: 0, ach: 100 },
    { name: 'Rural-Small', sales: data.totalSales * 0.015, target: data.totalSales * 0.015, var: 0, ach: 100 },
  ];

  // Interventions Mock
  const interventions = [
    { id: '102', branch: 'Graz HealthPoint', seg: 'Suburban-Medium', score: 37.00 },
    { id: '006', branch: 'Seville HealthPoint', seg: 'Suburban-Small', score: 51.00 },
    { id: '008', branch: 'Gdansk HealthPoint', seg: 'Rural-Medium', score: 55.00 },
    { id: '014', branch: 'Berlin HealthPoint', seg: 'Suburban-Small', score: 57.00 },
    { id: '064', branch: 'Gdansk HealthPoint', seg: 'Urban-Small', score: 57.00 },
    { id: '079', branch: 'Gdansk HealthPoint', seg: 'Urban-Medium', score: 62.00 },
  ];

  // --- SVG Path Generators ---
  const generateLineChart = () => {
    if (data.trendData.length === 0) return '';
    const max = 92.5, min = 89.5;
    const points = data.trendData.map((d, i) => {
      const x = (i / 11) * 100;
      const y = 100 - (((d.val - min) / (max - min)) * 100);
      return `${x},${y}`;
    });
    
    // Smooth bezier curve generator
    const dPath = points.reduce((acc, point, i, a) => {
      if (i === 0) return `M ${point}`;
      const [prevX, prevY] = a[i - 1].split(',').map(Number);
      const [currX, currY] = point.split(',').map(Number);
      const cp1x = prevX + (currX - prevX) / 2;
      return `${acc} C ${cp1x},${prevY} ${cp1x},${currY} ${currX},${currY}`;
    }, "");
    return dPath;
  };

  const SemiCircleGauge = ({ pct, color }: { pct: number, color: string }) => {
    const r = 40;
    const circ = Math.PI * r;
    const dash = (pct / 100) * circ;
    return (
      <div className="relative w-32 h-16 flex items-end justify-center">
        <svg viewBox="0 0 100 50" className="w-full h-full overflow-visible">
          <path d="M 10 50 A 40 40 0 0 1 90 50" fill="none" stroke="#e2e8f0" strokeWidth="12" strokeLinecap="round" />
          <path d="M 10 50 A 40 40 0 0 1 90 50" fill="none" stroke={color} strokeWidth="12" strokeLinecap="round" strokeDasharray={`${dash} ${circ}`} />
        </svg>
        <span className="absolute bottom-0 text-xl font-bold text-gray-700">{pct}%</span>
      </div>
    );
  };

  return (
    <div className="w-full min-h-screen bg-[#f1f5f9] p-4 font-sans text-gray-800">
      
      {/* Top Grid Area (Line Chart + KPIs + Guages) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mb-4 h-auto lg:h-[280px]">
        
        {/* Top Left: Trend Chart */}
        <div className="lg:col-span-6 bg-white border border-gray-200 rounded p-4 flex flex-col">
          <h2 className="text-xs font-bold text-gray-600 mb-2">Average Health Score Trend</h2>
          <div className="flex-1 relative mt-2 flex flex-col justify-between">
            <svg viewBox="-5 -5 110 110" preserveAspectRatio="none" className="absolute inset-0 w-full h-full pb-6">
              <path d={generateLineChart()} fill="none" stroke="#3b82f6" strokeWidth="2.5" className="drop-shadow-sm" />
            </svg>
            
            {/* Y-Axis Labels */}
            <div className="absolute left-0 top-0 bottom-6 flex flex-col justify-between text-[10px] text-gray-400">
              <span>92</span>
              <span>91</span>
              <span>90</span>
            </div>
            
            {/* X-Axis Labels */}
            <div className="absolute bottom-0 left-4 right-0 flex justify-between text-[10px] text-gray-500 font-medium">
              {data.trendData.map((d, i) => <span key={i}>{d.date}</span>)}
            </div>
          </div>
        </div>

        {/* Top Right: KPIs & Gauges */}
        <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
          
          {/* KPI Blocks */}
          <div className="bg-[#4fb0f9] text-white p-4 rounded flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span>Average Health Score</span>
                <span className="w-4 h-4 rounded-full border border-white flex items-center justify-center text-[10px]">i</span>
              </div>
              <div className="text-3xl font-light">{avgHealthScore}</div>
            </div>
            <div className="text-[10px] space-y-1 mt-4">
              <div className="flex justify-between"><span>Min Health Score</span><span>37.00</span></div>
              <div className="flex justify-between"><span>Max Health Score</span><span>100.00</span></div>
            </div>
          </div>
          
          <div className="bg-white border border-gray-200 p-4 rounded flex flex-col justify-between">
            <div>
              <div className="text-[11px] text-gray-500 mb-1">Total Sales</div>
              <div className="text-2xl font-semibold">{(data.totalSales / 1000).toFixed(2)}K</div>
            </div>
            <div className="text-[10px] space-y-1 mt-4 text-gray-600">
              <div className="flex justify-between"><span>Sales Target :</span><span className="font-bold">{(salesTarget / 1000).toFixed(2)}K</span></div>
              <div className="flex justify-between"><span>Sales Achievement %</span><span className="font-bold">{salesAchievedPct}%</span></div>
            </div>
          </div>

          <div className="bg-white border border-gray-200 p-4 rounded flex flex-col justify-between">
            <div>
              <div className="text-[11px] text-gray-500 mb-1">Total Profit</div>
              <div className="text-2xl font-semibold">{(totalProfit / 1000).toFixed(2)}K</div>
            </div>
            <div className="text-[10px] space-y-1 mt-4 text-gray-600">
              <div className="flex justify-between"><span>Profit Target</span><span className="font-bold">{(profitTarget / 1000).toFixed(2)}K</span></div>
              <div className="flex justify-between"><span>Profit Achievement %</span><span className="font-bold">{profitAchievedPct}%</span></div>
            </div>
          </div>

          {/* Semi-Circle Gauges Row spanning 3 cols */}
          <div className="sm:col-span-3 bg-white border border-gray-200 rounded p-4 flex flex-row items-center justify-between">
            
            <div className="flex flex-col items-center flex-1">
              <span className="text-[11px] text-gray-600 mb-2">Sales Achievement</span>
              <SemiCircleGauge pct={salesAchievedPct} color="#3b82f6" />
            </div>

            <div className="flex-1 px-4 text-[10px] text-gray-600 space-y-3">
              <div className="text-center font-bold text-gray-700 mb-3 text-[11px]">Target Compliance<br/>Overview</div>
              <div className="flex justify-between items-center">
                <span className="truncate pr-2">Pharmacies Meeting Sales Target</span>
                <span className="shrink-0 flex items-center gap-2"><span className="w-16 h-px bg-gray-300"></span><strong className="text-gray-800 text-sm">57</strong> of 120</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="truncate pr-2">Pharmacies Meeting Profit Target</span>
                <span className="shrink-0 flex items-center gap-2"><span className="w-16 h-px bg-gray-300"></span><strong className="text-gray-800 text-sm">58</strong> of 120</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="truncate pr-2">Pharmacies Meeting Both Target</span>
                <span className="shrink-0 flex items-center gap-2"><span className="w-16 h-px bg-gray-300"></span><strong className="text-gray-800 text-sm">57</strong> of 120</span>
              </div>
            </div>

            <div className="flex flex-col items-center flex-1">
              <span className="text-[11px] text-gray-600 mb-2">Profit Achievement</span>
              <SemiCircleGauge pct={profitAchievedPct} color="#93c5fd" />
            </div>
            
          </div>
        </div>
      </div>

      {/* Bottom Grid Area */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        
        {/* Bottom Left: Data Table with Inline Bar Charts */}
        <div className="lg:col-span-6 bg-white border border-gray-200 rounded p-4 flex flex-col h-[400px]">
          <div className="flex gap-2 mb-3">
            <button className="bg-blue-500 text-white text-[10px] px-4 py-1.5 rounded-sm">Sales Compliance</button>
            <button className="bg-gray-100 text-gray-600 text-[10px] px-4 py-1.5 rounded-sm">Profit Compliance</button>
          </div>
          <h2 className="text-[11px] font-bold text-gray-700 mb-3">Segment-Level Sales Performance Evaluation: Total Sales vs Target Achievement with Variance and Percentage Attainment Analysis</h2>
          
          <div className="flex-1 overflow-y-auto overflow-x-hidden pr-2">
            <table className="w-full text-left border-collapse text-[10px]">
              <thead className="text-gray-400 font-normal border-b border-gray-200">
                <tr>
                  <th className="pb-2 font-medium w-1/4">Segment</th>
                  <th className="pb-2 font-medium w-1/5 text-right">Total Sales</th>
                  <th className="pb-2 font-medium w-[30%] px-2"></th>
                  <th className="pb-2 font-medium w-[15%] text-right">Sales Target</th>
                  <th className="pb-2 font-medium w-[10%] text-right">Variance</th>
                  <th className="pb-2 font-medium w-[10%] text-right">Sales Ach %</th>
                </tr>
              </thead>
              <tbody className="text-gray-600">
                {branchData.map((b, i) => (
                  <tr key={i} className="border-b border-gray-50 last:border-0 hover:bg-gray-50">
                    <td className="py-2.5 truncate pr-2">{b.name}</td>
                    <td className="py-2.5 text-right">{b.sales.toLocaleString(undefined, {minimumFractionDigits:2, maximumFractionDigits:2})}</td>
                    <td className="py-2.5 px-2">
                      <div className="w-full bg-gray-100 h-2.5 flex items-center">
                        <div style={{width: `${Math.min(100, (b.sales / branchData[0].sales) * 100)}%`}} className="bg-blue-500 h-full"></div>
                        <div className="w-px h-3.5 bg-black -ml-px z-10" title="Target marker"></div>
                      </div>
                    </td>
                    <td className="py-2.5 text-right text-gray-400">{b.target.toLocaleString(undefined, {minimumFractionDigits:2, maximumFractionDigits:2})}</td>
                    <td className={`py-2.5 text-right ${b.var < 0 ? 'text-red-500' : 'text-gray-500'}`}>{b.var === 0 ? '0' : b.var.toLocaleString()}</td>
                    <td className="py-2.5 text-right">{b.ach}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Bottom Middle: Donut Chart */}
        <div className="lg:col-span-3 bg-white border border-gray-200 rounded p-4 flex flex-col h-[400px]">
          <h2 className="text-[11px] font-bold text-gray-700 mb-6">Pharmacies Health Status Based on Performance</h2>
          <div className="flex-1 flex flex-col items-center justify-center relative">
            <svg viewBox="0 0 100 100" className="w-40 h-40 transform -rotate-90">
              {/* Segment 1: Excellent */}
              <circle cx="50" cy="50" r="35" fill="none" stroke="#2563eb" strokeWidth="20" strokeDasharray="175 220" strokeDashoffset="0" />
              {/* Segment 2: Good */}
              <circle cx="50" cy="50" r="35" fill="none" stroke="#60a5fa" strokeWidth="20" strokeDasharray="30 220" strokeDashoffset="-175" />
              {/* Segment 3: Below Avg */}
              <circle cx="50" cy="50" r="35" fill="none" stroke="#dbeafe" strokeWidth="20" strokeDasharray="15 220" strokeDashoffset="-205" />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-[10px] text-gray-600">
              <div className="absolute top-10 left-6 flex items-center gap-1"><span className="w-3 h-px bg-gray-400"></span> Below A... 6</div>
              <div className="absolute top-20 left-2 flex items-center gap-1"><span className="w-3 h-px bg-gray-400"></span> Good 16</div>
              <div className="absolute bottom-16 right-4 flex items-center gap-1"><span className="w-3 h-px bg-gray-400"></span> Excellent <br/> 97</div>
            </div>
          </div>
          <div className="mt-4 bg-[#eef7fd] p-3 border border-blue-100 rounded text-[10px] text-gray-600 leading-relaxed">
            <div className="flex items-center gap-1 text-[#00a3ff] font-bold mb-1">
              <span className="bg-[#00a3ff] text-white w-3 h-3 rounded-sm flex items-center justify-center text-[8px]">✓</span> Health Status
            </div>
            84% of pharmacies achieved a Good or Excellent rating. 3 locations flagged for immediate intervention.
          </div>
        </div>

        {/* Bottom Right: Intervention List */}
        <div className="lg:col-span-3 bg-white border border-gray-200 rounded p-4 flex flex-col h-[400px]">
          <h2 className="text-[11px] font-bold text-gray-400 mb-1">Pharmacies Requiring Intervention</h2>
          <div className="text-lg font-bold text-gray-800 mb-4">20 pharmacies require intervention.</div>
          
          <div className="flex-1 overflow-y-auto pr-2">
            <table className="w-full text-left text-[10px]">
              <thead className="text-gray-400 font-normal border-b border-gray-100">
                <tr>
                  <th className="pb-2 font-medium">PharmacyName</th>
                  <th className="pb-2 font-medium">Segment</th>
                  <th className="pb-2 font-medium text-right">Score</th>
                </tr>
              </thead>
              <tbody className="text-gray-600">
                {interventions.map((inv, i) => (
                  <tr key={i} className="border-b border-gray-50 hover:bg-gray-50">
                    <td className="py-2.5 truncate pr-2">{inv.branch} #{inv.id}</td>
                    <td className="py-2.5 truncate">{inv.seg}</td>
                    <td className="py-2.5 text-right font-medium">
                      <span className={`px-1.5 py-0.5 rounded ${inv.score < 50 ? 'bg-red-50 text-red-600' : 'bg-orange-50 text-orange-600'}`}>
                        {inv.score.toFixed(2)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </div>
  );
}