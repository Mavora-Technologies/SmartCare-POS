'use client';
import Link from 'next/link';

export default function PurchaseRequestsPage() {
  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 bg-gray-50 min-h-screen">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
        <div>
          <h1 className="text-2xl font-black text-gray-900">Purchase Requests</h1>
          <p className="text-sm text-gray-500">Internal procurement requests generated from reorder triggers awaiting management approval.</p>
        </div>
        <Link 
          href="/dashboard/inventory/procurement/orders"
          className="bg-[#366498] text-white px-5 py-3 rounded-xl text-sm font-bold shadow-md hover:bg-blue-800 transition-all"
        >
          Approve & Generate Purchase Order &rarr;
        </Link>
      </div>

      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6 space-y-4">
        <div className="flex justify-between items-center pb-3 border-b border-gray-100">
          <p className="text-sm font-bold text-gray-900">Request #PR-2026-091</p>
          <span className="px-3 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold rounded-full">Approved</span>
        </div>
        <div className="p-4 bg-gray-50 rounded-2xl border border-gray-200 space-y-2 text-sm text-gray-700">
          <p><strong>Supplier:</strong> Cosmos Pharmaceuticals</p>
          <p><strong>Items:</strong> Amoxicillin 250mg (100 units), Paracetamol 500mg (250 units)</p>
          <p><strong>Requested By:</strong> Pharmacy Inventory Officer</p>
        </div>
        <div className="flex justify-end pt-2">
          <Link href="/dashboard/inventory/procurement/orders" className="px-6 py-2.5 bg-emerald-600 text-white text-xs font-bold rounded-xl shadow-md hover:bg-emerald-700">
            Proceed to Purchase Order (PO) &rarr;
          </Link>
        </div>
      </div>
    </div>
  );
}