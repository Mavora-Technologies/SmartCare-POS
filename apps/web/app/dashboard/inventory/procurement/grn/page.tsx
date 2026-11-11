'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

interface PendingGRN {
  id: string;
  poNumber: string;
  supplierName: string;
  items: string;
}

export default function GoodsInwardPage() {
  const router = useRouter();
  const [pendingGRNs, setPendingGRNs] = useState<PendingGRN[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchPendingGRNs = async () => {
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') || localStorage.getItem('token') : null;
        const res = await fetch('/api/inventory/procurement/orders', {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (res.ok) {
          const data = await res.json();
          const mapped = data.filter((o:any) => o.status !== 'completed').map((o: any) => ({
             id: o.id,
             poNumber: o.poNumber,
             supplierName: o.supplierName,
             items: 'Pending full itemized list from manifest...'
          }));
          setPendingGRNs(mapped);
        }
      } catch (error) {
        console.error('Failed to fetch pending GRNs:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchPendingGRNs();
  }, []);

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 bg-gray-50 min-h-screen animate-fadeIn">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
        <div>
          <h1 className="text-2xl font-black text-gray-900">Goods Inward (GRN)</h1>
          <p className="text-sm text-gray-500">Verify delivered stock against Purchase Orders and log batches directly into inventory.</p>
        </div>
        <Link 
          href="/dashboard/inventory/new"
          className="bg-[#62C02A] text-white px-5 py-3 rounded-xl text-sm font-bold shadow-md hover:bg-[#57ad25] transition-all flex items-center gap-2"
        >
          <span>+</span> Finalize & Add Batch to Inventory
        </Link>
      </div>

      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6 sm:p-8 space-y-6 min-h-[200px]">
        {loading ? (
          <div className="w-full py-12 flex justify-center items-center text-sm font-bold text-gray-400 animate-pulse">
            Scanning for dispatched Purchase Orders...
          </div>
        ) : pendingGRNs.length === 0 ? (
          <div className="w-full py-12 flex justify-center items-center text-sm font-bold text-gray-500">
            No pending deliveries or POs awaiting GRN.
          </div>
        ) : (
          pendingGRNs.map((grn) => (
            <div key={grn.id} className="w-full mb-6 border border-emerald-100 rounded-2xl overflow-hidden">
              <div className="bg-emerald-50/50 px-5 py-4 border-b border-emerald-100">
                <h3 className="text-sm font-black text-gray-900">Inspection & Verification for PO #{grn.poNumber}</h3>
                <p className="text-[11px] text-gray-500 mt-0.5 font-medium">{grn.supplierName} delivery receipt check.</p>
              </div>

              <div className="p-5 bg-white space-y-3 text-xs text-gray-700">
                <p><strong>Supplier:</strong> {grn.supplierName}</p>
                <p><strong>Manifest Items:</strong> {grn.items}</p>
                <div className="p-3 mt-2 bg-blue-50 border border-blue-100 rounded-lg text-blue-800">
                  <strong>Quality Inspection Required:</strong> Awaiting verification of batch serial numbers and expiry dates against the physical dispatch note.
                </div>
              </div>

              <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-3">
                <button 
                  onClick={() => router.push('/dashboard/inventory/procurement/orders')}
                  className="px-5 py-2.5 text-xs font-bold text-gray-600 hover:bg-gray-200 rounded-xl transition-colors border border-gray-200"
                >
                  Back to POs
                </button>
                <button 
                  onClick={() => router.push('/dashboard/inventory/new')}
                  className="px-6 py-2.5 bg-[#366498] text-white text-xs font-bold rounded-xl shadow-sm hover:bg-blue-800 transition-all flex items-center gap-2"
                >
                  Post to Inventory Batches &rarr;
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}