'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

export default function GoodsInwardPage() {
  const router = useRouter();

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 bg-gray-50 min-h-screen">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
        <div>
          <h1 className="text-2xl font-black text-gray-900">Goods Inward (GRN)</h1>
          <p className="text-sm text-gray-500">Verify delivered stock against Purchase Orders and log batches directly into inventory.</p>
        </div>
        <Link 
          href="/dashboard/inventory/new"
          className="bg-[#62C02A] text-white px-5 py-3 rounded-xl text-sm font-bold shadow-md hover:bg-[#57ad25] transition-all"
        >
          + Finalize & Add Batch to Inventory
        </Link>
      </div>

      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6 sm:p-8 space-y-6">
        <div>
          <h3 className="text-base font-black text-gray-900">Inspection & Verification for PO #PO-2026-448</h3>
          <p className="text-xs text-gray-500 mt-0.5">Cosmos Pharmaceuticals delivery receipt check.</p>
        </div>

        <div className="p-5 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs text-emerald-900 space-y-2">
          <p><strong>Supplier:</strong> Cosmos Pharmaceuticals</p>
          <p><strong>Delivered Items:</strong> Amoxicillin 250mg (100 units inspected & verified)</p>
          <p><strong>Quality Inspection:</strong> Passed (Batch serial numbers and expiry dates verified against dispatch note)</p>
        </div>

        <div className="pt-4 flex justify-end gap-3">
          <button 
            onClick={() => router.push('/dashboard/inventory/procurement/orders')}
            className="px-6 py-3 text-sm font-bold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
          >
            Back to POs
          </button>
          <button 
            onClick={() => router.push('/dashboard/inventory/new')}
            className="px-8 py-3 bg-[#366498] text-white text-sm font-bold rounded-xl shadow-md hover:bg-blue-800 transition-all"
          >
            Post to Inventory Batches &rarr;
          </button>
        </div>
      </div>
    </div>
  );
}