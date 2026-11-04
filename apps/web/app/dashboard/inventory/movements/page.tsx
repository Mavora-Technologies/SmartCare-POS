'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

interface MovementRecord {
  id: number;
  reference: string;
  type: 'RECEIVE' | 'SALE' | 'ADJUSTMENT' | 'QUARANTINE';
  medicineName: string;
  batchNumber: string;
  quantityChange: number;
  user: string;
  timestamp: string;
}

export default function StockMovementsPage() {
  const [movements, setMovements] = useState<MovementRecord[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Simulated enterprise ledger records (tied to live POS sales & stock receivings)
    setTimeout(() => {
      setMovements([
        { id: 1, reference: 'REC-2026-001', type: 'RECEIVE', medicineName: 'Paracetamol 500mg', batchNumber: 'BAT-PAR-99', quantityChange: +500, user: 'Admin', timestamp: '2026-11-04 09:30 AM' },
        { id: 2, reference: 'POS-TX-8821', type: 'SALE', medicineName: 'Amoxicillin 250mg', batchNumber: 'BAT-AMX-12', quantityChange: -2, user: 'Mary Chemtai', timestamp: '2026-11-04 10:15 AM' },
        { id: 3, reference: 'ADJ-STK-04', type: 'ADJUSTMENT', medicineName: 'Flagyl 400mg', batchNumber: 'BAT-FLA-01', quantityChange: -5, user: 'Supervisor', timestamp: '2026-11-04 11:00 AM' },
        { id: 4, reference: 'QNT-ISO-01', type: 'QUARANTINE', medicineName: 'Brufen 400mg', batchNumber: 'BAT-BRU-03', quantityChange: -50, user: 'Admin', timestamp: '2026-11-04 01:20 PM' },
      ]);
      setLoading(false);
    }, 400);
  }, []);

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto animate-fadeIn">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Stock Movement & Audit Ledger</h1>
          <p className="text-gray-500 text-sm mt-1">Immutable audit trail tracking every stock entry, sale deduction, physical count adjustment, and quarantine event.</p>
        </div>
        <Link href="/dashboard/inventory" className="text-xs font-bold text-[#366498] hover:underline">
          &larr; Back to Inventory Batches
        </Link>
      </div>

      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/80">
              <tr>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">Reference #</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">Movement Type</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">Medicine & Batch</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">Qty Change</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">Operator</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {loading ? (
                <tr><td colSpan={6} className="px-6 py-12 text-center text-gray-400">Loading audit trail...</td></tr>
              ) : movements.map((m) => (
                <tr key={m.id} className="hover:bg-gray-50/50">
                  <td className="px-6 py-4 font-mono font-bold text-gray-900">{m.reference}</td>
                  <td className="px-6 py-4">
                    <span className={`px-2.5 py-1 text-xs font-bold rounded-full ${
                      m.type === 'RECEIVE' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                      m.type === 'SALE' ? 'bg-blue-50 text-blue-700 border border-blue-200' :
                      m.type === 'QUARANTINE' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                      'bg-purple-50 text-purple-700 border border-purple-200'
                    }`}>
                      {m.type}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <p className="font-bold text-gray-900">{m.medicineName}</p>
                    <p className="text-xs text-gray-400 font-mono">Batch: {m.batchNumber}</p>
                  </td>
                  <td className="px-6 py-4 font-black">
                    <span className={m.quantityChange > 0 ? 'text-emerald-600' : 'text-red-600'}>
                      {m.quantityChange > 0 ? `+${m.quantityChange}` : m.quantityChange} units
                    </span>
                  </td>
                  <td className="px-6 py-4 text-gray-700 font-medium">{m.user}</td>
                  <td className="px-6 py-4 text-right text-xs text-gray-500 font-mono">{m.timestamp}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}