'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

interface StocktakeItem {
  batchId: number;
  medicineId: number;
  medicineName: string;
  batchNumber: string;
  systemQty: number;
  physicalCount: string;
  remarks: string;
}

export default function NewAuditSessionPage() {
  const router = useRouter();
  const [items, setItems] = useState<StocktakeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchBatches = async () => {
      try {
        setLoading(true);
        // Fetch live batches from inventory
        const res = await fetch(`${API_URL}/api/inventory/batches`);
        if (res.ok) {
          const data = await res.json();
          const mapped = (Array.isArray(data) ? data : data.data || []).map((b: any) => ({
            batchId: b.id,
            medicineId: b.medicineId || b.medicine_id,
            medicineName: b.medicineName || b.name || 'Unknown Medicine',
            batchNumber: b.batchNumber || b.batch_number || 'BATCH-001',
            systemQty: Number(b.currentQuantity ?? b.current_quantity ?? 0),
            physicalCount: '',
            remarks: ''
          }));
          setItems(mapped);
        }
      } catch (err) {
        setError('Failed to load active stock batches.');
      } finally {
        setLoading(false);
      }
    };
    fetchBatches();
  }, []);

  const handleCountChange = (index: number, val: string) => {
    const updated = [...items];
    updated[index].physicalCount = val;
    setItems(updated);
  };

  const handleRemarkChange = (index: number, val: string) => {
    const updated = [...items];
    updated[index].remarks = val;
    setItems(updated);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');

    try {
      const payloadItems = items.map(i => ({
        batchId: i.batchId,
        medicineId: i.medicineId,
        systemQty: i.systemQty,
        physicalCount: i.physicalCount === '' ? i.systemQty : Number(i.physicalCount),
        remarks: i.remarks
      }));

      const res = await fetch(`${API_URL}/api/inventory/audits`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: payloadItems })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to submit audit session.');

      router.push('/dashboard/inventory/audits');
    } catch (err: any) {
      setError(err.message || 'Submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 bg-gray-50 min-h-screen animate-fadeIn">
      <div className="flex justify-between items-center bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Active Stocktake Session</h1>
          <p className="text-gray-500 text-xs sm:text-sm mt-1">Count physical stock, identify discrepancies, and submit for reconciliation.</p>
        </div>
        <Link href="/dashboard/inventory/audits" className="text-xs font-bold text-[#366498] hover:underline">
          &larr; Back to Audits
        </Link>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 p-4 rounded-xl text-red-700 text-sm font-bold">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/80">
              <tr>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">Medicine & Batch</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">System Qty</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">Physical Count *</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">Variance</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">Remarks / Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {loading ? (
                <tr><td colSpan={5} className="px-6 py-16 text-center text-gray-400 font-medium animate-pulse">Loading active inventory batches...</td></tr>
              ) : items.length === 0 ? (
                <tr><td colSpan={5} className="px-6 py-16 text-center text-gray-500 font-medium">No inventory batches available for stocktake.</td></tr>
              ) : (
                items.map((item, index) => {
                  const physicalNum = item.physicalCount === '' ? item.systemQty : Number(item.physicalCount);
                  const variance = physicalNum - item.systemQty;

                  return (
                    <tr key={item.batchId} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-6 py-4">
                        <p className="font-bold text-gray-900">{item.medicineName}</p>
                        <p className="text-xs text-gray-400 font-mono mt-0.5">Batch: {item.batchNumber}</p>
                      </td>
                      <td className="px-6 py-4 font-black text-gray-800">{item.systemQty}</td>
                      <td className="px-6 py-4">
                        <input
                          type="number"
                          value={item.physicalCount}
                          onChange={(e) => handleCountChange(index, e.target.value)}
                          placeholder={String(item.systemQty)}
                          className="w-32 px-3 py-2 border border-gray-200 rounded-xl text-sm font-bold text-gray-900 focus:ring-2 focus:ring-[#366498] outline-none"
                        />
                      </td>
                      <td className="px-6 py-4 font-black">
                        <span className={variance < 0 ? 'text-red-600' : variance > 0 ? 'text-amber-600' : 'text-emerald-600'}>
                          {variance > 0 ? `+${variance}` : variance}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <input
                          type="text"
                          value={item.remarks}
                          onChange={(e) => handleRemarkChange(index, e.target.value)}
                          placeholder="Optional discrepancy note"
                          className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-medium text-gray-700 outline-none"
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="p-6 bg-gray-50 border-t border-gray-100 flex justify-end gap-3">
          <Link href="/dashboard/inventory/audits" className="px-6 py-3 bg-white border border-gray-200 text-gray-700 text-sm font-bold rounded-xl hover:bg-gray-100">
            Cancel Session
          </Link>
          <button
            type="submit"
            disabled={submitting || items.length === 0}
            className="px-8 py-3 bg-[#366498] hover:bg-[#23456b] text-white text-sm font-bold rounded-xl shadow-md transition-all disabled:opacity-50"
          >
            {submitting ? 'Reconciling...' : 'Submit Audit for Approval'}
          </button>
        </div>
      </form>
    </div>
  );
}