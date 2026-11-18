'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { apiClient } from '@/lib/apiClient';
import { FileText, Plus, Search, CheckCircle2, Clock, AlertCircle } from 'lucide-react';

interface PurchaseRequest {
  id: number;
  poNumber: string;
  status: string;
  expectedDeliveryDate: string;
  totalCost: number;
  createdAt: string;
  supplierName: string;
}

export default function PurchaseRequestsPage() {
  const [requests, setRequests] = useState<PurchaseRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState('ALL');

  const fetchRequests = async () => {
    try {
      setLoading(true);
      const data = await apiClient('/api/inventory/procurement');
      if (data && Array.isArray(data)) {
        setRequests(data);
      }
    } catch (err) {
      console.error('Failed to fetch purchase requests:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  // 100% crash-proof filtering
  const filteredRequests = requests.filter(r => {
    if (!r) return false;
    const query = (searchTerm || '').toLowerCase();
    const stringified = JSON.stringify(r).toLowerCase();

    if (query && !stringified.includes(query)) return false;

    if (activeTab === 'PENDING' && r.status !== 'pending') return false;
    if (activeTab === 'APPROVED' && r.status !== 'approved' && r.status !== 'CONVERTED_TO_PO') return false;

    return true;
  });

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Purchase Requests & Dispensary Orders</h1>
          <p className="text-gray-500 text-xs sm:text-sm mt-1">Internal pharmaceutical requisitions submitted by lead pharmacists and storekeepers for managerial sign-off.</p>
        </div>
        <Link 
          href="/dashboard/inventory/procurement/requests/new"
          className="w-full sm:w-auto px-6 py-3.5 bg-[#0554F4] hover:bg-blue-700 text-white text-sm font-bold rounded-2xl shadow-md shadow-blue-500/20 transition-all flex items-center justify-center gap-2 flex-shrink-0"
        >
          <Plus className="w-4 h-4" /> Submit Requisition
        </Link>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col lg:flex-row justify-between items-center gap-4 bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 w-full">
        <div className="relative w-full lg:w-[450px]">
          <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400"><Search className="w-4 h-4" /></span>
          <input 
            type="text" 
            value={searchTerm} 
            onChange={(e) => setSearchTerm(e.target.value)} 
            placeholder="Search by requisition #, supplier, or status..." 
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-xs font-medium text-gray-900 focus:ring-2 focus:ring-[#0554F4] outline-none bg-gray-50/50" 
          />
        </div>

        <div className="flex items-center gap-1.5 w-full lg:w-auto justify-start lg:justify-end">
          {['ALL', 'PENDING', 'APPROVED'].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === tab ? 'bg-gray-900 text-white shadow-sm' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[1050px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/80">
              <tr>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">REQUISITION #</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">DEPARTMENT / OUTLET</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">SUPPLIER</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">ESTIMATED COMMITMENT</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">APPROVAL STATUS</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">CREATED DATE</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs font-medium">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-16 text-center text-gray-400 animate-pulse">Syncing purchase pipeline...</td>
                </tr>
              ) : filteredRequests.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-16 text-center text-gray-500">No purchase requisitions found.</td>
                </tr>
              ) : (
                filteredRequests.map((req) => (
                  <tr key={req.id} className="hover:bg-gray-50/50 transition-colors">
                    <td className="px-6 py-4 font-mono font-bold text-gray-900">{req.poNumber}</td>
                    <td className="px-6 py-4">
                      <p className="font-bold text-gray-800">DISPENSARY UNIT</p>
                      <p className="text-[10px] text-gray-400">Main Pharmacy Line</p>
                    </td>
                    <td className="px-6 py-4 font-medium text-gray-700">{req.supplierName || 'General Supplier'}</td>
                    <td className="px-6 py-4 font-mono font-black text-gray-900">
                      KES {Number(req.totalCost || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-3 py-1 inline-flex items-center gap-1.5 rounded-full text-[10px] font-bold ${
                        req.status === 'approved' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                        'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}>
                        {req.status === 'approved' ? <CheckCircle2 className="w-3 h-3"/> : <Clock className="w-3 h-3"/>}
                        {req.status.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-6 py-4 font-mono text-gray-500">
                      {req.createdAt ? new Date(req.createdAt).toLocaleDateString() : '—'}
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button onClick={() => alert(`Inspecting requisition manifest: ${req.poNumber}`)} className="text-[#0554F4] hover:text-blue-800 font-bold text-xs">
                        Inspect &rarr;
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}