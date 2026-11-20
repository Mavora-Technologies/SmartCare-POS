'use client';

import { useState, useEffect, useCallback } from 'react';
import { apiClient } from '@/lib/apiClient';
import { Search, Plus, DollarSign, AlertTriangle, CheckCircle, Package } from 'lucide-react';

interface Invoice {
  id: number | string;
  invoiceNumber: string;
  internalRef: string;
  supplier: string;
  supplierPhone?: string;
  supplierEmail?: string;
  supplierTaxPin?: string;
  invoiceTotal: number;
  vatTax: string;
  balanceDue: string;
  paymentStatus: string;
  dueDate: string;
  poNumber?: string;
  grnNumber?: string;
  notes?: string;
}

export default function SupplierInvoicesPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [grns, setGrns] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState('All Invoices');

  // Modal State for Inward Bill & 3-Way Match
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [matchMode, setMatchMode] = useState<'GRN' | 'Manual'>('GRN');
  const [selectedGrnId, setSelectedGrnId] = useState('');
  const [selectedSupplier, setSelectedSupplier] = useState('');
  const [vendorInvoiceNo, setVendorInvoiceNo] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [invoiceTotal, setInvoiceTotal] = useState('');
  const [billingNotes, setBillingNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchInvoices = useCallback(async () => {
    try {
      setLoading(true);
      const [invRes, supRes, grnRes] = await Promise.all([
        apiClient('/api/supplier-invoices').catch(() => []),
        apiClient('/api/inventory/procurement/suppliers').catch(() => []),
        apiClient('/api/inventory/procurement/grn').catch(() => []),
      ]);

      if (Array.isArray(invRes)) setInvoices(invRes);
      if (Array.isArray(supRes)) setSuppliers(supRes);
      if (Array.isArray(grnRes)) setGrns(grnRes);
    } catch (error) {
      console.error('Failed to fetch supplier invoices data:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInvoices();
  }, [fetchInvoices]);

  const handleSelectGrn = (grnIdStr: string) => {
    setSelectedGrnId(grnIdStr);
    const matched = grns.find((g) => String(g.id) === grnIdStr);
    if (matched) {
      if (matched.supplierId) setSelectedSupplier(String(matched.supplierId));
      if (matched.acceptedValuation) setInvoiceTotal(String(matched.acceptedValuation));
      setBillingNotes(
        `3-Way Match with ${matched.grnNumber} (PO: ${matched.originPoNumber || '—'}, DN: ${matched.vendorDeliveryNote || '—'})`
      );
    }
  };

  const activeSupplierObj = suppliers.find((s) => String(s.id) === selectedSupplier);

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupplier) {
      alert('Please select a registered supplier.');
      return;
    }
    try {
      setSubmitting(true);
      await apiClient('/api/supplier-invoices', {
        method: 'POST',
        body: JSON.stringify({
          supplierId: Number(selectedSupplier),
          grnId: selectedGrnId ? Number(selectedGrnId) : null,
          invoiceNumber: vendorInvoiceNo.trim(),
          invoiceTotal: parseFloat(invoiceTotal) || 0,
          dueDate,
          notes: billingNotes.trim() || null,
        }),
      });
      setIsModalOpen(false);
      setSelectedGrnId('');
      setSelectedSupplier('');
      setVendorInvoiceNo('');
      setInvoiceTotal('');
      setDueDate('');
      setBillingNotes('');
      await fetchInvoices();
    } catch (err: any) {
      alert(err.message || 'Failed to post supplier invoice.');
    } finally {
      setSubmitting(false);
    }
  };

  const totalOutstandingAP = invoices
    .filter((i) => (i.paymentStatus || '').toLowerCase() !== 'paid')
    .reduce((acc, i) => acc + Number(i.invoiceTotal || 0), 0);

  const overdueCount = invoices.filter(
    (i) => (i.paymentStatus || '').toLowerCase() === 'overdue'
  ).length;

  const settledYTD = invoices
    .filter((i) => (i.paymentStatus || '').toLowerCase() === 'paid')
    .reduce((acc, i) => acc + Number(i.invoiceTotal || 0), 0);

  const filteredInvoices = invoices.filter((i) => {
    if (!i) return false;
    const query = (searchTerm || '').toLowerCase();
    if (query && !JSON.stringify(i).toLowerCase().includes(query)) return false;

    const s = (i.paymentStatus || '').toLowerCase();
    if (activeTab === 'UNPAID' && s !== 'pending' && s !== 'unpaid') return false;
    if (activeTab === 'OVERDUE' && s !== 'overdue') return false;
    if (activeTab === 'PAID' && s !== 'paid') return false;

    return true;
  });

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">
            Accounts Payable &amp; Supplier Invoices
          </h1>
          <p className="text-gray-500 text-xs sm:text-sm mt-1">
            Automated 3-way matching across POs, loading dock GRNs, and purveyor bills with KRA VAT accounting.
          </p>
        </div>
        <button
          onClick={() => setIsModalOpen(true)}
          className="bg-[#0554F4] hover:bg-blue-700 text-white px-6 py-3.5 rounded-2xl text-xs font-bold shadow-md shadow-blue-500/20 transition-all flex items-center justify-center gap-2 flex-shrink-0"
        >
          <Plus className="w-4 h-4" /> Inward Bill / Auto-Match GRN
        </button>
      </div>

      {/* 4 Top Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-5 w-full">
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              TOTAL OUTSTANDING AP
            </span>
            <div className="p-2.5 bg-rose-50 text-rose-600 rounded-2xl">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <h2 className="text-2xl font-black text-rose-600 tracking-tight">
              KES {totalOutstandingAP.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">Pending vendor payouts</p>
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              OVERDUE BILLS
            </span>
            <div className="p-2.5 bg-amber-50 text-amber-600 rounded-2xl">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <h2 className="text-2xl font-black text-amber-600 tracking-tight">
              {overdueCount} Invoices
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">Past credit terms</p>
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              SETTLED PAYOUTS YTD
            </span>
            <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-2xl">
              <CheckCircle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <h2 className="text-2xl font-black text-emerald-600 tracking-tight">
              KES {settledYTD.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">Disbursed via B2B/Bank</p>
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              VERIFIED GRNS
            </span>
            <div className="p-2.5 bg-blue-50 text-[#0554F4] rounded-2xl">
              <Package className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <h2 className="text-2xl font-black text-gray-900 tracking-tight">
              {grns.length} Received
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">Available for 3-way match</p>
          </div>
        </div>
      </div>

      {/* Search & Tabs Filter Bar */}
      <div className="flex flex-col lg:flex-row justify-between items-center gap-4 bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 w-full">
        <div className="relative w-full lg:w-[450px]">
          <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
            <Search className="w-4 h-4" />
          </span>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search vendor invoice #, internal ref, or supplier..."
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-xs font-medium text-gray-900 focus:ring-2 focus:ring-[#0554F4] outline-none bg-gray-50/50"
          />
        </div>

        <div className="flex items-center gap-1.5 w-full lg:w-auto justify-start lg:justify-end">
          {['All Invoices', 'UNPAID', 'OVERDUE', 'PAID'].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === tab
                  ? 'bg-gray-900 text-white shadow-sm'
                  : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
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
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">
                  VENDOR INVOICE #
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">
                  INTERNAL REF
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">
                  SUPPLIER PURVEYOR
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">
                  STATUS
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">
                  TAX (VAT 16%)
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">
                  INVOICE TOTAL
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">
                  BALANCE DUE
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">
                  PAYMENT DUE DATE
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider text-right">
                  ACTIONS
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs font-medium">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-6 py-16 text-center text-gray-400 animate-pulse">
                    Syncing accounts payable...
                  </td>
                </tr>
              ) : filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-6 py-16 text-center text-gray-500">
                    No supplier invoices found.
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => {
                  let statusBadge =
                    'bg-amber-50 text-amber-700 border border-amber-200';
                  const s = (inv.paymentStatus || '').toLowerCase();
                  if (s === 'paid') {
                    statusBadge = 'bg-emerald-50 text-emerald-700 border border-emerald-200';
                  } else if (s === 'overdue') {
                    statusBadge = 'bg-rose-50 text-rose-700 border border-rose-200';
                  }

                  return (
                    <tr key={inv.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-6 py-4 font-mono font-bold text-gray-900">
                        {inv.invoiceNumber}
                      </td>
                      <td className="px-6 py-4 font-mono text-gray-500">
                        <p>{inv.internalRef}</p>
                        {(inv.grnNumber || inv.poNumber) && (
                          <p className="text-[10px] text-[#0554F4]">
                            {[inv.grnNumber, inv.poNumber].filter(Boolean).join(' • ')}
                          </p>
                        )}
                      </td>
                      <td className="px-6 py-4 font-bold text-gray-900">
                        <p>{inv.supplier}</p>
                        {(inv.supplierPhone || inv.supplierTaxPin) && (
                          <p className="text-[10px] font-normal text-gray-400">
                            {[inv.supplierPhone, inv.supplierTaxPin ? `PIN: ${inv.supplierTaxPin}` : '']
                              .filter(Boolean)
                              .join(' • ')}
                          </p>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`px-3 py-1 inline-flex items-center gap-1 rounded-full text-[10px] font-bold ${statusBadge}`}
                        >
                          {(inv.paymentStatus || 'PENDING').toUpperCase()}
                        </span>
                      </td>
                      <td className="px-6 py-4 font-mono text-gray-600">
                        KES {Number(inv.vatTax || 0).toLocaleString()}
                      </td>
                      <td className="px-6 py-4 font-mono font-black text-gray-900">
                        KES {Number(inv.invoiceTotal || 0).toLocaleString()}
                      </td>
                      <td className="px-6 py-4 font-mono font-bold text-rose-600">
                        KES {Number(inv.balanceDue || 0).toLocaleString()}
                      </td>
                      <td className="px-6 py-4 font-mono text-gray-500">
                        {inv.dueDate ? new Date(inv.dueDate).toLocaleDateString() : '—'}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button
                          onClick={() =>
                            alert(
                              `Invoice: ${inv.invoiceNumber}\nSupplier: ${inv.supplier}\nTotal: KES ${Number(inv.invoiceTotal || 0).toLocaleString()}${inv.notes ? `\nNotes: ${inv.notes}` : ''}`
                            )
                          }
                          className="text-[#0554F4] hover:text-blue-800 font-bold text-xs"
                        >
                          Inspect &rarr;
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* INWARD BILL & 3-WAY MATCH MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-xl font-black text-gray-900">
                  Inward Supplier Bill &amp; 3-Way Match
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Link physical loading dock verification directly to Accounts Payable liability
                </p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-gray-400 hover:text-gray-700 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <div className="flex items-center gap-2 p-1 bg-gray-100 rounded-xl w-fit">
              <button
                type="button"
                onClick={() => setMatchMode('GRN')}
                className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                  matchMode === 'GRN' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'
                }`}
              >
                Auto-Match from Verified GRN
              </button>
              <button
                type="button"
                onClick={() => setMatchMode('Manual')}
                className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                  matchMode === 'Manual' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'
                }`}
              >
                Manual Entry
              </button>
            </div>

            <form onSubmit={handleCreateInvoice} className="space-y-4 text-xs">
              {matchMode === 'GRN' && (
                <div>
                  <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">
                    Select Verified GRN to Match
                  </label>
                  <select
                    value={selectedGrnId}
                    onChange={(e) => handleSelectGrn(e.target.value)}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    <option value="">-- Choose Verified GRN --</option>
                    {grns.map((g: any) => (
                      <option key={g.id} value={g.id}>
                        {g.grnNumber} • {g.originPoNumber} • {g.supplierName} (KES{' '}
                        {Number(g.acceptedValuation || 0).toLocaleString()})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">
                    Select Purveyor *
                  </label>
                  <select
                    required
                    value={selectedSupplier}
                    onChange={(e) => setSelectedSupplier(e.target.value)}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    <option value="">-- Choose Purveyor --</option>
                    {suppliers.map((s: any) => (
                      <option key={s.id} value={s.id}>
                        {s.companyName || s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">
                    Vendor Invoice # *
                  </label>
                  <input
                    required
                    type="text"
                    value={vendorInvoiceNo}
                    onChange={(e) => setVendorInvoiceNo(e.target.value)}
                    placeholder="e.g. INV-99021"
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl font-semibold text-gray-900 outline-none bg-gray-50/50"
                  />
                </div>
              </div>

              {activeSupplierObj && (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-700 flex flex-wrap gap-x-4 gap-y-1">
                  <span className="font-bold text-slate-900">
                    {activeSupplierObj.companyName || activeSupplierObj.name}
                  </span>
                  {activeSupplierObj.contactPerson && (
                    <span>Contact: {activeSupplierObj.contactPerson}</span>
                  )}
                  {activeSupplierObj.phone && <span>Tel: {activeSupplierObj.phone}</span>}
                  {activeSupplierObj.email && <span>Email: {activeSupplierObj.email}</span>}
                  {activeSupplierObj.address && <span>Address: {activeSupplierObj.address}</span>}
                  {activeSupplierObj.taxPin && <span>PIN: {activeSupplierObj.taxPin}</span>}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">
                    Invoice Total Amount (KES) *
                  </label>
                  <input
                    required
                    type="number"
                    min="1"
                    step="0.01"
                    value={invoiceTotal}
                    onChange={(e) => setInvoiceTotal(e.target.value)}
                    placeholder="e.g. 15000"
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl font-semibold text-gray-900 outline-none bg-gray-50/50 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">
                    Payment Due Date *
                  </label>
                  <input
                    required
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl font-semibold text-gray-900 outline-none bg-gray-50/50 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">
                  Billing Notes / 3-Way Match Audit
                </label>
                <input
                  type="text"
                  value={billingNotes}
                  onChange={(e) => setBillingNotes(e.target.value)}
                  placeholder="e.g. Matched with GRN delivery note and signed by lead pharmacist"
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl font-semibold text-gray-900 outline-none bg-gray-50/50"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl font-bold transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl font-bold transition-all shadow-md shadow-blue-500/20 disabled:opacity-50"
                >
                  {submitting ? 'Posting...' : 'Save & Post Invoice'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}