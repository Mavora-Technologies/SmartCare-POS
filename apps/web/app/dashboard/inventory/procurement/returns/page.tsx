'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

interface ReturnRecord {
  id: string;
  reference: string;
  supplier: string;
  medicineName: string;
  batchNumber: string;
  quantity: number;
  reason: 'DAMAGED' | 'EXPIRED' | 'INCORRECT_SUPPLY' | 'REJECTED_GOODS';
  relatedPO: string;
  returnDate: string;
  status: 'PENDING_APPROVAL' | 'APPROVED' | 'DISPATCHED' | 'REJECTED';
}

export default function SupplierReturnsPage() {
  const [returns, setReturns] = useState<ReturnRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    const fetchReturns = async () => {
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') || localStorage.getItem('token') : null;
        // In reality this points to your specific returns route. Using movements endpoint as placeholder based on your schema.
        const res = await fetch('/api/inventory/movements?type=return', {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (res.ok) {
          const data = await res.json();
          const mapped = data.filter((r:any) => r.type === 'return').map((r: any) => ({
             id: r.id,
             reference: r.reference || `RET-${r.id}`,
             supplier: 'Supplier System Data', 
             medicineName: r.medicineName,
             batchNumber: r.batchNumber,
             quantity: Math.abs(r.quantityChange),
             reason: 'DAMAGED', 
             relatedPO: 'N/A',
             returnDate: r.timestamp,
             status: 'PENDING_APPROVAL'
          }));
          setReturns(mapped);
        }
      } catch (error) {
        console.error('Failed to fetch returns:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchReturns();
  }, []);

  const filteredReturns = returns.filter(r => 
    (r.reference || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (r.supplier || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (r.medicineName || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 bg-gray-50 min-h-screen animate-fadeIn">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Supplier Returns</h1>
          <p className="text-gray-500 text-xs sm:text-sm mt-1">Manage return logistics for damaged, expired, or incorrectly supplied stock.</p>
        </div>
        <Link 
          href="/dashboard/inventory/procurement/returns/new"
          className="w-full sm:w-auto px-6 py-3.5 bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
        >
          <span>📦</span> Initiate Return
        </Link>
      </div>

      <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4 bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 w-full">
        <div className="relative w-full md:w-96">
          <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">🔍</span>
          <input type="text" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search by ref, supplier, or medicine..." className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:ring-2 focus:ring-[#366498] outline-none bg-gray-50/50" />
        </div>
      </div>

      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[1000px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/80">
              <tr>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Return Ref & Date</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Supplier & PO</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Medicine & Batch</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Quantity</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Reason</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {loading ? (
                <tr><td colSpan={6} className="px-6 py-16 text-center text-gray-400 font-medium animate-pulse">Loading returns...</td></tr>
              ) : filteredReturns.length === 0 ? (
                <tr><td colSpan={6} className="px-6 py-16 text-center text-gray-500 font-medium">No return records found.</td></tr>
              ) : (
                filteredReturns.map((ret) => {
                  let statusBadge = "bg-gray-100 text-gray-800";
                  if (ret.status === 'DISPATCHED') statusBadge = "bg-blue-50 text-blue-700 border border-blue-200";
                  if (ret.status === 'APPROVED') statusBadge = "bg-emerald-50 text-emerald-700 border border-emerald-200";
                  if (ret.status === 'PENDING_APPROVAL') statusBadge = "bg-amber-50 text-amber-700 border border-amber-200";
                  if (ret.status === 'REJECTED') statusBadge = "bg-red-50 text-red-700 border border-red-200";

                  return (
                    <tr key={ret.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-6 py-4">
                        <p className="font-bold font-mono text-gray-900">{ret.reference}</p>
                        <p className="text-xs text-gray-500 mt-0.5">{ret.returnDate ? new Date(ret.returnDate).toLocaleDateString() : 'N/A'}</p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-bold text-gray-800">{ret.supplier}</p>
                        <p className="text-xs font-mono text-blue-600 mt-0.5">PO: {ret.relatedPO}</p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-bold text-gray-900">{ret.medicineName}</p>
                        <p className="text-xs text-gray-500 font-mono mt-0.5">Batch: {ret.batchNumber}</p>
                      </td>
                      <td className="px-6 py-4 font-black text-gray-900">
                        {ret.quantity} <span className="text-xs font-normal text-gray-400">units</span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-[10px] font-black tracking-wider uppercase text-gray-600 bg-gray-100 px-2 py-1 rounded-md border border-gray-200">
                          {(ret.reason || 'UNKNOWN').replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`px-3 py-1 inline-flex text-[10px] font-black tracking-wider uppercase rounded-full ${statusBadge}`}>
                          {(ret.status || 'PENDING_APPROVAL').replace('_', ' ')}
                        </span>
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