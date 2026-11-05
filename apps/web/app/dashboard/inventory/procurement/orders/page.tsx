'use client';
import Link from 'next/link';

export default function PurchaseOrdersPage() {
  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 bg-gray-50 min-h-screen">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
        <div>
          <h1 className="text-2xl font-black text-gray-900">Purchase Orders (PO)</h1>
          <p className="text-sm text-gray-500">Official binding orders dispatched to approved pharmaceutical suppliers.</p>
        </div>
        <Link 
          href="/dashboard/inventory/procurement/grn"
          className="bg-[#366498] text-white px-5 py-3 rounded-xl text-sm font-bold shadow-md hover:bg-blue-800 transition-all"
        >
          Receive Goods Inward (GRN) &rarr;
        </Link>
      </div>

      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 p-5 bg-gray-50 rounded-2xl border border-gray-200">
          <div>
            <p className="font-bold text-gray-900 text-base">PO #PO-2026-448 (Cosmos Pharmaceuticals)</p>
            <p className="text-xs text-gray-500 mt-1">Status: Dispatched • Expected Delivery: Nov 10, 2026</p>
          </div>
          <Link href="/dashboard/inventory/procurement/grn" className="px-5 py-2.5 bg-blue-600 text-white rounded-xl text-xs font-bold shadow-md hover:bg-blue-700">
            Create Goods Inward (GRN)
          </Link>
        </div>
      </div>
    </div>
  );
}