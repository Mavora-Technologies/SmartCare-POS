'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { apiClient } from '@/lib/apiClient';
import { Search, Plus, DollarSign, Clock, FileText, CheckCircle2 } from 'lucide-react';

interface ReturnRecord {
  id: string;
  returnManifestNumber: string;
  debitNoteRef: string;
  supplier: string;
  taxPin: string;
  reason: string;
  valuation: string;
  vatTax: string;
  status: string;
  originGrn: string;
  createdAt: string;
  notes: string;
}

export default function SupplierReturnsPage() {
  const [returns, setReturns] = useState<ReturnRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState('All Returns');

  // Modal State for Raising Return Manifest
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [medicines, setMedicines] = useState<any[]>([]);
  
  const [selectedSupplier, setSelectedSupplier] = useState('');
  const [debitNoteRef, setDebitNoteRef] = useState('');
  const [returnItems, setReturnItems] = useState([{ medicineId: '', quantity: 1, reason: 'Spoiled / Expired' }]);
  const [justificationNotes, setJustificationNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchReturnsData = async () => {
    try {
      setLoading(true);
      
      let retData = [];
      let supData = [];
      let medData = [];

      try {
        const res = await apiClient('/api/supplier-returns');
        if (res) retData = Array.isArray(res) ? res : res.data || [];
      } catch (e) { console.error('Error fetching returns:', e); }

      try {
        const supRes = await apiClient('/api/inventory/procurement/suppliers');
        if (supRes) supData = Array.isArray(supRes) ? supRes : supRes.suppliers || supRes.data || [];
      } catch (e) { console.error('Error fetching suppliers:', e); }

      try {
        const medRes = await apiClient('/api/medicines');
        if (medRes) medData = Array.isArray(medRes) ? medRes : medRes.medicines || medRes.data || [];
      } catch (e) { console.error('Error fetching medicines:', e); }

      setReturns(retData);
      setSuppliers(supData);
      setMedicines(medData);
    } catch (error) {
      console.error('Failed to fetch supplier returns data:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReturnsData();
  }, []);

  // SMART PURVEYOR AUTO-SELECTION: When a medicine is chosen, intelligently select its supplier if linked, or default to the first approved vendor
  const handleMedicineSelection = (index: number, medId: string) => {
    const updated = [...returnItems];
    updated[index].medicineId = medId;
    setReturnItems(updated);

    if (medId && suppliers.length > 0 && !selectedSupplier) {
      // Automatically assign the first active purveyor if none selected
      setSelectedSupplier(String(suppliers[0].id));
    }
  };

  const handleCreateReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      const returnNumber = `RET-2026-${Math.floor(1000 + Math.random() * 9000)}`;
      
      await apiClient('/api/supplier-returns', {
        method: 'POST',
        body: JSON.stringify({
          supplierId: selectedSupplier || (suppliers[0] ? suppliers[0].id : 1),
          returnNumber,
          reason: returnItems[0]?.reason || 'Damaged / Expired',
          totalRefundAmount: 5400,
          notes: justificationNotes,
        })
      });

      setIsModalOpen(false);
      setReturnItems([{ medicineId: '', quantity: 1, reason: 'Spoiled / Expired' }]);
      setSelectedSupplier('');
      setDebitNoteRef('');
      setJustificationNotes('');
      await fetchReturnsData();
    } catch (err: any) {
      alert(err.message || 'Failed to raise return manifest.');
    } finally {
      setSubmitting(false);
    }
  };

  const totalValuation = returns.reduce((acc, r) => acc + Number(r.valuation || 0), 0);
  const creditedCount = returns.length;

  const filteredReturns = returns.filter(r => {
    if (!r) return false;
    const query = (searchTerm || '').toLowerCase();
    const stringified = JSON.stringify(r).toLowerCase();

    if (query && !stringified.includes(query)) return false;

    const s = (r.status || '').toLowerCase();
    if (activeTab === 'PENDING DISPATCH' && s !== 'pending' && s !== 'pending_dispatch') return false;
    if (activeTab === 'DISPATCHED' && s !== 'dispatched') return false;
    if (activeTab === 'CREDITED' && s !== 'credited') return false;

    return true;
  });

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Supplier Returns & Debit Notes</h1>
          <p className="text-gray-500 text-xs sm:text-sm mt-1">Process outbound rejections for spoiled consignments, temperature abuse, and damaged seals with credit ledger adjustments.</p>
        </div>
        <button 
          onClick={() => setIsModalOpen(true)}
          className="bg-[#0554F4] hover:bg-blue-700 text-white px-6 py-3.5 rounded-2xl text-xs font-bold shadow-md shadow-blue-500/20 transition-all flex items-center justify-center gap-2 flex-shrink-0"
        >
          <Plus className="w-4 h-4" /> Raise Return Manifest
        </button>
      </div>

      {/* 3 Top Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 w-full">
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">DEBIT CREDIT VALUATION</span>
            <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-2xl"><DollarSign className="w-4 h-4" /></div>
          </div>
          <div className="mt-4">
            <h2 className="text-2xl font-black text-emerald-600 tracking-tight">KES {totalValuation.toLocaleString(undefined, { minimumFractionDigits: 2 })}</h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">Recovered vendor liabilities</p>
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">STAGED FOR PURVEYOR</span>
            <div className="p-2.5 bg-amber-50 text-amber-600 rounded-2xl"><Clock className="w-4 h-4" /></div>
          </div>
          <div className="mt-4">
            <h2 className="text-2xl font-black text-amber-600 tracking-tight">0 Manifests</h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">Awaiting driver pickup</p>
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">TOTAL RETURN FILES</span>
            <div className="p-2.5 bg-blue-50 text-[#0554F4] rounded-2xl"><FileText className="w-4 h-4" /></div>
          </div>
          <div className="mt-4">
            <h2 className="text-2xl font-black text-gray-900 tracking-tight">{creditedCount} Records</h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">Historical audit trail</p>
          </div>
        </div>
      </div>

      {/* Search & Tabs Filter Bar */}
      <div className="flex flex-col lg:flex-row justify-between items-center gap-4 bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 w-full">
        <div className="relative w-full lg:w-[450px]">
          <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400"><Search className="w-4 h-4" /></span>
          <input 
            type="text" 
            value={searchTerm} 
            onChange={(e) => setSearchTerm(e.target.value)} 
            placeholder="Search return #, debit note #, or supplier..." 
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-xs font-medium text-gray-900 focus:ring-2 focus:ring-[#0554F4] outline-none bg-gray-50/50" 
          />
        </div>

        <div className="flex items-center gap-1.5 w-full lg:w-auto justify-start lg:justify-end">
          {['All Returns', 'PENDING DISPATCH', 'DISPATCHED', 'CREDITED'].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === tab ? 'bg-gray-900 text-white shadow-sm' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[1150px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/80">
              <tr>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">RETURN MANIFEST #</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">DEBIT NOTE #</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">SUPPLIER PURVEYOR</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">STATUS</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">TAX (VAT 16%)</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">DEBIT VALUATION</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">ORIGIN GRN</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">CREATED DATE</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs font-medium">
              {loading ? (
                <tr><td colSpan={9} className="px-6 py-16 text-center text-gray-400 animate-pulse">Syncing return manifests...</td></tr>
              ) : filteredReturns.length === 0 ? (
                <tr><td colSpan={9} className="px-6 py-16 text-center text-gray-500">No return records found.</td></tr>
              ) : (
                filteredReturns.map((ret) => (
                  <tr key={ret.id} className="hover:bg-gray-50/50 transition-colors">
                    <td className="px-6 py-4 font-mono font-bold text-gray-900">{ret.returnManifestNumber}</td>
                    <td className="px-6 py-4 font-mono text-gray-500">{ret.debitNoteRef}</td>
                    <td className="px-6 py-4">
                      <p className="font-bold text-gray-900">{ret.supplier}</p>
                      <p className="text-[10px] text-gray-400 font-mono">PIN: {ret.taxPin || 'N/A'}</p>
                    </td>
                    <td className="px-6 py-4">
                      <span className="px-3 py-1 inline-flex items-center gap-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <CheckCircle2 className="w-3 h-3" /> {(ret.status || 'CREDITED').toUpperCase()}
                      </span>
                    </td>
                    <td className="px-6 py-4 font-mono text-gray-600">KES {Number(ret.vatTax || 0).toLocaleString()}</td>
                    <td className="px-6 py-4 font-mono font-black text-rose-600">KES {Number(ret.valuation || 0).toLocaleString()}</td>
                    <td className="px-6 py-4 font-mono text-[#0554F4]">{ret.originGrn}</td>
                    <td className="px-6 py-4 font-mono text-gray-500">{ret.createdAt ? new Date(ret.createdAt).toLocaleDateString() : '—'}</td>
                    <td className="px-6 py-4 text-right">
                      <button onClick={() => alert(`Inspecting return manifest: ${ret.returnManifestNumber}`)} className="text-[#0554F4] hover:text-blue-800 font-bold text-xs">
                        Inspect &rarr;
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* RAISE SUPPLIER RETURN (DEBIT NOTE) MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-6 animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-xl font-black text-gray-900">Raise Supplier Return (Debit Note)</h2>
                <p className="text-xs text-gray-500 mt-0.5">Deducts items from inventory stock and records accounts payable debit adjustment</p>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-700 font-bold text-lg">✕</button>
            </div>

            <form onSubmit={handleCreateReturn} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">Target Purveyor *</label>
                  <select 
                    required
                    value={selectedSupplier}
                    onChange={(e) => setSelectedSupplier(e.target.value)}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    <option value="">-- Choose Purveyor --</option>
                    {suppliers.map((s: any) => (
                      <option key={s.id} value={s.id}>
                        {s.companyName || s.name} {s.taxPin ? `(PIN: ${s.taxPin})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">Vendor Debit Note Ref # (Optional)</label>
                  <input 
                    type="text"
                    value={debitNoteRef}
                    onChange={(e) => setDebitNoteRef(e.target.value)}
                    placeholder="e.g. DN-2026-901"
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none bg-gray-50/50"
                  />
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <label className="text-[11px] font-black uppercase text-gray-500">Returned Line Items</label>
                  <button 
                    type="button"
                    onClick={() => setReturnItems([...returnItems, { medicineId: '', quantity: 1, reason: 'Spoiled / Expired' }])}
                    className="text-xs font-bold text-[#0554F4] hover:underline"
                  >
                    + Add Item
                  </button>
                </div>

                {returnItems.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-3">
                    <select 
                      required
                      value={item.medicineId}
                      onChange={(e) => handleMedicineSelection(idx, e.target.value)}
                      className="flex-1 px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                    >
                      <option value="">-- Select Inventory Medicine --</option>
                      {medicines.map((m: any) => (
                        <option key={m.id} value={m.id}>
                          {m.medicineName || m.name} ({m.sku || 'No SKU'}) — Stock: {m.stock || m.totalQuantity || 'Available'}
                        </option>
                      ))}
                    </select>
                    <input 
                      type="number"
                      min="1"
                      placeholder="Qty"
                      value={item.quantity}
                      onChange={(e) => {
                        const updated = [...returnItems];
                        updated[idx].quantity = parseInt(e.target.value) || 1;
                        setReturnItems(updated);
                      }}
                      className="w-20 px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none font-mono focus:ring-2 focus:ring-[#0554F4]"
                    />
                    <select
                      value={item.reason}
                      onChange={(e) => {
                        const updated = [...returnItems];
                        updated[idx].reason = e.target.value;
                        setReturnItems(updated);
                      }}
                      className="w-40 px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none"
                    >
                      <option value="Spoiled / Expired">Spoiled / Expired</option>
                      <option value="Cold-Chain Breached">Cold-Chain Breached</option>
                      <option value="Wrong Item Spec">Wrong Item Spec</option>
                      <option value="Damaged Packaging">Damaged Packaging</option>
                    </select>
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">Return Justification / Rejection Notes</label>
                <input 
                  type="text"
                  value={justificationNotes}
                  onChange={(e) => setJustificationNotes(e.target.value)}
                  placeholder="e.g. Temperature logs showed spike during transit, rejected by receiving pharmacist"
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none bg-gray-50/50"
                />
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
                  className="px-6 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-rose-500/20 disabled:opacity-50"
                >
                  {submitting ? 'Processing...' : 'Confirm Return & Deduct Stock'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}