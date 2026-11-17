'use client';

import { useEffect, useState, JSX } from 'react';
import { Loader2, Download, Calendar, ShieldAlert } from 'lucide-react';

interface ReportData {
  type: string;
  title: string;
  columns: string[];
  rows: string[][];
}

const reportConfigs: Record<string, { path: string; title: string }> = {
  sales: { path: 'sales-summary', title: 'Detailed Sales Summary' },
  financial: { path: 'financial-profit', title: 'Financial & Gross Profit' },
  insurance: { path: 'insurance-claims', title: 'Insurance Claims' },
  inventory: { path: 'inventory-expiry', title: 'Inventory & Expiry' }
};

export default function ReportsPage(): JSX.Element {
  const [reportType, setReportType] = useState<string>('sales');
  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  
  const [startDate, setStartDate] = useState<string>(
    new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0]
  );
  const [endDate, setEndDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  );

  const fetchReport = async () => {
    try {
      setLoading(true);
      setError('');
      
      const config = reportConfigs[reportType];
      
      const token = localStorage.getItem('token');
      const userStr = localStorage.getItem('user');
      
      // Destroy any stale tenant ID lingering from a previous session
      localStorage.removeItem('tenantId'); 

      // Extract the TRUE tenant ID exclusively from the active user object
      let realTenantId = null;
      if (userStr) {
        try {
          const user = JSON.parse(userStr);
          realTenantId = user.tenantId || user.tenant_id; 
        } catch (e) {
          console.error("User parsing failed");
        }
      }

      if (!token || !realTenantId) {
        throw new Error('Authentication required. Missing secure tenant context.');
      }

      const headers: HeadersInit = {
        'Authorization': `Bearer ${token}`,
        'x-tenant-id': String(realTenantId) // Guaranteed to be the NEW company
      };

      const response = await fetch(`https://smartcare-flame-seven.vercel.app/api/reports/${config.path}?startDate=${startDate}&endDate=${endDate}`, {
        headers
      });
      
      const rawData = await response.json();
      
      if (!response.ok) {
        throw new Error(rawData.error || 'Failed to generate report');
      }
      
      if (Array.isArray(rawData) && rawData.length > 0) {
        const columns = Object.keys(rawData[0]).map(key => 
          key.replace(/_/g, ' ').replace(/\b\w/g, char => char.toUpperCase())
        );
        
        const rows = rawData.map(item => Object.values(item).map(val => val !== null && val !== undefined ? String(val) : '-'));
        
        setReport({
          type: reportType,
          title: config.title,
          columns,
          rows
        });
      } else {
        setReport({
          type: reportType,
          title: config.title,
          columns: [],
          rows: []
        });
      }
    } catch (err: any) {
      console.error('Error fetching report:', err);
      setError(err.message || 'Could not connect to backend server.');
      setReport(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReport();
  }, [reportType]);

  const handleExportCSV = () => {
    if (!report || report.rows.length === 0) return;
    
    const csvContent = [
      report.columns.join(','),
      ...report.rows.map(row => row.map(val => `"${String(val).replace(/"/g, '""')}"`).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `SmartCare_${report.type}_${startDate}_to_${endDate}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="w-full min-h-screen bg-gray-50/30">
      <div className="w-full max-w-[1600px] mx-auto animate-fadeIn p-4 sm:p-6 lg:p-8 space-y-6 sm:space-y-8">
        
        <div className="bg-white p-6 sm:p-8 rounded-2xl lg:rounded-3xl shadow-sm border border-gray-100 flex flex-col xl:flex-row xl:items-center justify-between gap-6 relative overflow-hidden">
          <div className="absolute top-0 right-0 -mt-4 -mr-4 w-32 h-32 bg-[#366498]/5 rounded-full blur-3xl pointer-events-none"></div>
          
          <div className="relative z-10">
            <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Enterprise Reports</h1>
            <p className="text-sm sm:text-base text-gray-500 mt-1.5 font-medium">Generate, view, and export operational and financial reports.</p>
          </div>

          <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-4 relative z-10">
            <div className="flex flex-col sm:flex-row items-center gap-2 bg-gray-50 border border-gray-200 rounded-xl p-1.5 shadow-sm w-full sm:w-auto">
              <div className="flex items-center w-full sm:w-auto pl-3 py-2 sm:py-0 bg-white sm:bg-transparent rounded-lg sm:rounded-none">
                <Calendar className="h-4 w-4 text-gray-400 mr-2" />
                <input 
                  type="date" 
                  value={startDate} 
                  onChange={(e) => setStartDate(e.target.value)}
                  className="bg-transparent border-none text-sm font-bold text-gray-700 focus:ring-0 cursor-pointer w-full outline-none"
                />
              </div>
              <span className="text-gray-300 font-bold hidden sm:block">→</span>
              <div className="flex items-center w-full sm:w-auto px-3 sm:px-0 py-2 sm:py-0 bg-white sm:bg-transparent rounded-lg sm:rounded-none">
                <Calendar className="h-4 w-4 text-gray-400 mr-2 sm:hidden" />
                <input 
                  type="date" 
                  value={endDate} 
                  onChange={(e) => setEndDate(e.target.value)}
                  className="bg-transparent border-none text-sm font-bold text-gray-700 focus:ring-0 cursor-pointer w-full outline-none"
                />
              </div>
              <button 
                onClick={fetchReport}
                className="w-full sm:w-auto mt-2 sm:mt-0 ml-0 sm:ml-2 px-4 py-2 bg-[#366498] text-white text-xs font-bold rounded-lg hover:bg-[#2a4d75] transition-colors shadow-sm"
              >
                Apply Filter
              </button>
            </div>

            <button
              onClick={handleExportCSV}
              disabled={!report || loading || report.rows.length === 0}
              className="w-full sm:w-auto px-5 py-3 bg-[#62C02A] hover:bg-[#57ad25] text-white text-sm font-bold rounded-xl shadow-md transition-all disabled:opacity-50 flex items-center justify-center gap-2"
            >
              <Download className="h-4 w-4" /> Export CSV
            </button>
          </div>
        </div>

        <div className="flex overflow-x-auto custom-scrollbar gap-2 pb-2 w-full snap-x">
          {[
            { id: 'sales', label: 'Detailed Sales Summary' },
            { id: 'financial', label: 'Financial & Gross Profit' },
            { id: 'insurance', label: 'Insurance Claims' },
            { id: 'inventory', label: 'Inventory & Expiry' }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setReportType(tab.id)}
              className={`snap-start px-6 py-3 rounded-full text-sm font-bold whitespace-nowrap transition-all shadow-sm border ${
                reportType === tab.id 
                  ? 'bg-[#366498] text-white border-[#366498] ring-4 ring-[#366498]/10' 
                  : 'bg-white text-gray-600 hover:bg-gray-50 border-gray-200 hover:border-gray-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded-xl shadow-sm flex items-center gap-3">
            <ShieldAlert className="h-5 w-5 text-red-600 shrink-0" />
            <p className="text-sm font-bold text-red-700">{error}</p>
          </div>
        )}

        <div className="bg-white rounded-2xl lg:rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden flex flex-col">
          <div className="p-5 sm:p-6 border-b border-gray-100 bg-gray-50/50 flex flex-col sm:flex-row justify-between sm:items-center gap-4">
            <h3 className="font-black text-gray-900 text-lg lg:text-xl">{report?.title || 'Report Details'}</h3>
            <span className="text-xs font-semibold text-gray-600 bg-white border border-gray-200 px-4 py-1.5 rounded-full w-fit shadow-sm">
              Showing records for: <span className="font-bold text-gray-900">{startDate}</span> to <span className="font-bold text-gray-900">{endDate}</span>
            </span>
          </div>

          {loading ? (
            <div className="p-16 sm:p-32 flex flex-col items-center justify-center gap-4 text-gray-500">
              <Loader2 className="h-10 w-10 animate-spin text-[#366498]" />
              <div className="text-center">
                <p className="text-base font-bold text-gray-700">Compiling secure report data...</p>
                <p className="text-sm text-gray-400 mt-1">Applying multi-tenant isolation protocols</p>
              </div>
            </div>
          ) : report && report.rows.length > 0 ? (
            <div className="w-full overflow-x-auto custom-scrollbar">
              <table className="w-full text-left border-collapse min-w-[1000px]">
                <thead className="bg-gray-50/90 backdrop-blur-sm border-b border-gray-200">
                  <tr>
                    {report.columns.map((col, index) => (
                      <th key={index} className="px-6 py-4 text-xs font-extrabold text-gray-500 uppercase tracking-wider whitespace-nowrap">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {report.rows.map((row, rowIndex) => (
                    <tr key={rowIndex} className="hover:bg-gray-50/60 transition-colors">
                      {row.map((cell, cellIndex) => (
                        <td key={cellIndex} className={`px-6 py-4 text-sm whitespace-nowrap ${cellIndex === 0 ? 'font-bold text-gray-900' : 'text-gray-600 font-medium'}`}>
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-16 sm:p-32 text-center flex flex-col items-center justify-center">
              <div className="p-4 bg-gray-50 rounded-full mb-4">
                <span className="text-4xl opacity-50">📄</span>
              </div>
              <p className="text-lg font-bold text-gray-800">No records found</p>
              <p className="text-sm text-gray-500 mt-1 max-w-sm">Try adjusting your date filters for this report type to expand the search range.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}