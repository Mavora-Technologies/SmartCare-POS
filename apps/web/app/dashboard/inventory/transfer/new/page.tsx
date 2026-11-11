'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

interface BatchItem {
  id: number;
  medicineId: number;
  medicineName: string;
  batchNumber: string;
  currentQuantity: number;
  branchName: string;
}

interface Branch {
  id: number;
  branchName: string;
}

export default function NewBranchTransferPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [fetchingData, setFetchingData] = useState(true);

  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);

  const [formData, setFormData] = useState({
    sourceBranchId: '',
    destinationBranchId: '',
    batchId: '',
    quantity: '',
    remarks: ''
  });

  // Fetch live branches and medicine batches directly from backend API
  useEffect(() => {
    const fetchData = async () => {
      try {
        setFetchingData(true);
        const [batchRes, branchRes] = await Promise.all([
          fetch(`${API_URL}/api/inventory/batches`),
          fetch(`${API_URL}/api/branches`)
        ]);

        if (batchRes.ok) {
          const batchData = await batchRes.json();
          const mappedBatches = (Array.isArray(batchData) ? batchData : batchData.data || []).map((b: any) => ({
            id: b.id,
            medicineId: b.medicineId || b.medicine_id,
            medicineName: b.medicineName || b.name || 'Unknown Medicine',
            batchNumber: b.batchNumber || b.batch_number || 'BATCH-001',
            currentQuantity: Number(b.currentQuantity ?? b.current_quantity ?? 0),
            branchName: b.branchName || 'Central Store'
          }));
          setBatches(mappedBatches);
        }

        if (branchRes.ok) {
          const branchData = await branchRes.json();
          setBranches(Array.isArray(branchData) ? branchData : branchData.data || []);
        }
      } catch (err) {
        console.error('Failed to load dynamic system records:', err);
      } finally {
        setFetchingData(false);
      }
    };

    fetchData();
  }, []);

  const selectedBatch = batches.find(b => String(b.id) === formData.batchId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatch) return;

    const transferQty = Number(formData.quantity);
    if (transferQty > selectedBatch.currentQuantity) {
      alert("Error: Transfer quantity exceeds available stock in the selected batch.");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch(`${API_URL}/api/inventory/transfers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          batchId: selectedBatch.id,
          medicineId: selectedBatch.medicineId,
          quantity: transferQty,
          destinationBranchId: Number(formData.destinationBranchId),
          remarks: formData.remarks
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to submit branch transfer.');

      router.push('/dashboard/inventory/transfers');
    } catch (err: any) {
      alert(err.message || 'Transfer submission failed');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 max-w-3xl mx-auto animate-fadeIn">
      
      <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100">
        <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Request Branch Transfer</h1>
        <p className="text-sm text-gray-500 mt-1">Initiate a secure live stock transfer from system inventory batches.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 space-y-6">
        {fetchingData ? (
          <div className="py-16 text-center text-gray-400 font-medium animate-pulse">
            Connecting to live database & loading inventory batches...
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            
            {/* Destination Branch */}
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Destination Branch (To) *</label>
              <select
                required
                name="destinationBranchId"
                value={formData.destinationBranchId}
                onChange={handleChange}
                className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-[#366498] outline-none"
              >
                <option value="">-- Select Destination Branch --</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>{branch.branchName}</option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2 pt-2 border-t border-gray-100">
              <h3 className="text-sm font-black text-gray-900 mb-4">Select Medicine & Batch from System</h3>
            </div>

            {/* Live Medicine & Batch Dropdown */}
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-gray-700 uppercase mb-2">System Inventory Batch *</label>
              <select
                required
                name="batchId"
                value={formData.batchId}
                onChange={handleChange}
                className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-[#366498] outline-none"
              >
                <option value="">-- Select Medicine Batch --</option>
                {batches.map((batch) => (
                  <option key={batch.id} value={batch.id}>
                    {batch.medicineName} (Batch: {batch.batchNumber}) — Available: {batch.currentQuantity} units [{batch.branchName}]
                  </option>
                ))}
              </select>
            </div>

            {/* Quantity */}
            <div>
              <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Transfer Quantity *</label>
              <input 
                required 
                type="number" 
                min="1"
                max={selectedBatch?.currentQuantity || 9999}
                name="quantity" 
                value={formData.quantity} 
                onChange={handleChange}
                placeholder="e.g. 50"
                className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium focus:ring-2 focus:ring-[#366498] outline-none bg-white" 
              />
              {selectedBatch && (
                <p className={`text-xs mt-2 font-bold ${Number(formData.quantity) > selectedBatch.currentQuantity ? 'text-red-600' : 'text-emerald-600'}`}>
                  Stock remaining in batch: {Math.max(0, selectedBatch.currentQuantity - (Number(formData.quantity) || 0))} units
                </p>
              )}
            </div>

            {/* Remarks */}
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
        )}

        <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
          <Link 
            href="/dashboard/inventory/transfers"
            className="px-6 py-3 text-sm font-bold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
          >
            Cancel
          </Link>
          <button 
            type="submit" 
            disabled={loading || fetchingData || (selectedBatch && Number(formData.quantity) > selectedBatch.currentQuantity)}
            className="px-8 py-3 text-sm font-bold text-white bg-[#366498] hover:bg-[#23456b] rounded-xl shadow-md transition-all disabled:opacity-50 cursor-pointer"
          >
            {loading ? 'Processing Transfer...' : 'Send Transfer'}
          </button>
        </div>
      </form>
    </div>
  );
}