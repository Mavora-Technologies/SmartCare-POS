'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

function RequestFormContent() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const [formData, setFormData] = useState({
    medicineId: '',
    quantity: '',
    supplierId: '',
    notes: 'System-generated request from Low Stock reorder suggestions.'
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Safely hydrate the form with URL parameters AFTER the component mounts
  useEffect(() => {
    setFormData({
      medicineId: searchParams.get('medicineId') || '',
      quantity: searchParams.get('qty') || '',
      supplierId: searchParams.get('supplierId') || '',
      notes: 'System-generated request from Low Stock reorder suggestions.'
    });
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') || localStorage.getItem('token') : null;
      
      const res = await fetch(`${API_URL}/api/inventory/procurement/requests`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          medicineId: Number(formData.medicineId),
          quantity: Number(formData.quantity),
          supplierId: Number(formData.supplierId) || null,
          notes: formData.notes
        })
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to submit purchase request.');
      }

      // Success! Move to the next stage in your pipeline (Purchase Requests list)
      router.push('/dashboard/inventory/procurement/requests');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
      <h1 className="text-2xl font-black text-gray-900 mb-2">Create Purchase Request</h1>
      <p className="text-sm text-gray-500 mb-6">Verify the pre-filled reorder details below before submitting.</p>

      {error && <div className="mb-4 p-3 bg-red-50 text-red-700 text-sm font-bold rounded-xl border border-red-200">{error}</div>}

      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Medicine ID</label>
          <input 
            type="number" 
            required
            readOnly
            className="w-full bg-gray-50 border border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-600 outline-none"
            value={formData.medicineId}
            onChange={(e) => setFormData({...formData, medicineId: e.target.value})}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Supplier ID</label>
            <input 
              type="number" 
              className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500"
              value={formData.supplierId}
              onChange={(e) => setFormData({...formData, supplierId: e.target.value})}
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Requested Quantity</label>
            <input 
              type="number" 
              required
              className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm font-black text-emerald-600 outline-none focus:border-blue-500"
              value={formData.quantity}
              onChange={(e) => setFormData({...formData, quantity: e.target.value})}
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Notes</label>
          <textarea 
            rows={3}
            className="w-full border border-gray-200 rounded-xl px-4 py-3 text-sm outline-none focus:border-blue-500"
            value={formData.notes}
            onChange={(e) => setFormData({...formData, notes: e.target.value})}
          />
        </div>

        <div className="pt-4 flex justify-end gap-3">
          <button type="button" onClick={() => router.back()} className="px-5 py-3 rounded-xl text-sm font-bold text-gray-600 bg-gray-100 hover:bg-gray-200 transition-all">
            Cancel
          </button>
          <button type="submit" disabled={loading} className="px-6 py-3 rounded-xl text-sm font-bold text-white bg-[#366498] hover:bg-blue-800 shadow-md transition-all disabled:opacity-50">
            {loading ? 'Submitting...' : 'Submit Request'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function CreatePurchaseRequestPage() {
  return (
    <div className="w-full px-4 py-6 max-w-3xl mx-auto space-y-6">
      {/* Suspense boundary is required by Next.js when using useSearchParams */}
      <Suspense fallback={<div className="p-6 text-center text-gray-500 animate-pulse">Loading form data...</div>}>
        <RequestFormContent />
      </Suspense>
    </div>
  );
}