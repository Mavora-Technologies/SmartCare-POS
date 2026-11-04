'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

interface Batch {
  id: number;
  medicineName?: string;
  genericName?: string;
  sku?: string;
  batchNumber?: string;
  expiryDate?: string;
  currentQuantity?: number;
  quantityReceived?: number;
  purchaseCost?: number | string;
  sellingPrice?: number | string;
  isQuarantined?: boolean;
}

export default function InventoryPage() {
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchBatches = async () => {
    try {
      setLoading(true);
      const response = await fetch('https://smartcare-flame-seven.vercel.app/api/inventory/batches', {
        headers: { 'x-tenant-id': '1' },
      });
      
      if (!response.ok) {
        const text = await response.text();
        throw new Error(`Server returned status ${response.status}: ${text}`);
      }
      
      const data = await response.json();
      const actualData = Array.isArray(data) ? data : data.data || data.batches || [];
      setBatches(actualData);
    } catch (error: any) {
      console.error('Error fetching batches:', error);
      setErrorMsg(error.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBatches();
  }, []);

  // Filter batches based on search query
  const filteredBatches = batches.filter(batch => {
    const query = searchQuery.toLowerCase();
    const medName = (batch.medicineName || '').toLowerCase();
    const batchNum = (batch.batchNumber || '').toLowerCase();
    const skuCode = (batch.sku || '').toLowerCase();
    return medName.includes(query) || batchNum.includes(query) || skuCode.includes(query);
  });

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto animate-fadeIn">
      {/* Header Section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Inventory & Batches</h1>
          <p className="text-gray-500 text-sm mt-1">Enterprise stock control, batch traceability, expiry alerts, and quarantine management.</p>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <Link 
            href="/dashboard/inventory/new"
            className="flex-1 sm:flex-none bg-[#366498] hover:bg-[#23456b] text-white px-5 py-3 rounded-xl shadow-md font-bold text-sm transition-all flex items-center justify-center gap-2"
          >
            <span>📦</span> Receive Stock (New Batch)
          </Link>
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 bg-red-50 border-l-4 border-red-500 text-red-700 rounded-xl text-sm font-semibold shadow-sm">
          ⚠️ Connection Warning: {errorMsg}. Showing offline fallback state.
        </div>
      )}

      {/* Control Bar: Search & Quick Filters */}
      <div className="flex flex-col sm:flex-row justify-between items-center gap-4 bg-white p-4 rounded-2xl shadow-sm border border-gray-100">
        <div className="relative w-full sm:w-96">
          <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
            🔍
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by medicine name, batch #, or SKU..."
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:ring-2 focus:ring-[#366498] outline-none bg-gray-50/50"
          />
        </div>
        <div className="flex items-center gap-2 text-xs font-bold text-gray-500">
          <span className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">Active Batches: {batches.length}</span>
          <span className="px-3 py-1.5 rounded-lg bg-red-50 text-red-700 border border-red-200">
            Low Stock: {batches.filter(b => (b.currentQuantity ?? 0) < 10).length}
          </span>
        </div>
      </div>

      {/* Main Inventory Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/80">
              <tr>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Medicine & SKU</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Batch #</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Expiry Date</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Cost / Price (KES)</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Stock Qty</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Compliance Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center text-gray-400 font-medium animate-pulse">
                    Syncing enterprise inventory ledgers...
                  </td>
                </tr>
              ) : filteredBatches.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center text-gray-500 font-medium">
                    No stock batches found matching your criteria.
                  </td>
                </tr>
              ) : (
                filteredBatches.map((batch) => {
                  const qty = batch.currentQuantity ?? 0;
                  const isLowStock = qty < 10;
                  const isQuarantined = batch.isQuarantined;
                  const cost = Number(batch.purchaseCost || 0);
                  const price = Number(batch.sellingPrice || 250);

                  return (
                    <tr key={batch.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-6 py-4">
                        <p className="font-bold text-gray-900">{batch.medicineName || 'Unknown Medicine'}</p>
                        <p className="text-xs text-gray-400 font-mono mt-0.5">SKU: {batch.sku || 'N/A'} • Generic: {batch.genericName || '-'}</p>
                      </td>
                      <td className="px-6 py-4 font-mono font-semibold text-gray-700">
                        {batch.batchNumber || '-'}
                      </td>
                      <td className="px-6 py-4 font-medium text-gray-600">
                        {batch.expiryDate ? new Date(batch.expiryDate).toLocaleDateString() : '-'}
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-xs text-gray-500">Cost: KES {cost.toLocaleString()}</p>
                        <p className="text-sm font-black text-[#366498] mt-0.5">Price: KES {price.toLocaleString()}</p>
                      </td>
                      <td className="px-6 py-4 font-black text-gray-900">
                        {qty.toLocaleString()} <span className="text-xs font-normal text-gray-400">units</span>
                      </td>
                      <td className="px-6 py-4">
                        {isQuarantined ? (
                          <span className="px-3 py-1 inline-flex text-xs font-bold rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                            🛡️ Quarantined
                          </span>
                        ) : isLowStock ? (
                          <span className="px-3 py-1 inline-flex text-xs font-bold rounded-full bg-red-50 text-red-700 border border-red-200">
                            ⚠️ Low Stock
                          </span>
                        ) : (
                          <span className="px-3 py-1 inline-flex text-xs font-bold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                            ✓ In Stock
                          </span>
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