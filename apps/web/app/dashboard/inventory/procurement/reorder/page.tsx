'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

interface ReorderSuggestion {
  id: number;
  medicineName: string;
  currentStock: number;
  minThreshold: number;
  suggestedQuantity: number;
  supplier: string;
  status: string;
}

export default function ReorderSuggestionsPage() {
  const [suggestions, setSuggestions] = useState<ReorderSuggestion[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchSuggestions = async () => {
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') || localStorage.getItem('token') : null;
        const res = await fetch('/api/inventory/procurement/reorder', {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (res.ok) {
          const data = await res.json();
          setSuggestions(data.map((r: any) => ({
            id: r.id,
            medicineName: r.medicineName,
            currentStock: 0, 
            minThreshold: 10,
            suggestedQuantity: r.suggestedQuantity || 0,
            supplier: 'Preferred Vendor', 
            status: r.status
          })));
        }
      } catch (error) {
        console.error('Failed to fetch reorder suggestions:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchSuggestions();
  }, []);

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 bg-gray-50 min-h-screen">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
        <div>
          <h1 className="text-2xl font-black text-gray-900">Reorder Suggestions</h1>
          <p className="text-sm text-gray-500">System-identified medicines requiring replenishment based on minimum stock rules.</p>
        </div>
        <Link 
          href="/dashboard/inventory/procurement/requests"
          className="bg-[#366498] text-white px-5 py-3 rounded-xl text-sm font-bold shadow-md hover:bg-blue-800 transition-all flex items-center gap-2"
        >
          Convert to Purchase Request &rarr;
        </Link>
      </div>

      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden p-6">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[700px] text-left">
            <thead>
              <tr className="border-b border-gray-100 text-xs text-gray-400 uppercase">
                <th className="py-3">Medicine</th>
                <th className="py-3">Current Stock</th>
                <th className="py-3">Min Threshold</th>
                <th className="py-3">Suggested Reorder Qty</th>
                <th className="py-3">Preferred Supplier</th>
                <th className="py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {loading ? (
                <tr><td colSpan={6} className="py-8 text-center text-gray-400 font-medium animate-pulse">Running AI Forecast...</td></tr>
              ) : suggestions.length === 0 ? (
                <tr><td colSpan={6} className="py-8 text-center text-gray-500 font-medium">Stock levels are optimal. No reorder suggestions.</td></tr>
              ) : (
                suggestions.map(s => (
                  <tr key={s.id} className="hover:bg-gray-50/50">
                    <td className="py-4 font-bold text-gray-900">{s.medicineName}</td>
                    <td className="py-4 text-red-600 font-black">{s.currentStock} units</td>
                    <td className="py-4 text-gray-600">{s.minThreshold} units</td>
                    <td className="py-4 text-emerald-600 font-black">{s.suggestedQuantity} units</td>
                    <td className="py-4 text-gray-700">{s.supplier}</td>
                    <td className="py-4 text-right">
                      <Link href="/dashboard/inventory/procurement/requests" className="px-4 py-2 bg-blue-50 text-blue-700 rounded-xl text-xs font-bold border border-blue-200 shadow-sm">
                        Create Request
                      </Link>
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