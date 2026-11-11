'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

interface AuditSession {
  id: number;
  createdAt: string;
  branch: string;
  auditor: string;
  status: 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
  totalItemsCounted: number;
  varianceValue: number;
  newValues?: any;
}

export default function PhysicalAuditsPage() {
  const [audits, setAudits] = useState<AuditSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedAudit, setSelectedAudit] = useState<AuditSession | null>(null);

  useEffect(() => {
    const fetchAudits = async () => {
      try {
        setLoading(true);
        const res = await fetch(`${API_URL}/api/inventory/audits`);
        
        if (res.ok) {
          const data = await res.json();
          setAudits(Array.isArray(data) ? data : []);
        }
      } catch (error) {
        console.error('Failed to fetch audits:', error);
        setAudits([]);
      } finally {
        setLoading(false);
      }
    };
    fetchAudits();
  }, []);

  const filteredAudits = audits.filter(a => 
    String(a.id).toLowerCase().includes(searchTerm.toLowerCase()) ||
    a.auditor.toLowerCase().includes(searchTerm.toLowerCase()) ||
    a.branch.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 bg-gray-50 min-h-screen">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Physical Audits & Reconciliation</h1>
          <p className="text-gray-500 text-xs sm:text-sm mt-1">Manage pharmacy stocktaking, capture physical counts, and reconcile inventory variances.</p>
        </div>
        <Link 
          href="/dashboard/inventory/audits/new"
          className="w-full sm:w-auto px-6 py-3.5 bg-[#366498] hover:bg-[#23456b] text-white text-sm font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
        >
          <span>📝</span> Start New Audit Session
        </Link>
      </div>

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
                <tr><td colSpan={7} className="px-6 py-16 text-center text-gray-400 font-medium animate-pulse">Loading audit sessions...</td></tr>
              ) : filteredAudits.length === 0 ? (
                <tr><td colSpan={7} className="px-6 py-16 text-center text-gray-500 font-medium">No audit sessions found.</td></tr>
              ) : (
                filteredAudits.map((audit) => {
                  let statusBadge = "bg-gray-100 text-gray-800";
                  if (audit.status === 'APPROVED') statusBadge = "bg-emerald-50 text-emerald-700 border border-emerald-200";
                  if (audit.status === 'PENDING_APPROVAL') statusBadge = "bg-amber-50 text-amber-700 border border-amber-200";
                  if (audit.status === 'REJECTED') statusBadge = "bg-red-50 text-red-700 border border-red-200";
                  if (audit.status === 'DRAFT') statusBadge = "bg-blue-50 text-blue-700 border border-blue-200";

                  return (
                    <tr key={audit.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-6 py-4 font-mono font-bold text-gray-900">AUD-{audit.id}</td>
                      <td className="px-6 py-4">
                        <p className="font-bold text-gray-900">{audit.createdAt ? new Date(audit.createdAt).toLocaleDateString() : 'N/A'}</p>
                        <p className="text-xs text-gray-500 mt-0.5">{audit.branch}</p>
                      </td>
                      <td className="px-6 py-4 font-medium text-gray-700">{audit.auditor}</td>
                      <td className="px-6 py-4 font-black text-gray-900">{audit.totalItemsCounted} <span className="text-xs font-normal text-gray-400">SKUs</span></td>
                      <td className="px-6 py-4 font-black">
                        <span className={audit.varianceValue < 0 ? 'text-red-600' : audit.varianceValue > 0 ? 'text-amber-600' : 'text-emerald-600'}>
                          {audit.varianceValue < 0 ? '' : '+'}{Number(audit.varianceValue).toLocaleString('en-KE', { style: 'currency', currency: 'KES' })}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`px-3 py-1 inline-flex text-xs font-bold rounded-full ${statusBadge}`}>
                          {String(audit.status).replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedAudit(audit);
                          }}
                          className="px-4 py-2 bg-[#366498] hover:bg-[#23456b] text-white rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer"
                        >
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

      {/* Interactive Audit Report & Summary Modal */}
      {selectedAudit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 space-y-6 shadow-2xl border border-gray-100">
            <div className="flex justify-between items-center border-b border-gray-100 pb-4">
              <div>
                <h3 className="text-xl font-black text-gray-900">Audit Report #AUD-{selectedAudit.id}</h3>
                <p className="text-xs text-gray-500 mt-0.5">Generated on {new Date(selectedAudit.createdAt).toLocaleString()}</p>
              </div>
              <button 
                onClick={() => setSelectedAudit(null)}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center font-bold text-gray-700 cursor-pointer"
              >
                &times;
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex justify-between p-3 bg-gray-50 rounded-xl">
                <span className="text-gray-500 font-medium">Branch Location:</span>
                <span className="font-bold text-gray-900">{selectedAudit.branch}</span>
              </div>
              <div className="flex justify-between p-3 bg-gray-50 rounded-xl">
                <span className="text-gray-500 font-medium">Auditor / Operator:</span>
                <span className="font-bold text-gray-900">{selectedAudit.auditor}</span>
              </div>
              <div className="flex justify-between p-3 bg-gray-50 rounded-xl">
                <span className="text-gray-500 font-medium">Total SKUs Counted:</span>
                <span className="font-bold text-gray-900">{selectedAudit.totalItemsCounted} Items</span>
              </div>
              <div className="flex justify-between p-3 bg-gray-50 rounded-xl">
                <span className="text-gray-500 font-medium">Net Financial Variance:</span>
                <span className={`font-black ${selectedAudit.varianceValue < 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                  {Number(selectedAudit.varianceValue).toLocaleString('en-KE', { style: 'currency', currency: 'KES' })}
                </span>
              </div>
              <div className="flex justify-between p-3 bg-gray-50 rounded-xl">
                <span className="text-gray-500 font-medium">Session Status:</span>
                <span className="font-bold text-[#366498]">{selectedAudit.status}</span>
              </div>

              {selectedAudit.newValues && (
                <div className="mt-4 p-4 bg-blue-50/50 border border-blue-100 rounded-2xl space-y-2">
                  <p className="text-xs font-bold text-[#366498] uppercase tracking-wider">Audit Metadata Breakdown</p>
                  <pre className="text-xs font-mono text-gray-700 bg-white p-3 rounded-xl border border-gray-100 overflow-x-auto">
                    {JSON.stringify(selectedAudit.newValues, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            <div className="pt-2">
              <button
                onClick={() => setSelectedAudit(null)}
                className="w-full py-3 bg-[#366498] hover:bg-[#23456b] text-white font-bold rounded-xl shadow-md transition-all cursor-pointer"
              >
                Close Report
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}