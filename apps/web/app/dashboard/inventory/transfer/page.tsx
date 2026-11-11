'use client';

import { useState, useEffect } from 'react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

interface TransferRecord {
  id: number;
  transferId: string;
  date: string;
  routeFrom: string;
  routeTo: string;
  medicineName: string;
  batchNumber: string;
  quantity: number;
  status: string;
  notes?: string;
}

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

export default function BranchTransfersPage() {
  const [transfers, setTransfers] = useState<TransferRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  
  // Modals state
  const [showModal, setShowModal] = useState(false);
  const [selectedTransfer, setSelectedTransfer] = useState<TransferRecord | null>(null);

  // Dynamic dropdown lists for modal
  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [fetchingOptions, setFetchingOptions] = useState(false);

  // Form states
  const [destinationBranchId, setDestinationBranchId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [remarks, setRemarks] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchTransfers();
  }, []);

  const fetchTransfers = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${API_URL}/api/inventory/transfers`);
      if (res.ok) {
        const data = await res.json();
        setTransfers(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.error('Failed to fetch transfers:', err);
    } finally {
      setLoading(false);
    }
  };

  // Fetch live dropdown options when opening the request modal
  const openTransferModal = async () => {
    setShowModal(true);
    try {
      setFetchingOptions(true);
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
      console.error('Failed to load system dropdown records:', err);
    } finally {
      setFetchingOptions(false);
    }
  };

  const selectedBatch = batches.find(b => String(b.id) === batchId);

  const handleCreateTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatch) return;

    const transferQty = Number(quantity);
    if (transferQty > selectedBatch.currentQuantity) {
      alert("Error: Transfer quantity exceeds available stock in the selected batch.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/api/inventory/transfers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          batchId: selectedBatch.id,
          medicineId: selectedBatch.medicineId,
          quantity: transferQty,
          destinationBranchId: Number(destinationBranchId),
          remarks
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to submit transfer.');

      setShowModal(false);
      setDestinationBranchId('');
      setBatchId('');
      setQuantity('');
      setRemarks('');
      fetchTransfers();
    } catch (err: any) {
      alert(err.message || 'Transfer submission failed');
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = transfers.filter(t => 
    t.transferId.toLowerCase().includes(searchTerm.toLowerCase()) ||
    t.routeTo.toLowerCase().includes(searchTerm.toLowerCase()) ||
    t.medicineName.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 bg-gray-50 min-h-screen">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Branch Transfers</h1>
          <p className="text-gray-500 text-xs sm:text-sm mt-1">Manage and track internal medicine transfers between pharmacy branches.</p>
        </div>
        <button
          onClick={openTransferModal}
          className="w-full sm:w-auto px-6 py-3.5 bg-[#366498] hover:bg-[#23456b] text-white text-sm font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
        >
          <span>📦</span> Request New Transfer
        </button>
      </div>

      <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4 bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 w-full">
        <div className="relative w-full md:w-96">
          <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">🔍</span>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by Transfer ID, Branch, or Medicine..."
            className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:ring-2 focus:ring-[#366498] outline-none bg-gray-50/50"
          />
        </div>
      </div>

      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[900px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/80">
              <tr>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">Transfer ID & Date</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">Route (From &rarr; To)</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">Medicine & Batch</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">Quantity</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">Status</th>
                <th className="px-6 py-4 text-right text-xs font-bold text-gray-500 uppercase">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {loading ? (
                <tr><td colSpan={6} className="px-6 py-16 text-center text-gray-400 font-medium animate-pulse">Loading branch transfers...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={6} className="px-6 py-16 text-center text-gray-500 font-medium">No branch transfers found matching your criteria.</td></tr>
              ) : (
                filtered.map((t) => (
                  <tr key={t.id} className="hover:bg-gray-50/50 transition-colors">
                    <td className="px-6 py-4 font-mono font-bold text-gray-900">
                      {t.transferId}
                      <p className="text-xs text-gray-400 font-normal mt-0.5">{new Date(t.date).toLocaleDateString()}</p>
                    </td>
                    <td className="px-6 py-4 font-medium text-gray-700">
                      <span className="text-gray-500">{t.routeFrom}</span> &rarr; <span className="font-bold text-gray-900">{t.routeTo}</span>
                    </td>
                    <td className="px-6 py-4">
                      <p className="font-bold text-gray-900">{t.medicineName}</p>
                      <p className="text-xs text-gray-400 font-mono mt-0.5">Batch: {t.batchNumber}</p>
                    </td>
                    <td className="px-6 py-4 font-black text-gray-900">{t.quantity} <span className="text-xs font-normal text-gray-400">units</span></td>
                    <td className="px-6 py-4">
                      <span className="px-3 py-1 inline-flex text-xs font-bold rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        {t.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedTransfer(t);
                        }}
                        className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold transition-all shadow-sm cursor-pointer"
                      >
                        View Details
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Request New Transfer Modal with System Dropdowns */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 space-y-6 shadow-2xl border border-gray-100">
            <div className="flex justify-between items-center border-b border-gray-100 pb-4">
              <h3 className="text-xl font-black text-gray-900">Request Branch Transfer</h3>
              <button onClick={() => setShowModal(false)} className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center font-bold text-gray-700 cursor-pointer">&times;</button>
            </div>

            {fetchingOptions ? (
              <div className="py-12 text-center text-gray-400 font-medium animate-pulse">
                Loading system batches and branches...
              </div>
            ) : (
              <form onSubmit={handleCreateTransfer} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Destination Branch (To) *</label>
                  <select
                    required
                    value={destinationBranchId}
                    onChange={(e) => setDestinationBranchId(e.target.value)}
                    className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm font-medium bg-white focus:ring-2 focus:ring-[#366498] outline-none"
                  >
                    <option value="">-- Select Destination Branch --</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>{b.branchName}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">System Inventory Batch *</label>
                  <select
                    required
                    value={batchId}
                    onChange={(e) => setBatchId(e.target.value)}
                    className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm font-medium bg-white focus:ring-2 focus:ring-[#366498] outline-none"
                  >
                    <option value="">-- Select Medicine & Batch --</option>
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.medicineName} (Batch: {b.batchNumber}) — Available: {b.currentQuantity} units
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Transfer Quantity *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    max={selectedBatch?.currentQuantity || 9999}
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    placeholder="e.g. 50"
                    className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-[#366498]"
                  />
                  {selectedBatch && (
                    <p className={`text-xs mt-1.5 font-bold ${Number(quantity) > selectedBatch.currentQuantity ? 'text-red-600' : 'text-emerald-600'}`}>
                      Remaining in batch after transfer: {Math.max(0, selectedBatch.currentQuantity - (Number(quantity) || 0))} units
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase mb-1">Remarks / Reason</label>
                  <input
                    type="text"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="e.g. Stock replenishment for branch"
                    className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-[#366498]"
                  />
                </div>

                <div className="pt-3 flex gap-3">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold rounded-xl cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || (selectedBatch && Number(quantity) > selectedBatch.currentQuantity)}
                    className="flex-1 py-3 bg-[#366498] hover:bg-[#23456b] text-white font-bold rounded-xl shadow-md cursor-pointer disabled:opacity-50"
                  >
                    {submitting ? 'Sending...' : 'Send Transfer'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* View Details Modal */}
      {selectedTransfer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 space-y-6 shadow-2xl border border-gray-100">
            <div className="flex justify-between items-center border-b border-gray-100 pb-4">
              <div>
                <h3 className="text-xl font-black text-gray-900">Transfer Details #{selectedTransfer.transferId}</h3>
                <p className="text-xs text-gray-500 mt-0.5">Executed on {new Date(selectedTransfer.date).toLocaleString()}</p>
              </div>
              <button 
                onClick={() => setSelectedTransfer(null)}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 flex items-center justify-center font-bold text-gray-700 cursor-pointer"
              >
                &times;
              </button>
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex justify-between p-3 bg-gray-50 rounded-xl">
                <span className="text-gray-500 font-medium">Route:</span>
                <span className="font-bold text-gray-900">{selectedTransfer.routeFrom} &rarr; {selectedTransfer.routeTo}</span>
              </div>
              <div className="flex justify-between p-3 bg-gray-50 rounded-xl">
                <span className="text-gray-500 font-medium">Medicine Item:</span>
                <span className="font-bold text-gray-900">{selectedTransfer.medicineName}</span>
              </div>
              <div className="flex justify-between p-3 bg-gray-50 rounded-xl">
                <span className="text-gray-500 font-medium">Batch Reference:</span>
                <span className="font-mono font-bold text-gray-900">{selectedTransfer.batchNumber}</span>
              </div>
              <div className="flex justify-between p-3 bg-gray-50 rounded-xl">
                <span className="text-gray-500 font-medium">Transferred Quantity:</span>
                <span className="font-black text-gray-900">{selectedTransfer.quantity} units</span>
              </div>
              <div className="flex justify-between p-3 bg-gray-50 rounded-xl">
                <span className="text-gray-500 font-medium">Transfer Status:</span>
                <span className="font-bold text-emerald-700">{selectedTransfer.status}</span>
              </div>
            </div>

            <div className="pt-2">
              <button
                onClick={() => setSelectedTransfer(null)}
                className="w-full py-3 bg-[#366498] hover:bg-[#23456b] text-white font-bold rounded-xl shadow-md transition-all cursor-pointer"
              >
                Close Details
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}