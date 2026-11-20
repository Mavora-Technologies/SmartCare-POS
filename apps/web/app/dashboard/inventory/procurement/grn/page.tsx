'use client';

import { useState, useEffect, useCallback, Suspense, JSX } from 'react';
import { useSearchParams } from 'next/navigation';
import { apiClient } from '@/lib/apiClient';
import { Search, Truck, X, Loader2 } from 'lucide-react';

interface GRNLineItem {
  id: number;
  medicineId: number;
  medicineName: string;
  batchNumber: string;
  expiryDate: string | null;
  orderedQuantity: number;
  receivedQuantity: number;
  rejectedQuantity: number;
  outstandingQuantity: number;
  unitCost: number;
  lineTotal: number;
}

interface GRNRecord {
  id: number;
  grnNumber: string;
  originPoNumber: string;
  vendorDeliveryNote: string;
  supplierName: string;
  supplierContactPerson?: string;
  supplierPhone?: string;
  supplierEmail?: string;
  supplierAddress?: string;
  supplierTaxPin?: string;
  inspectionNotes?: string;
  totalOrderedQty?: number;
  totalReceivedQty?: number;
  totalRejectedQty?: number;
  totalOutstandingQty?: number;
  intakeDate: string;
  verifiedBy: string;
  status: string;
  items?: GRNLineItem[];
}

interface DockLineDraft {
  purchaseOrderItemId: number;
  medicineId: number;
  medicineName: string;
  orderedQuantity: number;
  remainingBalance: number;
  receivedQuantity: number;
  rejectedQuantity: number;
  unitCost: number;
  batchNumber: string;
  expiryDate: string;
}

