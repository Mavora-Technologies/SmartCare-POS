'use client';

import { useEffect, useState, JSX } from 'react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

interface AuditLog {
  id: number;
  userId?: number;
  user_id?: number;
  branchId?: number;
  action: string;
  recordType?: string;
  record_type?: string;
  recordId?: number | null;
  record_id?: number | null;
  details?: any;
  createdAt?: string;
  created_at?: string;
}

export default function AuditPage(): JSX.Element {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchLogs = async () => {
    try {
      setLoading(true);
      const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') || localStorage.getItem('token') : null;
      const user = typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('smartcare_user') || '{}') : {};
      
      const response = await fetch(`${API_URL}/api/audit`, {
        headers: { 
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': String(user.tenantId || '1'),
          'x-branch-id': String(user.branchId || '1')
        },
      });
      
      if (!response.ok) throw new Error('Failed to fetch audit logs');
      
      const data = await response.json();
      setLogs(Array.isArray(data) ? data : data.data || data.logs || []);
    } catch (error) {
      console.error('Error fetching audit logs:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  const safeLogs = Array.isArray(logs) ? logs : [];

  return (
    <div className="p-6 space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Database Audit Logs & Trails</h1>
          <p className="text-gray-500 text-sm mt-1">Automatic, database-level tracking capturing absolute every change across tables.</p>
        </div>
        <div className="flex items-center gap-3">
          <button 
            onClick={fetchLogs}
            className="bg-gray-50 text-gray-700 px-5 py-3 rounded-xl shadow-sm border border-gray-200 hover:bg-gray-100 text-sm font-bold transition-all"
          >
            🔄 Refresh Trails
          </button>
          <button 
            onClick={() => window.print()}
            className="bg-[#366498] text-white px-5 py-3 rounded-xl shadow-sm hover:bg-[#23456b] text-sm font-bold transition-all"
          >
            Export Logs Report
          </button>
        </div>
      </div>

      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="min-w-[950px] w-full divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/80">
              <tr>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Timestamp</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Action</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Database Table</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Record ID</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Row State Snapshot / Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-16 text-center text-gray-400 font-bold animate-pulse">Loading database audit trails...</td>
                </tr>
              ) : safeLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-20 text-center text-gray-500">
                    <span className="text-4xl opacity-50 block mb-2">📋</span>
                    <h3 className="font-bold text-gray-900">No database activity recorded yet</h3>
                    <p className="text-xs text-gray-400 mt-1">Any inserts, updates, or deletes on medicines, sales, users, or inventory will be logged here automatically.</p>
                  </td>
                </tr>
              ) : (
                safeLogs.map((log) => {
                  const date = log.createdAt || log.created_at;
                  const recordType = log.recordType || log.record_type;
                  const recordId = log.recordId || log.record_id;

                  const action = (log.action || '').toUpperCase();
                  let badgeClass = "bg-gray-100 text-gray-800 border border-gray-200";
                  if (action === 'CREATE') badgeClass = "bg-emerald-50 text-emerald-700 border border-emerald-200";
                  if (action === 'UPDATE') badgeClass = "bg-blue-50 text-blue-700 border border-blue-200";
                  if (action === 'DELETE') badgeClass = "bg-red-50 text-red-700 border border-red-200";

                  return (
                    <tr key={log.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-6 py-4 text-gray-600 font-medium whitespace-nowrap">
                        {date ? new Date(date).toLocaleString([], { dateStyle: 'short', timeStyle: 'medium' }) : '-'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`px-3 py-1 inline-flex text-xs font-bold rounded-full ${badgeClass}`}>
                          {action}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-gray-900 font-bold uppercase tracking-wide whitespace-nowrap">
                        {recordType || '-'}
                      </td>
                      <td className="px-6 py-4 font-mono text-gray-500 whitespace-nowrap">
                        #{recordId || 'N/A'}
                      </td>
                      <td className="px-6 py-4 text-xs text-gray-600 font-mono max-w-md truncate">
                        {log.details ? JSON.stringify(log.details) : 'No payload snapshot'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}