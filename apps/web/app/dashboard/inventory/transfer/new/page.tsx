'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function NewBranchTransferPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const branchesList = [
    'Central Pharmacy Store',
    'Westlands Family Clinic',
    'Kilimani Medical Centre',
    'South B Outpatient Clinic'
  ];

  const medicinesList = [
    { id: 1, name: 'Amoxicillin 250mg', batch: 'BAT-101', available: 450 },
    { id: 2, name: 'Paracetamol 500mg', batch: 'BAT-102', available: 1200 },
    { id: 3, name: 'Flagyl 400mg', batch: 'BAT-103', available: 80 },
  ];

  const [formData, setFormData] = useState({
    sourceBranch: 'Central Pharmacy Store',
    destinationBranch: '',
    medicineId: '',
    quantity: '',
    remarks: ''
  });

  const selectedMedicine = medicinesList.find(m => String(m.id) === formData.medicineId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    if (selectedMedicine && parseInt(formData.quantity) > selectedMedicine.available) {
      alert("Error: Transfer quantity exceeds available stock in the source branch.");
      setLoading(false);
      return;
    }

    // Simulate API delay
    setTimeout(() => {
      setLoading(false);
      router.push('/dashboard/inventory/transfer');
    }, 800);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 max-w-3xl mx-auto animate-fadeIn">
      
      <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100">
        <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Request Branch Transfer</h1>
        <p className="text-sm text-gray-500 mt-1">Initiate a secure stock transfer from one branch to another.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          
          {/* Branch Routing */}
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Source Branch (From) *</label>
            <select
              required
              name="sourceBranch"
              value={formData.sourceBranch}
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-gray-50 focus:ring-2 focus:ring-[#366498] outline-none"
            >
              {branchesList.map((branch, idx) => (
                <option key={idx} value={branch}>{branch}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Destination Branch (To) *</label>
            <select
              required
              name="destinationBranch"
              value={formData.destinationBranch}
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-[#366498] outline-none"
            >
              <option value="">-- Select Destination --</option>
              {branchesList.map((branch, idx) => (
                <option key={idx} value={branch} disabled={branch === formData.sourceBranch}>{branch}</option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 pt-2 border-t border-gray-100">
            <h3 className="text-sm font-black text-gray-900 mb-4">Transfer Items</h3>
          </div>

          {/* Medicine & Quantity */}
          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Medicine & Batch *</label>
            <select
              required
              name="medicineId"
              value={formData.medicineId}
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-[#366498] outline-none"
            >
              <option value="">-- Select Available Medicine --</option>
              {medicinesList.map((med) => (
                <option key={med.id} value={med.id}>
                  {med.name} (Batch: {med.batch}) - Available: {med.available} units
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Transfer Quantity *</label>
            <input 
              required 
              type="number" 
              min="1"
              max={selectedMedicine?.available || 9999}
              name="quantity" 
              value={formData.quantity} 
              onChange={handleChange}
              placeholder="e.g. 50"
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium focus:ring-2 focus:ring-[#366498] outline-none bg-white" 
            />
            {selectedMedicine && (
              <p className={`text-xs mt-2 font-bold ${parseInt(formData.quantity) > selectedMedicine.available ? 'text-red-600' : 'text-emerald-600'}`}>
                Stock remaining after transfer: {Math.max(0, selectedMedicine.available - (parseInt(formData.quantity) || 0))} units
              </p>
            )}
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Remarks / Reason</label>
            <textarea 
              rows={2}
              name="remarks" 
              value={formData.remarks} 
              onChange={handleChange}
              placeholder="Optional notes regarding this transfer..."
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium focus:ring-2 focus:ring-[#366498] outline-none bg-white" 
            />
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
          <Link 
            href="/dashboard/inventory/transfer"
            className="px-6 py-3 text-sm font-bold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
          >
            Cancel
          </Link>
          <button 
            type="submit" 
            disabled={loading || (selectedMedicine && parseInt(formData.quantity) > selectedMedicine.available)}
            className="px-8 py-3 text-sm font-bold text-white bg-[#366498] hover:bg-[#23456b] rounded-xl shadow-md transition-all disabled:opacity-50"
          >
            {loading ? 'Processing...' : 'Create Transfer Request'}
          </button>
        </div>
      </form>
    </div>
  );
}