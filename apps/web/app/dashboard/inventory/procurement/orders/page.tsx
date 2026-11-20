'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { apiClient } from '@/lib/apiClient';
import { Search, Plus, Truck, X } from 'lucide-react';

interface POItemLine {
  id: number;
  medicineId: number;
  medicineName: string;
  orderedQuantity: number;
  receivedQuantity: number;
  rejectedQuantity: number;
  outstandingQuantity: number;
  unitCost: number;
}

interface PurchaseOrder {
  id: number;
  poNumber: string;
  sourceRequestId?: number | null;
  prNumber?: string | null;
  supplierId?: number | null;
  supplierName: string;
  supplierContactPerson?: string;
  supplierPhone?: string;
  supplierEmail?: string;
  supplierAddress?: string;
  supplierTaxPin?: string;
  status: string;
  expectedDeliveryDate: string | null;
  vatTax: string | number;
  grandTotal: string | number;
  createdAt: string;
  paymentTerms: string;
  totalOrdered?: number;
  totalReceived?: number;
  totalRejected?: number;
  totalOutstanding?: number;
  items?: POItemLine[];
}

export default function PurchaseOrdersPage() {
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState('ALL ORDERS');

  const [inspectPo, setInspectPo] = useState<PurchaseOrder | null>(null);

  // Modal State for Raising PO
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [medicines, setMedicines] = useState<any[]>([]);

  const [selectedSupplier, setSelectedSupplier] = useState('');
  const [creditTerms, setCreditTerms] = useState('Net 30');
  const [expectedDate, setExpectedDate] = useState('');
  const [orderItems, setOrderItems] = useState([{ medicineId: '', quantity: 1, unitCost: 0 }]);
  const [submitting, setSubmitting] = useState(false);

  const fetchOrders = useCallback(async () => {
    try {
      setLoading(true);
      let ordersData: any[] = [];
      let suppliersData: any[] = [];
      let medicinesData: any[] = [];

      try {
        const res = await apiClient('/api/inventory/procurement/orders');
        if (res) ordersData = Array.isArray(res) ? res : res.data || [];
      } catch (e) {
        console.error('Error fetching orders:', e);
      }

      try {
        const supRes = await apiClient('/api/inventory/procurement/suppliers');
        if (supRes) suppliersData = Array.isArray(supRes) ? supRes : supRes.suppliers || supRes.data || [];
      } catch (e) {
        console.error('Error fetching suppliers:', e);
      }

      try {
        const medRes = await apiClient('/api/medicines');
        if (medRes) medicinesData = Array.isArray(medRes) ? medRes : medRes.medicines || medRes.data || [];
      } catch (e) {
        console.error('Error fetching medicines:', e);
      }

      setOrders(ordersData);
      setSuppliers(suppliersData);
      setMedicines(medicinesData);
    } catch (error) {
      console.error('Failed to sync PO dashboard data:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const handleSupplierChange = (supId: string) => {
    setSelectedSupplier(supId);
    const found = suppliers.find((s) => String(s.id) === supId);
    if (found && found.paymentTerms) {
      setCreditTerms(found.paymentTerms);
    }
  };

  const handleMedicineChange = (index: number, medId: string) => {
    const updated = [...orderItems];
    updated[index].medicineId = medId;

    const matchedMed = medicines.find((m: any) => String(m.id) === medId);
    if (matchedMed) {
      updated[index].unitCost = Number(
        matchedMed.unitPurchaseCost || matchedMed.costPrice || matchedMed.sellingPrice || 0
      );
    }

    setOrderItems(updated);
  };

  const handleCreatePO = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      await apiClient('/api/inventory/procurement/orders', {
        method: 'POST',
        body: JSON.stringify({
          supplierId: selectedSupplier,
          paymentTerms: creditTerms,
          expectedDeliveryDate: expectedDate,
          items: orderItems,
        }),
      });
      setIsModalOpen(false);
      setOrderItems([{ medicineId: '', quantity: 1, unitCost: 0 }]);
      setSelectedSupplier('');
      setExpectedDate('');
      await fetchOrders();
    } catch (err: any) {
      alert(err.message || 'Failed to create purchase order.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredOrders = orders.filter((o) => {
    if (!o) return false;
    const query = (searchTerm || '').toLowerCase();
    if (query && !JSON.stringify(o).toLowerCase().includes(query)) return false;

    const st = String(o.status || '').toLowerCase();
    if (activeTab === 'DRAFT' && st !== 'draft') return false;
    if (activeTab === 'ISSUED' && st !== 'issued' && st !== 'pending' && st !== 'partially_received')
      return false;
    if (activeTab === 'COMPLETED' && st !== 'completed' && st !== 'received') return false;

    return true;
  });

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">
            Vendor Purchase Orders &amp; Contracts
          </h1>
          <p className="text-gray-500 text-xs sm:text-sm mt-1">
            Issue contractual POs to wholesale purveyors, trace linked requisitions, and receive stock into GRNs.
          </p>
        </div>
        <div className="flex items-center gap-3 w-full lg:w-auto">
          <Link
            href="/dashboard/inventory/procurement/grn"
            className="px-5 py-3.5 bg-white text-gray-700 hover:bg-gray-50 rounded-2xl text-xs font-bold border border-gray-200 transition-all shadow-sm flex items-center justify-center gap-2"
          >
            <Truck className="w-4 h-4 text-[#0554F4]" /> Receive Goods Inward (GRN)
          </Link>
          <button
            onClick={() => setIsModalOpen(true)}
            className="bg-[#0554F4] hover:bg-blue-700 text-white px-6 py-3.5 rounded-2xl text-xs font-bold shadow-md shadow-blue-500/20 transition-all flex items-center justify-center gap-2 flex-shrink-0"
          >
            <Plus className="w-4 h-4" /> Raise Purchase Order
          </button>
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
            placeholder="Search by PO #, PR #, or supplier name..."
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-xs font-medium text-gray-900 focus:ring-2 focus:ring-[#0554F4] outline-none bg-gray-50/50"
          />
        </div>

        <div className="flex items-center gap-1.5 w-full lg:w-auto justify-start lg:justify-end">
          {['ALL ORDERS', 'DRAFT', 'ISSUED', 'COMPLETED'].map((tab) => (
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
                  PO NUMBER &amp; ORIGIN
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">
                  SUPPLIER PURVEYOR
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">
                  STATUS
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">
                  QTY (REC / ORD)
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">
                  TOTAL (KES)
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">
                  EXPECTED DELIVERY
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
                    Syncing purchase orders...
                  </td>
                </tr>
              ) : filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-16 text-center text-gray-500">
                    No active purchase orders found.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => {
                  const st = String(order.status || 'issued').toLowerCase();
                  const isDone = st === 'completed' || st === 'received';

                  return (
                    <tr key={order.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-6 py-4 font-mono">
                        <p className="font-bold text-gray-900">{order.poNumber}</p>
                        {order.prNumber && (
                          <p className="text-[10px] text-[#0554F4] font-semibold">
                            From {order.prNumber}
                          </p>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-bold text-gray-900">
                          {order.supplierName || 'General Supplier'}
                        </p>
                        <p className="text-[10px] text-gray-400 uppercase font-mono">
                          {order.paymentTerms}
                          {order.supplierPhone ? ` • ${order.supplierPhone}` : ''}
                        </p>
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`px-3 py-1 inline-flex items-center gap-1 rounded-full text-[10px] font-bold uppercase ${
                            isDone
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-amber-50 text-amber-700 border border-amber-200'
                          }`}
                        >
                          {String(order.status).replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="px-6 py-4 font-mono text-gray-700">
                        {order.totalReceived ?? 0} / {order.totalOrdered ?? 0}
                      </td>
                      <td className="px-6 py-4 font-mono font-black text-gray-900">
                        KES {Number(order.grandTotal || 0).toLocaleString()}
                      </td>
                      <td className="px-6 py-4 font-mono text-gray-500">
                        {order.expectedDeliveryDate
                          ? new Date(order.expectedDeliveryDate).toLocaleDateString()
                          : '—'}
                      </td>
                      <td className="px-6 py-4 text-right whitespace-nowrap space-x-3">
                        <button
                          type="button"
                          onClick={() => setInspectPo(order)}
                          className="text-gray-700 hover:text-gray-900 font-bold text-xs"
                        >
                          Inspect
                        </button>
                        {!isDone && (
                          <Link
                            href={`/dashboard/inventory/procurement/grn?poId=${order.id}`}
                            className="text-[#0554F4] hover:text-blue-800 font-bold text-xs"
                          >
                            Receive GRN &rarr;
                          </Link>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* INSPECT PO MODAL */}
      {inspectPo && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-4">
            <div className="flex justify-between items-center pb-3 border-b border-gray-100">
              <div>
                <h3 className="text-lg font-black text-gray-900">{inspectPo.poNumber}</h3>
                <p className="text-xs text-gray-500">
                  Supplier: <strong>{inspectPo.supplierName}</strong>
                  {inspectPo.supplierAddress ? ` • ${inspectPo.supplierAddress}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectPo(null)}
                className="text-gray-400 hover:text-gray-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="divide-y divide-gray-100 border border-gray-100 rounded-2xl overflow-hidden text-xs">
              {(inspectPo.items || []).map((line) => (
                <div key={line.id} className="p-3 flex justify-between items-center bg-white">
                  <div>
                    <p className="font-bold text-gray-900">{line.medicineName}</p>
                    <p className="text-[11px] font-mono text-gray-500">
                      Ordered: {line.orderedQuantity} &bull; Received: {line.receivedQuantity} &bull;
                      Rejected: {line.rejectedQuantity} &bull; Outstanding:{' '}
                      <strong>{line.outstandingQuantity}</strong>
                    </p>
                  </div>
                  <span className="font-mono font-bold text-gray-900">
                    @ KES {Number(line.unitCost || 0).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-gray-100 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setInspectPo(null)}
                className="px-4 py-2 bg-gray-100 text-gray-700 rounded-xl text-xs font-bold"
              >
                Close
              </button>
              <Link
                href={`/dashboard/inventory/procurement/grn?poId=${inspectPo.id}`}
                className="px-5 py-2 bg-[#00A859] text-white rounded-xl text-xs font-bold"
              >
                Create GRN &rarr;
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* RAISE PURCHASE ORDER MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-6 animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-xl font-black text-gray-900">Raise External Purchase Order</h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Create binding wholesale commitment with pharmaceutical purveyor
                </p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-gray-400 hover:text-gray-700 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreatePO} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">
                    Select Supplier *
                  </label>
                  <select
                    required
                    value={selectedSupplier}
                    onChange={(e) => handleSupplierChange(e.target.value)}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    <option value="">-- Choose Approved Supplier --</option>
                    {suppliers.map((s: any) => (
                      <option key={s.id} value={s.id}>
                        {s.companyName || s.name} {s.taxPin ? `(PIN: ${s.taxPin})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">
                    Credit Terms *
                  </label>
                  <select
                    value={creditTerms}
                    onChange={(e) => setCreditTerms(e.target.value)}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    <option value="Net 30">Net 30 Days</option>
                    <option value="Net 14">Net 14 Days</option>
                    <option value="COD">Cash on Delivery (COD)</option>
                    <option value="Prepaid">Prepaid</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">
                  Expected Delivery Date
                </label>
                <input
                  type="date"
                  value={expectedDate}
                  onChange={(e) => setExpectedDate(e.target.value)}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none bg-gray-50/50 font-mono focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <label className="text-[11px] font-black uppercase text-gray-500">
                    Order Line Items
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setOrderItems([...orderItems, { medicineId: '', quantity: 1, unitCost: 0 }])
                    }
                    className="text-xs font-bold text-[#0554F4] hover:underline"
                  >
                    + Add Item
                  </button>
                </div>

                {orderItems.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-3">
                    <select
                      required
                      value={item.medicineId}
                      onChange={(e) => handleMedicineChange(idx, e.target.value)}
                      className="flex-1 px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                    >
                      <option value="">-- Select Inventory Medicine --</option>
                      {medicines.map((m: any) => (
                        <option key={m.id} value={m.id}>
                          {m.medicineName || m.name} ({m.sku || 'No SKU'})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      placeholder="Qty"
                      value={item.quantity}
                      onChange={(e) => {
                        const updated = [...orderItems];
                        updated[idx].quantity = parseInt(e.target.value) || 1;
                        setOrderItems(updated);
                      }}
                      className="w-20 px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none font-mono focus:ring-2 focus:ring-[#0554F4]"
                    />
                    <input
                      type="number"
                      min="0"
                      placeholder="Unit Cost"
                      value={item.unitCost}
                      onChange={(e) => {
                        const updated = [...orderItems];
                        updated[idx].unitCost = parseFloat(e.target.value) || 0;
                        setOrderItems(updated);
                      }}
                      className="w-28 px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none font-mono focus:ring-2 focus:ring-[#0554F4]"
                    />
                    <button
                      type="button"
                      onClick={() => setOrderItems(orderItems.filter((_, i) => i !== idx))}
                      className="text-gray-400 hover:text-rose-600 p-2 font-bold"
                    >
                      🗑️
                    </button>
                  </div>
                ))}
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
                  className="px-6 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-md disabled:opacity-50"
                >
                  {submitting ? 'Creating...' : 'Create Draft Purchase Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}