'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

export default function PurchaseRequestsPage() {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const fetchOrders = async () => {
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') || localStorage.getItem('token') : null;
      const res = await fetch(`${API_URL}/api/inventory/procurement/requests`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) setOrders(await res.json());
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  const handleApprove = async (id: number) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') || localStorage.getItem('token') : null;
    await fetch(`${API_URL}/api/inventory/procurement/requests/${id}/status`, {
      method: 'PATCH',
      headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'APPROVED' })
    });
    fetchOrders();
  };

  return (
    <div className="w-full px-6 py-6 space-y-6">
      <div className="flex justify-between items-center bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
        <div>
          <h1 className="text-2xl font-black text-gray-900">Purchase Pipeline</h1>
          <p className="text-sm text-gray-500">Manage requests, approvals, and goods inward.</p>
        </div>
        <Link href="/dashboard/inventory/procurement/reorder" className="bg-gray-100 text-gray-700 px-5 py-3 rounded-xl text-sm font-bold shadow-sm hover:bg-gray-200">
          View Reorder Suggestions
        </Link>
      </div>

      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-gray-100 text-xs text-gray-400 uppercase">
              <th className="py-3">Order ID</th>
              <th className="py-3">Date</th>
              <th className="py-3">Status</th>
              <th className="py-3">Items</th>
              <th className="py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 text-sm">
            {loading ? <tr><td colSpan={5} className="py-10 text-center">Loading...</td></tr> : 
             orders.map(order => (
              <tr key={order.id} className="hover:bg-gray-50">
                <td className="py-4 font-bold">PO-{order.id}</td>
                <td className="py-4 text-gray-600">{new Date(order.orderDate).toLocaleDateString()}</td>
                <td className="py-4">
                  <span className={`px-3 py-1 rounded-full text-xs font-bold ${order.status === 'PENDING' ? 'bg-amber-100 text-amber-700' : order.status === 'APPROVED' ? 'bg-blue-100 text-blue-700' : 'bg-emerald-100 text-emerald-700'}`}>
                    {order.status}
                  </span>
                </td>
                <td className="py-4 text-gray-600">{order.items?.map((i: any) => `${i.expectedQuantity}x ${i.medicineName}`).join(', ')}</td>
                <td className="py-4 text-right">
                  {order.status === 'PENDING' && (
                    <button onClick={() => handleApprove(order.id)} className="px-4 py-2 bg-blue-50 text-blue-700 rounded-xl font-bold text-xs hover:bg-blue-100">
                      Approve to Order
                    </button>
                  )}
                  {order.status === 'APPROVED' && (
                    <Link href={`/dashboard/inventory/procurement/requests/${order.id}/receive`} className="px-4 py-2 bg-emerald-50 text-emerald-700 rounded-xl font-bold text-xs hover:bg-emerald-100">
                      Receive Goods
                    </Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}