'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

interface PurchaseRequest {
  id: string;
  requestNumber: string;
  supplierName: string;
  itemsSummary: string;
  requestedBy: string;
  status: string;
}

export default function PurchaseRequestsPage() {
  const [requests, setRequests] = useState<PurchaseRequest[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchRequests = async () => {
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') || localStorage.getItem('token') : null;
        const res = await fetch('/api/inventory/procurement/reorder', {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (res.ok) {
          const data = await res.json();
          const mapped = data.filter((r:any) => r.status === 'approved').map((r: any) => ({
             id: r.id,
             requestNumber: `PR-2026-${String(r.id).padStart(3, '0')}`,
             supplierName: 'System Assigned Vendor',
             itemsSummary: `${r.medicineName} (${r.suggestedQuantity || 0} units)`,
             requestedBy: 'System AI Copilot',
             status: 'Approved'
          }));
          setRequests(mapped);
        }
      } catch (error) {
        console.error('Failed to fetch purchase requests:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchRequests();
  }, []);

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 bg-gray-50 min-h-screen animate-fadeIn">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
        <div>
          <h1 className="text-2xl font-black text-gray-900">Purchase Requests</h1>
          <p className="text-sm text-gray-500">Internal procurement requests generated from reorder triggers awaiting management approval.</p>
        </div>
        <Link 
          href="/dashboard/inventory/procurement/orders"
          className="bg-[#366498] text-white px-5 py-3 rounded-xl text-sm font-bold shadow-md hover:bg-blue-800 transition-all flex items-center gap-2"
        >
          Approve & Generate Purchase Order &rarr;
        </Link>
      </div>

      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6 space-y-4 min-h-[200px]">
        {loading ? (
          <div className="w-full py-12 flex justify-center items-center text-sm font-bold text-gray-400 animate-pulse">
            Loading internal requests...
          </div>
        ) : requests.length === 0 ? (
          <div className="w-full py-12 flex justify-center items-center text-sm font-bold text-gray-500">
            No pending purchase requests.
          </div>
        ) : (
          requests.map(req => (
            <div key={req.id} className="w-full border border-gray-200 rounded-2xl p-5 mb-4 hover:border-blue-200 transition-colors bg-white">
              <div className="flex justify-between items-center pb-3 border-b border-gray-100">
                <p className="text-sm font-bold text-gray-900">Request #{req.requestNumber}</p>
                <span className="px-3 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] uppercase tracking-wider font-black rounded-full">
                  {req.status}
                </span>
              </div>
              <div className="p-4 mt-3 bg-gray-50 rounded-xl border border-gray-100 space-y-2 text-sm text-gray-700">
                <p><strong>Supplier:</strong> {req.supplierName}</p>
                <p><strong>Items:</strong> {req.itemsSummary}</p>
                <p><strong>Requested By:</strong> {req.requestedBy}</p>
              </div>
              <div className="flex justify-end pt-4 mt-1 border-t border-gray-50">
                <Link href="/dashboard/inventory/procurement/orders" className="px-5 py-2 bg-emerald-600 text-white text-xs font-bold rounded-lg shadow-sm hover:bg-emerald-700 transition-colors">
                  Proceed to Purchase Order (PO) &rarr;
                </Link>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}