function GoodsInwardContent(): JSX.Element {
  const searchParams = useSearchParams();
  const queryPoId = searchParams?.get('poId');

  const [grns, setGrns] = useState<GRNRecord[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [pendingPOs, setPendingPOs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  const [inspectedGrn, setInspectedGrn] = useState<GRNRecord | null>(null);

  // Modal State for Dock Verification
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedPoId, setSelectedPoId] = useState('');
  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [dockLines, setDockLines] = useState<DockLineDraft[]>([]);
  const [deliveryNoteRef, setDeliveryNoteRef] = useState('');
  const [inspectionNotes, setInspectionNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const applySelectedPO = useCallback(
    (poIdStr: string, poList: any[], supList: any[]) => {
      setSelectedPoId(poIdStr);
      const po = poList.find((p) => String(p.id) === poIdStr);
      if (!po) {
        setDockLines([]);
        setSelectedSupplierId('');
        return;
      }

      if (po.supplierId) {
        setSelectedSupplierId(String(po.supplierId));
      } else if (supList[0]) {
        setSelectedSupplierId(String(supList[0].id));
      }

      const lines: DockLineDraft[] = (po.items || []).map((line: any) => {
        const ordered = Number(line.orderedQuantity || 0);
        const rem = Math.max(0, Number(line.outstandingQuantity ?? ordered));
        return {
          purchaseOrderItemId: Number(line.id),
          medicineId: Number(line.medicineId),
          medicineName: String(line.medicineName || `Medicine #${line.medicineId}`),
          orderedQuantity: ordered,
          remainingBalance: rem,
          receivedQuantity: rem,
          rejectedQuantity: 0,
          unitCost: Number(line.unitCost || 0),
          batchNumber: '',
          expiryDate: '',
        };
      });
      setDockLines(lines);
    },
    []
  );

  const fetchGrns = useCallback(async () => {
    try {
      setLoading(true);
      const [res, poRes, supRes] = await Promise.all([
        apiClient('/api/inventory/procurement/grn').catch(() => []),
        apiClient('/api/inventory/procurement/orders').catch(() => []),
        apiClient('/api/inventory/procurement/suppliers').catch(() => []),
      ]);

      const grnList = Array.isArray(res) ? res : [];
      const supList = Array.isArray(supRes) ? supRes : [];
      const openPos = Array.isArray(poRes)
        ? poRes.filter(
            (o: any) => !['completed', 'received'].includes(String(o.status || '').toLowerCase())
          )
        : [];

      setGrns(grnList);
      setSuppliers(supList);
      setPendingPOs(openPos);

      if (queryPoId) {
        const matchPo = openPos.find((o: any) => String(o.id) === String(queryPoId));
        if (matchPo) {
          setIsModalOpen(true);
          applySelectedPO(String(matchPo.id), openPos, supList);
        }
      }
    } catch (error) {
      console.error('Failed to fetch GRNs:', error);
    } finally {
      setLoading(false);
    }
  }, [queryPoId, applySelectedPO]);

  useEffect(() => {
    fetchGrns();
  }, [fetchGrns]);

  const activeSupplierObj = suppliers.find((s) => String(s.id) === selectedSupplierId);

  const handleDockVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPoId) return;

    for (const dl of dockLines) {
      if (dl.receivedQuantity + dl.rejectedQuantity > dl.remainingBalance) {
        alert(
          `Received + Rejected (${dl.receivedQuantity + dl.rejectedQuantity}) exceeds remaining PO balance (${dl.remainingBalance}) for ${dl.medicineName}.`
        );
        return;
      }
    }

    try {
      setSubmitting(true);
      const res = await apiClient('/api/inventory/procurement/grn/dock-verify', {
        method: 'POST',
        body: JSON.stringify({
          purchaseOrderId: Number(selectedPoId),
          supplierId: selectedSupplierId ? Number(selectedSupplierId) : null,
          deliveryNoteRef: deliveryNoteRef.trim(),
          inspectionNotes: inspectionNotes.trim() || null,
          items: dockLines.map((dl) => ({
            purchaseOrderItemId: dl.purchaseOrderItemId,
            medicineId: dl.medicineId,
            receivedQuantity: Number(dl.receivedQuantity || 0),
            rejectedQuantity: Number(dl.rejectedQuantity || 0),
            unitCost: Number(dl.unitCost || 0),
            batchNumber: dl.batchNumber.trim() || null,
            expiryDate: dl.expiryDate || null,
          })),
        }),
      });
      setIsModalOpen(false);
      setSelectedPoId('');
      setSelectedSupplierId('');
      setDockLines([]);
      setDeliveryNoteRef('');
      setInspectionNotes('');
      await fetchGrns();
      if (res?.message) alert(res.message);
    } catch (err: any) {
      alert(err.message || 'Failed to process dock delivery.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredGrns = grns.filter((g) => {
    if (!g) return false;
    const query = (searchTerm || '').toLowerCase();
    return JSON.stringify(g).toLowerCase().includes(query);
  });

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">
            Goods Inward &amp; Receiving (GRN)
          </h1>
          <p className="text-gray-500 text-xs sm:text-sm mt-1">
            Receive stock against Purchase Orders, record accepted vs. damaged/rejected quantities, and credit inventory.
          </p>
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
          <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
            <Search className="w-4 h-4" />
          </span>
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
          <table className="w-full min-w-[1150px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/80">
              <tr>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">
                  GRN NUMBER
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">
                  ORIGIN PO #
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">
                  VENDOR DELIVERY NOTE #
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">
                  SUPPLIER PURVEYOR
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">
                  REC / REJ / OUT
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">
                  INTAKE DATE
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
                    Syncing goods received records...
                  </td>
                </tr>
              ) : filteredGrns.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-16 text-center text-gray-500">
                    No verified goods receipts found.
                  </td>
                </tr>
              ) : (
                filteredGrns.map((grn) => (
                  <tr key={grn.id} className="hover:bg-gray-50/50 transition-colors">
                    <td className="px-6 py-4 font-mono font-bold text-gray-900">{grn.grnNumber}</td>
                    <td className="px-6 py-4 font-mono font-bold text-[#0554F4]">
                      {grn.originPoNumber}
                    </td>
                    <td className="px-6 py-4 font-mono text-gray-700">
                      {grn.vendorDeliveryNote}
                    </td>
                    <td className="px-6 py-4">
                      <p className="font-bold text-gray-900">{grn.supplierName}</p>
                      {(grn.supplierPhone || grn.supplierAddress) && (
                        <p className="text-[10px] text-gray-400">
                          {[grn.supplierPhone, grn.supplierAddress].filter(Boolean).join(' • ')}
                        </p>
                      )}
                    </td>
                    <td className="px-6 py-4 font-mono">
                      <span className="text-emerald-700 font-bold">
                        +{grn.totalReceivedQty ?? 0}
                      </span>{' '}
                      /{' '}
                      <span className="text-rose-600 font-bold">
                        -{grn.totalRejectedQty ?? 0}
                      </span>{' '}
                      / <span className="text-gray-600">{grn.totalOutstandingQty ?? 0}</span>
                    </td>
                    <td className="px-6 py-4 font-mono text-gray-500">{grn.intakeDate}</td>
                    <td className="px-6 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => setInspectedGrn(grn)}
                        className="text-[#0554F4] hover:text-blue-800 font-bold text-xs"
                      >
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

      {/* INSPECT GRN MANIFEST MODAL */}
      {inspectedGrn && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center pb-3 border-b border-gray-100">
              <div>
                <h3 className="text-lg font-black text-gray-900">{inspectedGrn.grnNumber}</h3>
                <p className="text-xs text-gray-500">
                  Origin PO: <strong>{inspectedGrn.originPoNumber}</strong> &bull; Delivery Note:{' '}
                  <strong>{inspectedGrn.vendorDeliveryNote}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedGrn(null)}
                className="text-gray-400 hover:text-gray-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-gray-50 border border-gray-100 text-xs space-y-1">
              <p className="font-bold text-gray-900">{inspectedGrn.supplierName}</p>
              <p className="text-gray-600">
                {[
                  inspectedGrn.supplierContactPerson,
                  inspectedGrn.supplierPhone,
                  inspectedGrn.supplierEmail,
                  inspectedGrn.supplierAddress,
                  inspectedGrn.supplierTaxPin ? `PIN: ${inspectedGrn.supplierTaxPin}` : '',
                ]
                  .filter(Boolean)
                  .join(' • ') || 'Registered Tenant Supplier'}
              </p>
            </div>

            <div className="divide-y divide-gray-100 border border-gray-100 rounded-2xl overflow-hidden text-xs">
              {(inspectedGrn.items || []).map((li) => (
                <div key={li.id} className="p-3 flex justify-between items-center bg-white">
                  <div>
                    <p className="font-bold text-gray-900">{li.medicineName}</p>
                    <p className="text-[11px] font-mono text-gray-500">
                      Batch: {li.batchNumber || '—'} &bull; Ordered: {li.orderedQuantity} &bull;
                      Accepted: <strong className="text-emerald-700">{li.receivedQuantity}</strong>{' '}
                      &bull; Rejected:{' '}
                      <strong className="text-rose-600">{li.rejectedQuantity}</strong> &bull;
                      Outstanding: <strong>{li.outstandingQuantity}</strong>
                    </p>
                  </div>
                  <span className="font-mono font-bold text-gray-900">
                    KES {Number(li.lineTotal || 0).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-gray-100 flex justify-end">
              <button
                type="button"
                onClick={() => setInspectedGrn(null)}
                className="px-5 py-2 bg-gray-100 text-gray-700 rounded-xl text-xs font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PROCESS DOCK DELIVERY MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 animate-fadeIn max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-xl font-black text-gray-900">
                  Receive Goods Delivery (Dock Verification)
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Match purchase order, verify accepted vs. rejected quantities, and credit stock
                </p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-gray-400 hover:text-gray-700 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleDockVerify} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">
                    Select Purchase Order *
                  </label>
                  <select
                    required
                    value={selectedPoId}
                    onChange={(e) => applySelectedPO(e.target.value, pendingPOs, suppliers)}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    <option value="">-- Choose PO --</option>
                    {pendingPOs.map((po: any) => (
                      <option key={po.id} value={po.id}>
                        {po.poNumber} ({po.supplierName || 'Purveyor'})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">
                    Registered Supplier *
                  </label>
                  <select
                    required
                    value={selectedSupplierId}
                    onChange={(e) => setSelectedSupplierId(e.target.value)}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    <option value="">-- Choose Supplier --</option>
                    {suppliers.map((s: any) => (
                      <option key={s.id} value={s.id}>
                        {s.companyName || s.name}
                      </option>
                    ))}
                  </select>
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
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">
                    Purveyor Delivery Note / Invoice Ref # *
                  </label>
                  <input
                    required
                    type="text"
                    value={deliveryNoteRef}
                    onChange={(e) => setDeliveryNoteRef(e.target.value)}
                    placeholder="e.g. DN-998812 / INV-771"
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl font-semibold text-gray-900 outline-none bg-gray-50/50"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">
                    Dock Inspection / Receiving Notes
                  </label>
                  <input
                    type="text"
                    value={inspectionNotes}
                    onChange={(e) => setInspectionNotes(e.target.value)}
                    placeholder="e.g. Cold chain temp 3.5°C, seal intact"
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl font-semibold text-gray-900 outline-none bg-gray-50/50"
                  />
                </div>
              </div>

              {dockLines.length > 0 && (
                <div className="space-y-2.5 border border-gray-200 rounded-2xl p-3.5 bg-gray-50/50">
                  <p className="text-[11px] font-black uppercase text-gray-600">
                    Line-Item Quantities (Ordered / Received / Rejected / Outstanding)
                  </p>
                  {dockLines.map((dl, idx) => {
                    const outQty = Math.max(
                      0,
                      dl.remainingBalance -
                        Number(dl.receivedQuantity || 0) -
                        Number(dl.rejectedQuantity || 0)
                    );
                    return (
                      <div
                        key={dl.purchaseOrderItemId}
                        className="p-3 bg-white rounded-xl border border-gray-200 space-y-2"
                      >
                        <div className="flex justify-between items-center">
                          <span className="font-bold text-gray-900">{dl.medicineName}</span>
                          <span className="font-mono text-[11px] text-gray-500">
                            Ordered: {dl.orderedQuantity} &bull; Open Bal: {dl.remainingBalance}
                            &bull; Outstanding: <strong>{outQty}</strong>
                          </span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold text-emerald-700">
                              Received (Accepted)
                            </label>
                            <input
                              type="number"
                              min="0"
                              max={dl.remainingBalance}
                              value={dl.receivedQuantity}
                              onChange={(e) => {
                                const next = [...dockLines];
                                next[idx].receivedQuantity = Math.max(
                                  0,
                                  Number(e.target.value) || 0
                                );
                                setDockLines(next);
                              }}
                              className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg font-mono font-bold text-gray-900"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-rose-600">
                              Damaged / Rejected
                            </label>
                            <input
                              type="number"
                              min="0"
                              max={dl.remainingBalance}
                              value={dl.rejectedQuantity}
                              onChange={(e) => {
                                const next = [...dockLines];
                                next[idx].rejectedQuantity = Math.max(
                                  0,
                                  Number(e.target.value) || 0
                                );
                                setDockLines(next);
                              }}
                              className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg font-mono font-bold text-gray-900"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-gray-500">
                              Batch #
                            </label>
                            <input
                              type="text"
                              value={dl.batchNumber}
                              onChange={(e) => {
                                const next = [...dockLines];
                                next[idx].batchNumber = e.target.value;
                                setDockLines(next);
                              }}
                              placeholder="Auto if blank"
                              className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg font-mono text-gray-900"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-gray-500">
                              Expiry Date
                            </label>
                            <input
                              type="date"
                              value={dl.expiryDate}
                              onChange={(e) => {
                                const next = [...dockLines];
                                next[idx].expiryDate = e.target.value;
                                setDockLines(next);
                              }}
                              className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg font-mono text-gray-900"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="p-4 bg-emerald-50/60 rounded-2xl border border-emerald-100 text-emerald-900 space-y-1">
                <p className="font-bold">Automated Inventory Ledger Credit:</p>
                <p className="text-emerald-700">
                  Only accepted/received quantities credit medicine batches and inventory balances;
                  damaged/rejected units are excluded from sellable stock.
                </p>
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
                  className="px-6 py-2.5 bg-[#00A859] hover:bg-emerald-700 text-white rounded-xl font-bold transition-all shadow-md shadow-emerald-500/20 disabled:opacity-50"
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

export default function GoodsInwardPage(): JSX.Element {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#f8fafc]">
          <Loader2 className="w-8 h-8 animate-spin text-[#0554F4]" />
        </div>
      }
    >
      <GoodsInwardContent />
    </Suspense>
  );
}