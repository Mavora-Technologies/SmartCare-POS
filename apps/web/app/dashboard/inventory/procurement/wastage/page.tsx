'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

interface WastageRecord {
  id: string;
  date: string;
  medicineName: string;
  batchNumber: string;
  quantity: number;
  reason: 'EXPIRED' | 'DAMAGED' | 'SPILLAGE' | 'THEFT' | 'OTHER';
  valueLost: number;
  reportedBy: string;
  status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';
}

export default function WastageAndSpoilagePage() {
  const [records, setRecords] = useState<WastageRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    // Simulating database fetch for wastage records
    setTimeout(() => {
      setRecords([
        { id: 'WST-2026-001', date: '2026-11-02', medicineName: 'Paracetamol Syrup', batchNumber: 'BAT-EX-02', quantity: 12, reason: 'EXPIRED', valueLost: 1800, reportedBy: 'Jane Doe', status: 'APPROVED' },
        { id: 'WST-2026-002', date: '2026-11-04', medicineName: 'Amoxicillin Suspension', batchNumber: 'BAT-105', quantity: 2, reason: 'DAMAGED', valueLost: 900, reportedBy: 'John Kamau', status: 'PENDING_APPROVAL' },
        { id: 'WST-2026-003', date: '2026-11-05', medicineName: 'Cough Syrup 100ml', batchNumber: 'BAT-110', quantity: 1, reason: 'SPILLAGE', valueLost: 250, reportedBy: 'Sarah Wangari', status: 'APPROVED' },
      ]);
      setLoading(false);
    }, 600);
  }, []);

  const filteredRecords = records.filter(r => 
    r.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
    r.medicineName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    r.reportedBy.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 bg-gray-50 min-h-screen animate-fadeIn">
      
      {/* Header Section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Wastage & Spoilage</h1>
          <p className="text-gray-500 text-xs sm:text-sm mt-1">Log and track damaged, expired, or lost stock to maintain accurate inventory valuation.</p>
        </div>
        <Link 
          href="/dashboard/inventory/procurement/wastage/new"
          className="w-full sm:w-auto px-6 py-3.5 bg-red-600 hover:bg-red-700 text-white text-sm font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-2"
        >
          <span>🗑️</span> Log Stock Wastage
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
            placeholder="Search by ID, Medicine, or Staff..."
            className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:ring-2 focus:ring-red-500 outline-none bg-gray-50/50"
          />
        </div>
      </div>

      {/* Main Table Section */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[900px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/80">
              <tr>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Reference & Date</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Medicine & Batch</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Reason</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Qty Wasted</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Value Lost (KES)</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center text-gray-400 font-medium animate-pulse">
                    Loading wastage records...
                  </td>
                </tr>
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center text-gray-500 font-medium">
                    No wastage records found matching your criteria.
                  </td>
                </tr>
              ) : (
                filteredRecords.map((record) => {
                  let statusBadge = "bg-gray-100 text-gray-800";
                  if (record.status === 'APPROVED') statusBadge = "bg-emerald-50 text-emerald-700 border border-emerald-200";
                  if (record.status === 'PENDING_APPROVAL') statusBadge = "bg-amber-50 text-amber-700 border border-amber-200";
                  if (record.status === 'REJECTED') statusBadge = "bg-red-50 text-red-700 border border-red-200";

                  let reasonBadge = "bg-gray-100 text-gray-800 border border-gray-200";
                  if (record.reason === 'EXPIRED') reasonBadge = "bg-purple-50 text-purple-700 border border-purple-200";
                  if (record.reason === 'DAMAGED' || record.reason === 'SPILLAGE') reasonBadge = "bg-orange-50 text-orange-700 border border-orange-200";
                  if (record.reason === 'THEFT') reasonBadge = "bg-red-50 text-red-700 border border-red-200";

                  return (
                    <tr key={record.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-6 py-4">
                        <p className="font-mono font-bold text-gray-900">{record.id}</p>
                        <p className="text-xs text-gray-500 mt-0.5">{new Date(record.date).toLocaleDateString()} • {record.reportedBy}</p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-bold text-gray-900">{record.medicineName}</p>
                        <p className="text-xs text-gray-500 font-mono mt-0.5">Batch: {record.batchNumber}</p>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`px-2.5 py-1 inline-flex text-[10px] font-black uppercase tracking-wider rounded-lg ${reasonBadge}`}>
                          {record.reason}
                        </span>
                      </td>
                      <td className="px-6 py-4 font-black text-gray-900">
                        {record.quantity} <span className="text-xs font-normal text-gray-400">units</span>
                      </td>
                      <td className="px-6 py-4 font-black text-red-600">
                        -{record.valueLost.toLocaleString('en-KE', { style: 'currency', currency: 'KES' })}
                      </td>
                      <td className="px-6 py-4">
                        <span className={`px-3 py-1 inline-flex text-xs font-bold rounded-full ${statusBadge}`}>
                          {record.status.replace('_', ' ')}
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