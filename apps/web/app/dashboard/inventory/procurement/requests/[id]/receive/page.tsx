'use client';

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';

export const runtime = 'edge'; // <-- FIXED: Required by Vercel/Cloudflare for dynamic routes

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

export default function ReceiveGoodsPage() {
  const { id } = useParams();
  const router = useRouter();
  const [order, setOrder] = useState<any>(null);
  const [formData, setFormData] = useState<any>({});
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const fetchOrder = async () => {
      const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') || localStorage.getItem('token') : null;
      const res = await fetch(`${API_URL}/api/inventory/procurement/requests`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      const currentOrder = data.find((o: any) => String(o.id) === String(id));
      setOrder(currentOrder);
      
      const initialForm: any = {};
      currentOrder?.items?.forEach((item: any) => {
        initialForm[item.id] = { receivedQuantity: item.expectedQuantity, batchNumber: '', expiryDate: '' };
      });
      setFormData(initialForm);
    };
    if (id) fetchOrder();
  }, [id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') || localStorage.getItem('token') : null;
      
      const payload = Object.keys(formData).map(itemId => ({
        itemId: Number(itemId),
        ...formData[itemId]
      }));

      await fetch(`${API_URL}/api/inventory/procurement/requests/${id}/receive`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: payload })
      });

      router.push('/dashboard/inventory/procurement/requests');
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  if (!order) return <div className="p-10 text-center animate-pulse text-gray-500">Loading Order PO-{id}...</div>;

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
      <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
        <h1 className="text-2xl font-black text-gray-900 mb-6">Receive Goods Inward (PO-{order.id})</h1>
        
        <form onSubmit={handleSubmit} className="space-y-6">
          {order.items.map((item: any) => (
            <div key={item.id} className="p-4 bg-gray-50 rounded-2xl border border-gray-100 grid grid-cols-1 md:grid-cols-4 gap-4">
              <div>
                <p className="text-xs font-bold text-gray-500 uppercase">Medicine</p>
                <p className="font-bold text-gray-900">{item.medicineName}</p>
                <p className="text-xs text-gray-500">Ordered: {item.expectedQuantity}</p>
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Qty Received</label>
                <input 
                  type="number" required
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none"
                  value={formData[item.id]?.receivedQuantity || ''}
                  onChange={(e) => setFormData({...formData, [item.id]: {...formData[item.id], receivedQuantity: e.target.value}})}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Batch Number</label>
                <input 
                  type="text" required
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none"
                  value={formData[item.id]?.batchNumber || ''}
                  onChange={(e) => setFormData({...formData, [item.id]: {...formData[item.id], batchNumber: e.target.value}})}
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Expiry Date</label>
                <input 
                  type="date" required
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none"
                  value={formData[item.id]?.expiryDate || ''}
                  onChange={(e) => setFormData({...formData, [item.id]: {...formData[item.id], expiryDate: e.target.value}})}
                />
              </div>
            </div>
          ))}

          <div className="flex justify-end gap-3 pt-4">
            <button type="button" onClick={() => router.back()} className="px-5 py-3 rounded-xl text-sm font-bold text-gray-600 bg-gray-100">Cancel</button>
            <button type="submit" disabled={loading} className="px-6 py-3 rounded-xl text-sm font-bold text-white bg-emerald-600 shadow-md">
              {loading ? 'Processing...' : 'Finalize & Add to Inventory'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}