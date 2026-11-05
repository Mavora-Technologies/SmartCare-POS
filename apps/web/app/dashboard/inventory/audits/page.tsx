'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

interface AuditSession {
  id: string;
  date: string;
  branch: string;
  auditor: string;
  status: 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  totalItemsCounted: number;
  varianceValue: number;
}

export default function PhysicalAuditsPage() {
  const [audits, setAudits] = useState<AuditSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    // Simulating database fetch with resilient fallback
    setTimeout(() => {
      setAudits([
        { id: 'AUD-2026-11-001', date: '2026-11-01', branch: 'Central Pharmacy Store', auditor: 'Jane Doe', status: 'APPROVED', totalItemsCounted: 450, varianceValue: -1250.00 },
        { id: 'AUD-2026-11-002', date: '2026-11-04', branch: 'Central Pharmacy Store', auditor: 'John Kamau', status: 'PENDING_APPROVAL', totalItemsCounted: 120, varianceValue: -450.50 },
        { id: 'AUD-2026-11-003', date: '2026-11-05', branch: 'Central Pharmacy Store', auditor: 'Sarah Wangari', status: 'DRAFT', totalItemsCounted: 35, varianceValue: 0.00 },
      ]);
      setLoading(false);
    }, 600);
  }, []);

  const filteredAudits = audits.filter(a => 
    a.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
    a.auditor.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 bg-gray-50 min-h-screen animate-fadeIn">
      
      {/* Header Section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Physical Audits & Reconciliation</h1>
          <p className="text-gray-500 text-xs sm:text-sm mt-1">Manage pharmacy stocktaking, capture physical counts, and reconcile inventory variances.</p>
        </div>
        
        {/* FIXED: Converted button to Link to route to the new audit page */}
        <Link 
          href="/dashboard/inventory/audits/new"
          className="w-full sm:w-auto px-6 py-3.5 bg-[#366498] hover:bg-[#23456b] text-white text-sm font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
        >
          <span>📝</span> Start New Audit Session
        </Link>
      </div>

      {/* Control Bar */}
      <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4 bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 w-full">
        <div className="relative w-full md:w-96">
          <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">🔍</span>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by Audit ID or Auditor Name..."
            className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:ring-2 focus:ring-[#366498] outline-none bg-gray-50/50"
          />
        </div>
      </div>

      {/* Main Table Section */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[900px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/80">
              <tr>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Audit Reference</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Date & Branch</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Auditor</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Items Counted</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Variance (KES)</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Status</th>
                <th className="px-6 py-4 text-right text-xs font-bold text-gray-500 uppercase tracking-wider">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-16 text-center text-gray-400 font-medium animate-pulse">
                    Loading audit sessions...
                  </td>
                </tr>
              ) : filteredAudits.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-16 text-center text-gray-500 font-medium">
                    No audit sessions found matching your criteria.
                  </td>
                </tr>
              ) : (
                filteredAudits.map((audit) => {
                  let statusBadge = "bg-gray-100 text-gray-800";
                  if (audit.status === 'APPROVED') statusBadge = "bg-emerald-50 text-emerald-700 border border-emerald-200";
                  if (audit.status === 'PENDING_APPROVAL') statusBadge = "bg-amber-50 text-amber-700 border border-amber-200";
                  if (audit.status === 'REJECTED') statusBadge = "bg-red-50 text-red-700 border border-red-200";
                  if (audit.status === 'DRAFT') statusBadge = "bg-blue-50 text-blue-700 border border-blue-200";

                  return (
                    <tr key={audit.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-6 py-4 font-mono font-bold text-gray-900">{audit.id}</td>
                      <td className="px-6 py-4">
                        <p className="font-bold text-gray-900">{new Date(audit.date).toLocaleDateString()}</p>
                        <p className="text-xs text-gray-500 mt-0.5">{audit.branch}</p>
                      </td>
                      <td className="px-6 py-4 font-medium text-gray-700">{audit.auditor}</td>
                      <td className="px-6 py-4 font-black text-gray-900">{audit.totalItemsCounted} <span className="text-xs font-normal text-gray-400">SKUs</span></td>
                      <td className="px-6 py-4 font-black">
                        <span className={audit.varianceValue < 0 ? 'text-red-600' : audit.varianceValue > 0 ? 'text-amber-600' : 'text-emerald-600'}>
                          {audit.varianceValue < 0 ? '' : '+'}{audit.varianceValue.toLocaleString('en-KE', { style: 'currency', currency: 'KES' })}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`px-3 py-1 inline-flex text-xs font-bold rounded-full ${statusBadge}`}>
                          {audit.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold transition-all shadow-sm">
                          {audit.status === 'DRAFT' ? 'Resume Audit' : 'View Report'}
                        </button>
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