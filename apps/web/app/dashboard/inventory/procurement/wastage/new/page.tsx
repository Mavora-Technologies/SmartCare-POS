'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function LogWastagePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const medicinesList = [
    { id: 1, name: 'Amoxicillin 250mg', batch: 'BAT-101', available: 450, unitCost: 150 },
    { id: 2, name: 'Paracetamol Syrup', batch: 'BAT-EX-02', available: 12, unitCost: 150 },
    { id: 3, name: 'Flagyl 400mg', batch: 'BAT-103', available: 80, unitCost: 120 },
  ];

  const reasonsList = ['EXPIRED', 'DAMAGED', 'SPILLAGE', 'THEFT', 'OTHER'];

  const [formData, setFormData] = useState({
    medicineId: '',
    quantity: '',
    reason: 'DAMAGED',
    remarks: ''
  });

  const selectedMedicine = medicinesList.find(m => String(m.id) === formData.medicineId);
  const estimatedValue = selectedMedicine ? (parseInt(formData.quantity) || 0) * selectedMedicine.unitCost : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    if (selectedMedicine && parseInt(formData.quantity) > selectedMedicine.available) {
      alert("Error: Wasted quantity exceeds available stock.");
      setLoading(false);
      return;
    }

    // Simulate API delay
    setTimeout(() => {
      setLoading(false);
      router.push('/dashboard/inventory/procurement/wastage');
    }, 800);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 max-w-3xl mx-auto animate-fadeIn">
      
      <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 border-l-4 border-l-red-500">
        <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Log Stock Wastage</h1>
        <p className="text-sm text-gray-500 mt-1">Record items that are unfit for sale to safely deduct them from active inventory.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          
          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Medicine & Batch *</label>
            <select
              required
              name="medicineId"
              value={formData.medicineId}
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-red-500 outline-none"
            >
              <option value="">-- Select Compromised Medicine --</option>
              {medicinesList.map((med) => (
                <option key={med.id} value={med.id}>
                  {med.name} (Batch: {med.batch}) - Available: {med.available} units
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Quantity Lost *</label>
            <input 
              required 
              type="number" 
              min="1"
              max={selectedMedicine?.available || 9999}
              name="quantity" 
              value={formData.quantity} 
              onChange={handleChange}
              placeholder="e.g. 5"
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium focus:ring-2 focus:ring-red-500 outline-none bg-white" 
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Reason for Write-Off *</label>
            <select
              required
              name="reason"
              value={formData.reason}
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-red-500 outline-none"
            >
              {reasonsList.map((reason, idx) => (
                <option key={idx} value={reason}>{reason.replace('_', ' ')}</option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 p-4 bg-gray-50 rounded-2xl border border-gray-200 flex justify-between items-center">
            <span className="text-sm font-bold text-gray-700">Estimated Value Lost:</span>
            <span className="text-lg font-black text-red-600">
              {estimatedValue.toLocaleString('en-KE', { style: 'currency', currency: 'KES' })}
            </span>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Detailed Remarks / Explanation *</label>
            <textarea 
              required
              rows={3}
              name="remarks" 
              value={formData.remarks} 
              onChange={handleChange}
              placeholder="Explain how the damage or loss occurred..."
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium focus:ring-2 focus:ring-red-500 outline-none bg-white" 
            />
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
          <Link 
            href="/dashboard/inventory/procurement/wastage"
            className="px-6 py-3 text-sm font-bold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
          >
            Cancel
          </Link>
          <button 
            type="submit" 
            disabled={loading || (selectedMedicine && parseInt(formData.quantity) > selectedMedicine.available)}
            className="px-8 py-3 text-sm font-bold text-white bg-red-600 hover:bg-red-700 rounded-xl shadow-md transition-all disabled:opacity-50"
          >
            {loading ? 'Processing...' : 'Submit Write-Off Request'}
          </button>
        </div>
      </form>
    </div>
  );
}