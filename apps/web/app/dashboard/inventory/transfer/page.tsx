'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

interface BranchTransfer {
  id: string;
  date: string;
  sourceBranch: string;
  destinationBranch: string;
  medicineName: string;
  batchNumber: string;
  quantity: number;
  status: 'PENDING' | 'APPROVED' | 'DISPATCHED' | 'RECEIVED' | 'REJECTED';
  requestedBy: string;
}

export default function BranchTransfersPage() {
  const [transfers, setTransfers] = useState<BranchTransfer[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    const fetchTransfers = async () => {
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') || localStorage.getItem('token') : null;
        // Pointing to movements API to fetch branch_transfer movement types
        const res = await fetch('/api/inventory/movements?type=branch_transfer', {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (res.ok) {
          const data = await res.json();
          const mapped = data.filter((m:any) => m.type === 'branch_transfer').map((m: any) => ({
             id: m.reference,
             date: m.timestamp,
             sourceBranch: 'Central Pharmacy', 
             destinationBranch: m.notes || 'Destination',
             medicineName: m.medicineName,
             batchNumber: m.batchNumber,
             quantity: Math.abs(m.quantityChange),
             status: 'DISPATCHED',
             requestedBy: m.user
          }));
          setTransfers(mapped);
        }
      } catch (error) {
        console.error('Failed to fetch transfers:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchTransfers();
  }, []);

  const filteredTransfers = transfers.filter(t => 
    t.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
    t.medicineName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    t.destinationBranch.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 bg-gray-50 min-h-screen animate-fadeIn">
      
      {/* Header Section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Branch Transfers</h1>
          <p className="text-gray-500 text-xs sm:text-sm mt-1">Manage and track internal medicine transfers between pharmacy branches.</p>
        </div>
        <Link 
          href="/dashboard/inventory/transfer/new"
          className="w-full sm:w-auto px-6 py-3.5 bg-[#366498] hover:bg-[#23456b] text-white text-sm font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
        >
          <span>⇌</span> Request New Transfer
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
            placeholder="Search by Transfer ID, Branch, or Medicine..."
            className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:ring-2 focus:ring-[#366498] outline-none bg-gray-50/50"
          />
        </div>
      </div>

      {/* Main Table Section */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[1000px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/80">
              <tr>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Transfer ID & Date</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Route (From &rarr; To)</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Medicine & Batch</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Quantity</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Status</th>
                <th className="px-6 py-4 text-right text-xs font-bold text-gray-500 uppercase tracking-wider">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center text-gray-400 font-medium animate-pulse">
                    Loading transfer records...
                  </td>
                </tr>
              ) : filteredTransfers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center text-gray-500 font-medium">
                    No branch transfers found matching your criteria.
                  </td>
                </tr>
              ) : (
                filteredTransfers.map((transfer) => {
                  let statusBadge = "bg-gray-100 text-gray-800";
                  if (transfer.status === 'RECEIVED') statusBadge = "bg-emerald-50 text-emerald-700 border border-emerald-200";
                  if (transfer.status === 'DISPATCHED') statusBadge = "bg-blue-50 text-blue-700 border border-blue-200";
                  if (transfer.status === 'PENDING') statusBadge = "bg-amber-50 text-amber-700 border border-amber-200";
                  if (transfer.status === 'REJECTED') statusBadge = "bg-red-50 text-red-700 border border-red-200";

                  return (
                    <tr key={transfer.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-6 py-4">
                        <p className="font-mono font-bold text-gray-900">{transfer.id}</p>
                        <p className="text-xs text-gray-500 mt-0.5">{new Date(transfer.date).toLocaleDateString()}</p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-bold text-gray-700">{transfer.sourceBranch}</p>
                        <p className="text-xs text-gray-400 font-bold mt-1">&darr; {transfer.destinationBranch}</p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-bold text-gray-900">{transfer.medicineName}</p>
                        <p className="text-xs text-gray-500 font-mono mt-0.5">Batch: {transfer.batchNumber}</p>
                      </td>
                      <td className="px-6 py-4 font-black text-gray-900">
                        {transfer.quantity} <span className="text-xs font-normal text-gray-400">units</span>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`px-3 py-1 inline-flex text-xs font-bold rounded-full ${statusBadge}`}>
                          {transfer.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        {transfer.status === 'DISPATCHED' ? (
                          <button className="px-4 py-2 bg-[#62C02A] text-white rounded-xl text-xs font-bold transition-all shadow-sm hover:bg-[#57ad25]">
                            Confirm Receipt
                          </button>
                        ) : transfer.status === 'PENDING' ? (
                          <button className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold transition-all shadow-sm hover:bg-blue-700">
                            Approve & Dispatch
                          </button>
                        ) : (
                          <button className="px-4 py-2 bg-gray-100 text-gray-700 rounded-xl text-xs font-bold transition-all shadow-sm hover:bg-gray-200">
                            View Details
                          </button>
                        )}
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