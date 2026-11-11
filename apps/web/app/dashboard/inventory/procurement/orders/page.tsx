'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

interface PurchaseOrder {
  id: string;
  poNumber: string;
  supplierName: string;
  status: string;
  expectedDeliveryDate: string;
}

export default function PurchaseOrdersPage() {
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchOrders = async () => {
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') || localStorage.getItem('token') : null;
        const res = await fetch('/api/inventory/procurement/orders', {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        
        if (res.ok) {
          const data = await res.json();
          setOrders(data);
        }
      } catch (error) {
        console.error('Failed to fetch purchase orders:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchOrders();
  }, []);

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 bg-gray-50 min-h-screen animate-fadeIn">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
        <div>
          <h1 className="text-2xl font-black text-gray-900">Purchase Orders (PO)</h1>
          <p className="text-sm text-gray-500">Official binding orders dispatched to approved pharmaceutical suppliers.</p>
        </div>
        <Link 
          href="/dashboard/inventory/procurement/grn"
          className="bg-[#366498] text-white px-5 py-3 rounded-xl text-sm font-bold shadow-md hover:bg-blue-800 transition-all flex items-center gap-2"
        >
          Receive Goods Inward (GRN) &rarr;
        </Link>
      </div>

      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6 space-y-4 min-h-[200px]">
        {loading ? (
          <div className="w-full py-12 flex justify-center items-center text-sm font-bold text-gray-400 animate-pulse">
            Syncing active purchase orders...
          </div>
        ) : orders.length === 0 ? (
          <div className="w-full py-12 flex justify-center items-center text-sm font-bold text-gray-500">
            No active purchase orders found.
          </div>
        ) : (
          orders.map(order => (
            <div key={order.id} className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 p-5 bg-gray-50 rounded-2xl border border-gray-200 transition-all hover:border-blue-200">
              <div>
                <p className="font-bold text-gray-900 text-base">PO #{order.poNumber} ({order.supplierName})</p>
                <p className="text-xs text-gray-500 mt-1 font-medium">Status: {order.status.toUpperCase()} • Expected Delivery: {order.expectedDeliveryDate ? new Date(order.expectedDeliveryDate).toLocaleDateString() : 'TBD'}</p>
              </div>
              <Link href="/dashboard/inventory/procurement/grn" className="w-full sm:w-auto px-5 py-2.5 bg-blue-600 text-white rounded-xl text-xs font-bold shadow-sm hover:bg-blue-700 text-center transition-colors">
                Create Goods Inward (GRN)
              </Link>
            </div>
          ))
        )}
      </div>
    </div>
  );
}