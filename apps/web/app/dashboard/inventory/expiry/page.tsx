'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

interface ExpiryItem {
  id: number;
  medicineName: string;
  batchNumber: string;
  expiryDate: string;
  currentQuantity: number;
  status: 'EXPIRED' | 'CRITICAL' | 'WARNING';
}

export default function ExpiryAlertsPage() {
  const [alerts, setAlerts] = useState<ExpiryItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setTimeout(() => {
      setAlerts([
        { id: 1, medicineName: 'Amoxicillin 250mg', batchNumber: 'BAT-EX-01', expiryDate: '2026-11-10', currentQuantity: 45, status: 'CRITICAL' },
        { id: 2, medicineName: 'Paracetamol Syrup', batchNumber: 'BAT-EX-02', expiryDate: '2026-10-15', currentQuantity: 12, status: 'EXPIRED' },
        { id: 3, medicineName: 'Cetirizine 10mg', batchNumber: 'BAT-EX-03', expiryDate: '2026-12-20', currentQuantity: 120, status: 'WARNING' },
      ]);
      setLoading(false);
    }, 400);
  }, []);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto animate-fadeIn">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Expiry Alerts & Compliance</h1>
          <p className="text-gray-500 text-sm mt-1">Automated visual tracking of near-expiry and expired medical inventory lots.</p>
        </div>
        <Link href="/dashboard/inventory" className="text-xs font-bold text-[#366498] hover:underline">
          &larr; Back to Inventory Batches
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-red-50 border border-red-200 p-6 rounded-2xl">
          <p className="text-xs font-bold text-red-600 uppercase">Expired Lots</p>
          <p className="text-3xl font-black text-red-700 mt-2">1 Lot</p>
          <p className="text-xs text-red-500 mt-1">Immediate quarantine required</p>
        </div>
        <div className="bg-amber-50 border border-amber-200 p-6 rounded-2xl">
          <p className="text-xs font-bold text-amber-600 uppercase">Expiring in &lt; 30 Days</p>
          <p className="text-3xl font-black text-amber-700 mt-2">1 Lot</p>
          <p className="text-xs text-amber-500 mt-1">Prioritize dispensing</p>
        </div>
        <div className="bg-blue-50 border border-blue-200 p-6 rounded-2xl">
          <p className="text-xs font-bold text-blue-600 uppercase">Expiring in 60 Days</p>
          <p className="text-3xl font-black text-blue-700 mt-2">1 Lot</p>
          <p className="text-xs text-blue-500 mt-1">Monitor turnover</p>
        </div>
      </div>

      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/80">
              <tr>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">Medicine Name</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">Batch #</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">Expiry Date</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">Current Stock</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">Status</th>
                <th className="px-6 py-4 text-right text-xs font-bold text-gray-500 uppercase">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {loading ? (
                <tr><td colSpan={6} className="px-6 py-12 text-center text-gray-400">Loading expiry data...</td></tr>
              ) : alerts.map((item) => (
                <tr key={item.id} className="hover:bg-gray-50/50">
                  <td className="px-6 py-4 font-bold text-gray-900">{item.medicineName}</td>
                  <td className="px-6 py-4 font-mono font-semibold text-gray-700">{item.batchNumber}</td>
                  <td className="px-6 py-4 font-medium text-red-600">{item.expiryDate}</td>
                  <td className="px-6 py-4 font-black text-gray-900">{item.currentQuantity} units</td>
                  <td className="px-6 py-4">
                    <span className={`px-3 py-1 text-xs font-bold rounded-full ${
                      item.status === 'EXPIRED' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'
                    }`}>
                      {item.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button onClick={() => alert('Batch moved to quarantine isolation.')} className="px-3 py-1.5 bg-amber-600 text-white rounded-xl text-xs font-bold hover:bg-amber-700 transition-all">
                      Isolate / Quarantine
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}