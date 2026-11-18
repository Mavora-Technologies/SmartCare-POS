'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { apiClient } from '@/lib/apiClient';

export default function SubmitRequisitionPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [medicines, setMedicines] = useState<any[]>([]);
  
  const [formData, setFormData] = useState({
    targetDepartment: 'Main Pharmacy Dispensing Unit',
    priority: 'Normal Replenishment',
    notes: '',
  });

  const [selectedMedicineId, setSelectedMedicineId] = useState('');
  const [quantity, setQuantity] = useState(20);

  useEffect(() => {
    const loadMeds = async () => {
      try {
        const res = await apiClient('/api/medicines');
        if (res && Array.isArray(res)) setMedicines(res);
      } catch (err) {
        console.error('Failed to load medicines:', err);
      }
    };
    loadMeds();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      await apiClient('/api/inventory/procurement', {
        method: 'POST',
        body: JSON.stringify({
          ...formData,
          items: [{ medicineId: selectedMedicineId, quantity }]
        })
      });
      router.push('/dashboard/inventory/procurement/requests');
    } catch (err: any) {
      alert(err.message || 'Failed to submit purchase requisition.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 max-w-3xl mx-auto animate-fadeIn font-sans">
      
      <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 border-l-4 border-l-[#0554F4]">
        <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Submit Internal Purchase Requisition</h1>
        <p className="text-sm text-gray-500 mt-1">Section order for storekeeper or chief pharmacist approval.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Target Department *</label>
            <select
              value={formData.targetDepartment}
              onChange={(e) => setFormData({ ...formData, targetDepartment: e.target.value })}
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-[#0554F4] outline-none"
            >
              <option value="Main Pharmacy Dispensing Unit">Main Pharmacy Dispensing Unit</option>
              <option value="Kilimani Express Outlet">Kilimani Express Outlet</option>
              <option value="Westlands Clinic Pharmacy">Westlands Clinic Pharmacy</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Urgency Priority *</label>
            <select
              value={formData.priority}
              onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-[#0554F4] outline-none"
            >
              <option value="Normal Replenishment">Normal Replenishment</option>
              <option value="Urgent Clinical Need">Urgent Clinical Need</option>
              <option value="Emergency Cold-Chain Restock">Emergency Cold-Chain Restock</option>
            </select>
          </div>

          <div className="md:col-span-2 space-y-3 p-4 bg-gray-50 rounded-2xl border border-gray-200">
            <label className="block text-xs font-black text-gray-700 uppercase">Requested Pharmaceuticals</label>
            <div className="flex gap-3">
              <select
                required
                value={selectedMedicineId}
                onChange={(e) => setSelectedMedicineId(e.target.value)}
                className="flex-1 border border-gray-200 rounded-xl p-3 text-sm font-medium bg-white outline-none"
              >
                <option value="">-- Select Medicine Item --</option>
                {medicines.map((m: any) => (
                  <option key={m.id} value={m.id}>{m.medicineName} ({m.sku || 'No SKU'})</option>
                ))}
              </select>
              <input
                type="number"
                min="1"
                value={quantity}
                onChange={(e) => setQuantity(parseInt(e.target.value) || 1)}
                className="w-28 border border-gray-200 rounded-xl p-3 text-sm font-medium bg-white outline-none font-mono"
              />
            </div>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Requisition Justification / Notes</label>
            <textarea
              rows={3}
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder="e.g. Additional antibiotics required for weekend clinic spike..."
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium focus:ring-2 focus:ring-[#0554F4] outline-none bg-white"
            />
          </div>

        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
          <Link href="/dashboard/inventory/procurement/requests" className="px-6 py-3 text-sm font-bold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors">
            Cancel
          </Link>
          <button
            type="submit"
            disabled={loading}
            className="px-8 py-3 text-sm font-bold text-white bg-[#0554F4] hover:bg-blue-700 rounded-xl shadow-md shadow-blue-500/20 transition-all disabled:opacity-50"
          >
            {loading ? 'Submitting...' : 'Send for Approval'}
          </button>
        </div>
      </form>
    </div>
  );
}