'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

interface ReorderSuggestion {
  medicineId: number;
  medicineName: string;
  currentStock: number;
  minThreshold: number;
  targetStock: number;
  suggestedQuantity: number;
  supplierId: number;
  supplierName: string;
  status: string;
  branchId: number;
  tenantId: number;
}

export default function ReorderSuggestionsPage() {
  const [suggestions, setSuggestions] = useState<ReorderSuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchSuggestions = async () => {
      try {
        setLoading(true);
        setError(null);
        
        const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') || localStorage.getItem('token') : null;
        
        const res = await fetch(`${API_URL}/api/inventory/procurement/reorder`, {
          headers: { 
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          }
        });
        
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(`Backend Error: ${errData.error || res.statusText || 'Failed to fetch live reorder recommendations.'}`);
        }

        const data = await res.json();
        setSuggestions(Array.isArray(data) ? data : []);
      } catch (err: any) {
        console.error('Reorder fetch error:', err);
        setError(err.message || 'Error loading reorder suggestions.');
        setSuggestions([]);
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
          <p className="text-sm text-gray-500">System-identified medicines requiring replenishment based on live minimum stock rules and pending orders.</p>
        </div>
        <Link 
          href="/dashboard/inventory/procurement/requests"
          className="bg-[#366498] text-white px-5 py-3 rounded-xl text-sm font-bold shadow-md hover:bg-blue-800 transition-all flex items-center gap-2 cursor-pointer"
        >
          View Purchase Requests &rarr;
        </Link>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-2xl text-sm font-medium">
          {error}
        </div>
      )}

      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden p-6">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[700px] text-left">
            <thead>
              <tr className="border-b border-gray-100 text-xs text-gray-400 uppercase">
                <th className="py-3">Medicine</th>
                <th className="py-3">Current Stock</th>
                <th className="py-3">Minimum Threshold</th>
                <th className="py-3">Suggested Reorder Quantity</th>
                <th className="py-3">Preferred Supplier</th>
                <th className="py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-16 text-center text-gray-400 font-medium animate-pulse">
                    Analyzing live inventory stock levels and pending purchase orders...
                  </td>
                </tr>
              ) : suggestions.length === 0 && !error ? (
                <tr>
                  <td colSpan={6} className="py-16 text-center text-gray-500 font-medium">
                    Stock levels are optimal across all active batches. No reorder suggestions found.
                  </td>
                </tr>
              ) : (
                suggestions.map((s, idx) => (
                  <tr key={`${s.medicineId}-${idx}`} className="hover:bg-gray-50/50 transition-colors">
                    <td className="py-4 font-bold text-gray-900">{s.medicineName}</td>
                    <td className="py-4 text-red-600 font-black">{s.currentStock} units</td>
                    <td className="py-4 text-gray-600">{s.minThreshold} units</td>
                    <td className="py-4 text-emerald-600 font-black">{s.suggestedQuantity} units</td>
                    <td className="py-4 text-gray-700">{s.supplierName}</td>
                    <td className="py-4 text-right">
                      <Link 
                        href={`/dashboard/inventory/procurement/requests/new?medicineId=${s.medicineId}&qty=${s.suggestedQuantity}&supplierId=${s.supplierId}`} 
                        className="px-4 py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl text-xs font-bold border border-blue-200 shadow-sm transition-all cursor-pointer"
                      >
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