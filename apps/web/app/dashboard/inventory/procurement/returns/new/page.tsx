'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function InitiateReturnPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    supplier: 'Cosmos Pharmaceuticals', relatedPO: '', medicineName: 'Amoxicillin 250mg', batchNumber: '', quantity: '', reason: 'DAMAGED', remarks: ''
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      router.push('/dashboard/inventory/procurement/returns');
    }, 800);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 max-w-3xl mx-auto animate-fadeIn">
      <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 border-l-4 border-l-orange-500">
        <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Initiate Supplier Return</h1>
        <p className="text-sm text-gray-500 mt-1">Log damaged, expired, or rejected goods for supplier dispatch.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Supplier *</label>
            <select required name="supplier" value={formData.supplier} onChange={handleChange} className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-orange-500 outline-none">
              <option value="Cosmos Pharmaceuticals">Cosmos Pharmaceuticals</option>
              <option value="GSK Kenya">GSK Kenya</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Related PO (Optional)</label>
            <input type="text" name="relatedPO" placeholder="e.g. PO-2026-448" value={formData.relatedPO} onChange={handleChange} className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-orange-500 outline-none" />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Medicine *</label>
            <select required name="medicineName" value={formData.medicineName} onChange={handleChange} className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-orange-500 outline-none">
              <option value="Amoxicillin 250mg">Amoxicillin 250mg</option>
              <option value="Paracetamol Syrup">Paracetamol Syrup</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Batch Number *</label>
            <input required type="text" name="batchNumber" placeholder="e.g. BAT-101" value={formData.batchNumber} onChange={handleChange} className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-orange-500 outline-none" />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Quantity to Return *</label>
            <input required type="number" min="1" name="quantity" value={formData.quantity} onChange={handleChange} className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-orange-500 outline-none" />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Reason for Return *</label>
            <select required name="reason" value={formData.reason} onChange={handleChange} className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-orange-500 outline-none">
              <option value="DAMAGED">Damaged in Transit</option>
              <option value="EXPIRED">Expired / Near Expiry</option>
              <option value="INCORRECT_SUPPLY">Incorrect Item Supplied</option>
              <option value="REJECTED_GOODS">Rejected Quality</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
          <Link href="/dashboard/inventory/procurement/returns" className="px-6 py-3 text-sm font-bold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors">Cancel</Link>
          <button type="submit" disabled={loading} className="px-8 py-3 text-sm font-bold text-white bg-orange-600 hover:bg-orange-700 rounded-xl shadow-md transition-all disabled:opacity-50">
            {loading ? 'Processing...' : 'Create Return Request'}
          </button>
        </div>
      </form>
    </div>
  );
}