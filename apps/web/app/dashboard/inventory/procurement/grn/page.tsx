'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { apiClient } from '@/lib/apiClient';
import { Search, Truck, CheckCircle2, FileText, Plus } from 'lucide-react';

interface GRNRecord {
  id: number;
  grnNumber: string;
  originPoNumber: string;
  vendorDeliveryNote: string;
  supplierName: string;
  intakeDate: string;
  verifiedBy: string;
  status: string;
}

export default function GoodsInwardPage() {
  const [grns, setGrns] = useState<GRNRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Modal State for Dock Verification
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [pendingPOs, setPendingPOs] = useState<any[]>([]);
  const [selectedPoId, setSelectedPoId] = useState('');
  const [deliveryNoteRef, setDeliveryNoteRef] = useState('');
  const [inspectionNotes, setInspectionNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchGrns = async () => {
    try {
      setLoading(true);
      const [res, poRes] = await Promise.all([
        apiClient('/api/inventory/procurement/grn'),
        apiClient('/api/inventory/procurement/orders')
      ]);

      if (res && Array.isArray(res)) setGrns(res);
      if (poRes && Array.isArray(poRes)) {
        setPendingPOs(poRes.filter((o: any) => o.status !== 'completed'));
      }
    } catch (error) {
      console.error('Failed to fetch GRNs:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGrns();
  }, []);

  const handleDockVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      await apiClient('/api/inventory/procurement/grn/dock-verify', {
        method: 'POST',
        body: JSON.stringify({
          purchaseOrderId: selectedPoId,
          deliveryNoteRef,
          inspectionNotes,
          acceptedItems: [{ medicineId: 1, acceptedQty: 50, unitCost: 120 }]
        })
      });
      setIsModalOpen(false);
      setSelectedPoId('');
      setDeliveryNoteRef('');
      setInspectionNotes('');
      await fetchGrns();
    } catch (err: any) {
      alert(err.message || 'Failed to process dock delivery.');
    } finally {
      setSubmitting(false);
    }
  };

  // Crash-proof search filter
  const filteredGrns = grns.filter(g => {
    if (!g) return false;
    const query = (searchTerm || '').toLowerCase();
    return JSON.stringify(g).toLowerCase().includes(query);
  });

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Goods Inward & Receiving (GRN)</h1>
          <p className="text-gray-500 text-xs sm:text-sm mt-1">Verify delivered stock against Purchase Orders, log purveyor invoices, check cold-chain compliance, and credit inventory.</p>
        </div>
        <button 
          onClick={() => setIsModalOpen(true)}
          className="bg-[#0554F4] hover:bg-blue-700 text-white px-6 py-3.5 rounded-2xl text-xs font-bold shadow-md shadow-blue-500/20 transition-all flex items-center justify-center gap-2 flex-shrink-0"
        >
          <Truck className="w-4 h-4" /> Process Dock Delivery
        </button>
      </div>

      {/* Search Bar */}
      <div className="flex items-center gap-4 bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 w-full">
        <div className="relative w-full lg:w-[450px]">
          <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400"><Search className="w-4 h-4" /></span>
          <input 
            type="text" 
            value={searchTerm} 
            onChange={(e) => setSearchTerm(e.target.value)} 
            placeholder="Search GRN #, PO #, delivery note, or supplier..." 
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-xs font-medium text-gray-900 focus:ring-2 focus:ring-[#0554F4] outline-none bg-gray-50/50" 
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[1100px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/80">
              <tr>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">GRN NUMBER</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">ORIGIN PO #</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">VENDOR DELIVERY NOTE #</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">SUPPLIER PURVEYOR</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">INTAKE DATE</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">VERIFIED BY</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs font-medium">
              {loading ? (
                <tr><td colSpan={7} className="px-6 py-16 text-center text-gray-400 animate-pulse">Syncing goods received records...</td></tr>
              ) : filteredGrns.length === 0 ? (
                <tr><td colSpan={7} className="px-6 py-16 text-center text-gray-500">No verified goods receipts found.</td></tr>
              ) : (
                filteredGrns.map((grn) => (
                  <tr key={grn.id} className="hover:bg-gray-50/50 transition-colors">
                    <td className="px-6 py-4 font-mono font-bold text-gray-900">{grn.grnNumber}</td>
                    <td className="px-6 py-4 font-mono font-bold text-[#0554F4]">{grn.originPoNumber}</td>
                    <td className="px-6 py-4 font-mono text-gray-700">{grn.vendorDeliveryNote}</td>
                    <td className="px-6 py-4 font-bold text-gray-900">{grn.supplierName}</td>
                    <td className="px-6 py-4 font-mono text-gray-500">{grn.intakeDate}</td>
                    <td className="px-6 py-4 text-gray-600">{grn.verifiedBy}</td>
                    <td className="px-6 py-4 text-right">
                      <button onClick={() => alert(`Inspecting GRN Manifest: ${grn.grnNumber}`)} className="text-[#0554F4] hover:text-blue-800 font-bold text-xs">
                        Inspect Manifest &rarr;
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* PROCESS DOCK DELIVERY MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-6 animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-xl font-black text-gray-900">Receive Goods Delivery (Dock Verification)</h2>
                <p className="text-xs text-gray-500 mt-0.5">Match purchase order and verify batch physical intake</p>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-700 font-bold text-lg">✕</button>
            </div>

            <form onSubmit={handleDockVerify} className="space-y-5">
              <div>
                <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">Select Dispatched Purchase Order *</label>
                <select 
                  required
                  value={selectedPoId}
                  onChange={(e) => setSelectedPoId(e.target.value)}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                >
                  <option value="">-- Choose PO --</option>
                  {pendingPOs.map((po: any) => (
                    <option key={po.id} value={po.id}>{po.poNumber} ({po.supplierName || 'Purveyor'})</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">Purveyor Delivery Note / Invoice Ref # *</label>
                  <input 
                    required
                    type="text"
                    value={deliveryNoteRef}
                    onChange={(e) => setDeliveryNoteRef(e.target.value)}
                    placeholder="e.g. DN-998812 / INV-771"
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none bg-gray-50/50"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">Dock Inspection Notes</label>
                  <input 
                    type="text"
                    value={inspectionNotes}
                    onChange={(e) => setInspectionNotes(e.target.value)}
                    placeholder="e.g. Cold chain temp probe reading: 3.5°C"
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none bg-gray-50/50"
                  />
                </div>
              </div>

              <div className="p-4 bg-emerald-50/60 rounded-2xl border border-emerald-100 text-xs text-emerald-900 space-y-1">
                <p className="font-bold">Automated Inventory Ledger Credit:</p>
                <p className="text-emerald-700">Confirming this delivery will instantly credit accepted quantities into active branch inventory batches and update PO status to completed.</p>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button 
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold transition-all"
                >
                  Cancel
                </button>
                <button 
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 bg-[#00A859] hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-emerald-500/20 disabled:opacity-50"
                >
                  {submitting ? 'Verifying...' : 'Confirm Delivery & Credit Ledger'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}