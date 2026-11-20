'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { apiClient } from '@/lib/apiClient';
import {
  Plus,
  Search,
  CheckCircle2,
  Clock,
  ArrowRightLeft,
  Eye,
  X,
} from 'lucide-react';

interface PurchaseRequestItem {
  id: number;
  medicineId: number;
  medicineName: string;
  quantity: number;
  unitCost: number;
}

interface PurchaseRequest {
  id: number;
  poNumber: string;
  status: string;
  expectedDeliveryDate: string | null;
  totalCost: number;
  createdAt: string;
  supplierId?: number | null;
  supplierName: string;
  items?: PurchaseRequestItem[];
}

export default function PurchaseRequestsPage() {
  const [requests, setRequests] = useState<PurchaseRequest[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState('ALL');
  const [actionId, setActionId] = useState<number | null>(null);

  // Inspect / Convert Modal
  const [inspectedRx, setInspectedRx] = useState<PurchaseRequest | null>(null);
  const [convertTarget, setConvertTarget] = useState<PurchaseRequest | null>(null);
  const [convertSupplierId, setConvertSupplierId] = useState('');
  const [convertTerms, setConvertTerms] = useState('Net 30');
  const [convertDeliveryDate, setConvertDeliveryDate] = useState('');
  const [converting, setConverting] = useState(false);

  const fetchRequests = useCallback(async () => {
    try {
      setLoading(true);
      const [reqData, supData] = await Promise.all([
        apiClient('/api/inventory/procurement'),
        apiClient('/api/inventory/procurement/suppliers').catch(() => []),
      ]);
      if (Array.isArray(reqData)) {
        setRequests(reqData);
      } else if (Array.isArray(reqData?.data)) {
        setRequests(reqData.data);
      }
      if (Array.isArray(supData)) {
        setSuppliers(supData);
      }
    } catch (err) {
      console.error('Failed to fetch purchase requests:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  const handleApprove = async (reqItem: PurchaseRequest) => {
    try {
      setActionId(reqItem.id);
      await apiClient(`/api/inventory/procurement/requests/${reqItem.id}/approve`, {
        method: 'POST',
      });
      await fetchRequests();
    } catch (err: any) {
      alert(err.message || 'Failed to approve purchase request.');
    } finally {
      setActionId(null);
    }
  };

  const openConvertModal = (reqItem: PurchaseRequest) => {
    setConvertTarget(reqItem);
    const defaultSup =
      reqItem.supplierId && suppliers.some((s) => Number(s.id) === Number(reqItem.supplierId))
        ? String(reqItem.supplierId)
        : suppliers[0]
          ? String(suppliers[0].id)
          : '';
    setConvertSupplierId(defaultSup);
    setConvertTerms('Net 30');
    setConvertDeliveryDate(
      reqItem.expectedDeliveryDate ? String(reqItem.expectedDeliveryDate).slice(0, 10) : ''
    );
  };

  const handleConvertToPo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!convertTarget) return;
    try {
      setConverting(true);
      const res = await apiClient(
        `/api/inventory/procurement/requests/${convertTarget.id}/convert-to-po`,
        {
          method: 'POST',
          body: JSON.stringify({
            supplierId: convertSupplierId ? Number(convertSupplierId) : null,
            paymentTerms: convertTerms,
            expectedDeliveryDate: convertDeliveryDate || null,
          }),
        }
      );
      setConvertTarget(null);
      await fetchRequests();
      alert(res?.message || 'Converted purchase request into Purchase Order.');
    } catch (err: any) {
      alert(err.message || 'Failed to convert to Purchase Order.');
    } finally {
      setConverting(false);
    }
  };

  const filteredRequests = requests.filter((r) => {
    if (!r) return false;
    const query = (searchTerm || '').toLowerCase();
    if (query && !JSON.stringify(r).toLowerCase().includes(query)) return false;

    const st = String(r.status || '').toLowerCase();
    if (activeTab === 'PENDING' && st !== 'pending') return false;
    if (activeTab === 'APPROVED' && st !== 'approved' && st !== 'converted_to_po') return false;

    return true;
  });

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">
            Purchase Requests &amp; Dispensary Orders
          </h1>
          <p className="text-gray-500 text-xs sm:text-sm mt-1">
            Approve internal requisitions and convert them directly into linked Vendor Purchase Orders.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/dashboard/inventory/procurement/orders"
            className="px-4 py-3.5 bg-white hover:bg-gray-50 text-gray-800 border border-gray-200 text-xs font-bold rounded-2xl shadow-sm transition-all"
          >
            View Purchase Orders &rarr;
          </Link>
          <Link
            href="/dashboard/inventory/procurement/requests/new"
            className="px-6 py-3.5 bg-[#0554F4] hover:bg-blue-700 text-white text-xs sm:text-sm font-bold rounded-2xl shadow-md shadow-blue-500/20 transition-all flex items-center justify-center gap-2 flex-shrink-0"
          >
            <Plus className="w-4 h-4" /> Submit Requisition
          </Link>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col lg:flex-row justify-between items-center gap-4 bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 w-full">
        <div className="relative w-full lg:w-[450px]">
          <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
            <Search className="w-4 h-4" />
          </span>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by requisition #, supplier, or status..."
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-xs font-medium text-gray-900 focus:ring-2 focus:ring-[#0554F4] outline-none bg-gray-50/50"
          />
        </div>

        <div className="flex items-center gap-1.5 w-full lg:w-auto justify-start lg:justify-end">
          {['ALL', 'PENDING', 'APPROVED'].map((tab) => (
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
          <table className="w-full min-w-[1080px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/80">
              <tr>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">
                  REQUISITION #
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">
                  DEPARTMENT / OUTLET
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">
                  SUPPLIER
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">
                  ESTIMATED COMMITMENT
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">
                  APPROVAL STATUS
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">
                  CREATED DATE
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider text-right">
                  ACTIONS
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs font-medium">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-16 text-center text-gray-400 animate-pulse">
                    Syncing purchase pipeline...
                  </td>
                </tr>
              ) : filteredRequests.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-16 text-center text-gray-500">
                    No purchase requisitions found.
                  </td>
                </tr>
              ) : (
                filteredRequests.map((reqItem) => {
                  const st = String(reqItem.status || 'pending').toLowerCase();
                  const isApproved = st === 'approved';
                  const isConverted = st === 'converted_to_po';

                  return (
                    <tr key={reqItem.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-6 py-4 font-mono font-bold text-gray-900">
                        {reqItem.poNumber}
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-bold text-gray-800">DISPENSARY UNIT</p>
                        <p className="text-[10px] text-gray-400">Main Pharmacy Line</p>
                      </td>
                      <td className="px-6 py-4 font-medium text-gray-700">
                        {reqItem.supplierName || 'General Supplier'}
                      </td>
                      <td className="px-6 py-4 font-mono font-black text-gray-900">
                        KES{' '}
                        {Number(reqItem.totalCost || 0).toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                        })}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`px-3 py-1 inline-flex items-center gap-1.5 rounded-full text-[10px] font-bold ${
                            isConverted
                              ? 'bg-blue-50 text-blue-700 border border-blue-200'
                              : isApproved
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {isApproved || isConverted ? (
                            <CheckCircle2 className="w-3 h-3" />
                          ) : (
                            <Clock className="w-3 h-3" />
                          )}
                          {String(reqItem.status || 'PENDING').toUpperCase()}
                        </span>
                      </td>
                      <td className="px-6 py-4 font-mono text-gray-500">
                        {reqItem.createdAt
                          ? new Date(reqItem.createdAt).toLocaleDateString()
                          : '—'}
                      </td>
                      <td className="px-6 py-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          {st === 'pending' && (
                            <button
                              type="button"
                              disabled={actionId === reqItem.id}
                              onClick={() => handleApprove(reqItem)}
                              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-sm disabled:opacity-50"
                            >
                              {actionId === reqItem.id ? '...' : 'Approve'}
                            </button>
                          )}
                          {isApproved && (
                            <button
                              type="button"
                              onClick={() => openConvertModal(reqItem)}
                              className="px-3 py-1.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-sm inline-flex items-center gap-1"
                            >
                              <ArrowRightLeft className="w-3.5 h-3.5" /> Convert to PO
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setInspectedRx(reqItem)}
                            className="px-3 py-1.5 bg-white hover:bg-gray-50 text-[#0554F4] border border-blue-200 rounded-xl text-xs font-bold inline-flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" /> Inspect
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* CONVERT PR TO PO MODAL */}
      {convertTarget && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5">
            <div className="flex justify-between items-start pb-3 border-b border-gray-100">
              <div>
                <h2 className="text-xl font-black text-gray-900">
                  Convert {convertTarget.poNumber} to Purchase Order
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Carries over requested items, quantities, and unit costs into a linked PO.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConvertTarget(null)}
                className="text-gray-400 hover:text-gray-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConvertToPo} className="space-y-4 text-xs">
              <div>
                <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">
                  Registered Supplier *
                </label>
                <select
                  required
                  value={convertSupplierId}
                  onChange={(e) => setConvertSupplierId(e.target.value)}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl font-semibold bg-white text-gray-900"
                >
                  <option value="">-- Choose Registered Supplier --</option>
                  {suppliers.map((s: any) => (
                    <option key={s.id} value={s.id}>
                      {s.companyName || s.name} {s.taxPin ? `(PIN: ${s.taxPin})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">
                    Credit Terms
                  </label>
                  <select
                    value={convertTerms}
                    onChange={(e) => setConvertTerms(e.target.value)}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl font-semibold bg-white text-gray-900"
                  >
                    <option value="Net 30">Net 30 Days</option>
                    <option value="Net 14">Net 14 Days</option>
                    <option value="COD">Cash on Delivery (COD)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">
                    Expected Delivery Date
                  </label>
                  <input
                    type="date"
                    value={convertDeliveryDate}
                    onChange={(e) => setConvertDeliveryDate(e.target.value)}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl font-mono text-gray-900"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setConvertTarget(null)}
                  className="px-4 py-2.5 bg-gray-100 text-gray-700 rounded-xl font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={converting}
                  className="px-6 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl font-bold shadow-md disabled:opacity-50"
                >
                  {converting ? 'Converting...' : 'Create Purchase Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* INSPECT MODAL */}
      {inspectedRx && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-4">
            <div className="flex justify-between items-center pb-3 border-b border-gray-100">
              <h3 className="text-lg font-black text-gray-900">
                Requisition {inspectedRx.poNumber}
              </h3>
              <button
                type="button"
                onClick={() => setInspectedRx(null)}
                className="text-gray-400 hover:text-gray-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <p>
                <span className="font-bold text-gray-500">Supplier:</span>{' '}
                <span className="font-bold text-gray-900">{inspectedRx.supplierName}</span>
              </p>
              <p>
                <span className="font-bold text-gray-500">Status:</span>{' '}
                <span className="font-bold text-[#0554F4]">
                  {String(inspectedRx.status).toUpperCase()}
                </span>
              </p>
              <p>
                <span className="font-bold text-gray-500">Estimated Commitment:</span>{' '}
                <span className="font-mono font-black text-gray-900">
                  KES {Number(inspectedRx.totalCost || 0).toLocaleString()}
                </span>
              </p>
            </div>
            <div className="pt-3 border-t border-gray-100 flex justify-end">
              <button
                type="button"
                onClick={() => setInspectedRx(null)}
                className="px-5 py-2 bg-gray-100 text-gray-700 rounded-xl text-xs font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}