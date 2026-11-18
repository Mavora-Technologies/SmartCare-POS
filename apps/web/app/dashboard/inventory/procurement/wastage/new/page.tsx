'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { apiClient } from '@/lib/apiClient';

interface BatchOption {
  id: number;
  batchNumber: string;
  medicineName: string;
  sku: string;
  currentQuantity: number;
}

export default function LogWastagePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [batches, setBatches] = useState<BatchOption[]>([]);
  const [fetchingBatches, setFetchingBatches] = useState(true);

  const reasonsList = ['DAMAGE', 'EXPIRY', 'QUARANTINE', 'RECALL'];

  const [formData, setFormData] = useState({
    batchId: '',
    quantity: '',
    reason: 'DAMAGE',
    remarks: ''
  });

  // Fetch real database batches on load
  useEffect(() => {
    const loadBatches = async () => {
      try {
        setFetchingBatches(true);
        const res = await apiClient('/api/inventory/batches');
        if (res && Array.isArray(res)) {
          // Filter only batches with remaining stock
          setBatches(res.filter((b: any) => Number(b.currentQuantity) > 0));
        }
      } catch (err) {
        console.error('Failed to load batches for wastage form:', err);
      } finally {
        setFetchingBatches(false);
      }
    };
    loadBatches();
  }, []);

  const selectedBatch = batches.find(b => String(b.id) === formData.batchId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    if (selectedBatch && parseInt(formData.quantity) > selectedBatch.currentQuantity) {
      alert("Error: Wasted quantity exceeds available batch balance.");
      setLoading(false);
      return;
    }

    try {
      await apiClient('/api/inventory/procurement/wastage', {
        method: 'POST',
        body: JSON.stringify({
          batchId: formData.batchId,
          quantity: formData.quantity,
          reason: formData.reason,
          remarks: formData.remarks
        })
      });

      router.push('/dashboard/inventory/procurement/wastage');
    } catch (err: any) {
      alert(err.message || 'Failed to submit wastage write-off.');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 max-w-3xl mx-auto animate-fadeIn font-sans">
      
      <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 border-l-4 border-l-rose-500">
        <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Log Stock Wastage</h1>
        <p className="text-sm text-gray-500 mt-1">Record items that are unfit for sale to safely deduct them from active inventory ledger balances.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          
          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Medicine Lot & Batch *</label>
            <select
              required
              name="batchId"
              value={formData.batchId}
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-rose-500 outline-none"
            >
              <option value="">{fetchingBatches ? 'Loading batches...' : '-- Select Compromised Medicine Lot --'}</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.medicineName} (Lot: {b.batchNumber}) — Available: {b.currentQuantity} units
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
              max={selectedBatch?.currentQuantity || 9999}
              name="quantity" 
              value={formData.quantity} 
              onChange={handleChange}
              placeholder="e.g. 5"
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium focus:ring-2 focus:ring-rose-500 outline-none bg-white font-mono" 
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Loss Classification *</label>
            <select
              required
              name="reason"
              value={formData.reason}
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-rose-500 outline-none uppercase font-bold"
            >
              {reasonsList.map((reason, idx) => (
                <option key={idx} value={reason}>{reason}</option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 p-4 bg-gray-50 rounded-2xl border border-gray-200 flex justify-between items-center">
            <span className="text-sm font-bold text-gray-700">Selected Lot Availability:</span>
            <span className="text-sm font-black text-rose-600 font-mono">
              {selectedBatch ? `${selectedBatch.currentQuantity} units remaining` : 'Select a batch above'}
            </span>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Detailed Remarks / Auditor Notes *</label>
            <textarea 
              required
              rows={3}
              name="remarks" 
              value={formData.remarks} 
              onChange={handleChange}
              placeholder="Explain how the damage, expiry, or spoilage occurred..."
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium focus:ring-2 focus:ring-rose-500 outline-none bg-white" 
            />
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
          <Link 
            href="/dashboard/inventory/procurement/wastage"
            className="px-6 py-3 text-sm font-bold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors flex items-center"
          >
            Cancel
          </Link>
          <button 
            type="submit" 
            disabled={loading || (selectedBatch && parseInt(formData.quantity) > selectedBatch.currentQuantity)}
            className="px-8 py-3 text-sm font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-md shadow-rose-500/20 transition-all disabled:opacity-50"
          >
            {loading ? 'Processing Ledger...' : 'Submit Write-Off Request'}
          </button>
        </div>
      </form>
    </div>
  );
}