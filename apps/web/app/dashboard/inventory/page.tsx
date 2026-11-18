'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiClient } from '@/lib/apiClient';
import { Truck, Clock, Package, Search, Plus, Building2 } from 'lucide-react';

interface ConsignmentRecord {
  id: number;
  stoNumber: string;
  origin: string;
  destination: string;
  vehiclePlate: string;
  driverName: string;
  valuation: number;
  lossValuation?: number;
  status: 'RECEIVED & STORED' | 'PENDING' | 'IN TRANSIT' | 'SHRINKAGE WRITTEN-OFF';
  dispatchedDate: string;
  receivedDate: string;
}

export default function StockTransportOrdersPage() {
  const [consignments, setConsignments] = useState<ConsignmentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('All Transfers');
  
  // Modal State for Raising STO
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [branches, setBranches] = useState<any[]>([]);
  const [medicines, setMedicines] = useState<any[]>([]);
  const [sourceBranch, setSourceBranch] = useState('Nairobi CBD Main Hub');
  const [destBranch, setDestBranch] = useState('Kilimani Express Outlet');
  const [transferItems, setTransferItems] = useState([{ medicineId: '', qty: 20 }]);
  const [logisticsRef, setLogisticsRef] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchConsignments = async () => {
    try {
      setLoading(true);
      const [res, branchRes, medsRes] = await Promise.all([
        apiClient('/api/inventory/transfers'),
        apiClient('/api/branches'),
        apiClient('/api/medicines')
      ]);

      if (res) {
        const raw = Array.isArray(res) ? res : res.data || [];
        
        // INTERCEPT AND STRIP ALL NULLS FROM THE BACKEND
        const safeMappedData = raw.map((t: any) => ({
          id: t.id,
          stoNumber: String(t.stoNumber || t.sto_number || `STO-2026-${t.id}`),
          origin: String(t.originBranch || t.origin_branch || 'Nairobi CBD Main Hub'),
          destination: String(t.destinationBranch || t.destination_branch || 'Kilimani Express Outlet'),
          vehiclePlate: String(t.carrierFleet || t.carrier_fleet || 'Not Assigned'),
          driverName: String(t.driverName || t.driver_name || 'Pending Assignment'),
          valuation: Number(t.transferValuation || t.transfer_valuation || 0),
          lossValuation: t.lossValuation ? Number(t.lossValuation) : undefined,
          status: String(t.status || 'PENDING') as any,
          dispatchedDate: t.dispatchedDate ? new Date(t.dispatchedDate).toLocaleDateString() : '—',
          receivedDate: t.receivedDate ? new Date(t.receivedDate).toLocaleDateString() : '—'
        }));
        
        setConsignments(safeMappedData);
      }

      if (branchRes) setBranches(Array.isArray(branchRes) ? branchRes : branchRes.branches || []);
      if (medsRes) setMedicines(Array.isArray(medsRes) ? medsRes : medsRes.medicines || []);
    } catch (err: any) {
      console.error('Failed to fetch STO consignments:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchConsignments();
  }, []);

  const handleCreateSTO = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      await apiClient('/api/inventory/transfers', {
        method: 'POST',
        body: JSON.stringify({
          sourceBranch,
          destinationBranch: destBranch,
          items: transferItems,
          logisticsRef
        })
      });
      setIsModalOpen(false);
      setTransferItems([{ medicineId: '', qty: 20 }]);
      setLogisticsRef('');
      await fetchConsignments();
    } catch (err: any) {
      alert(err.message || 'Failed to create Stock Transport Order.');
    } finally {
      setSubmitting(false);
    }
  };

  // SAFE FILTERING: Uses isolated string variables
  const filteredConsignments = consignments.filter((c) => {
    const query = String(searchQuery || '').toLowerCase();
    
    const safeSto = String(c.stoNumber || '').toLowerCase();
    const safeOrigin = String(c.origin || '').toLowerCase();
    const safeDest = String(c.destination || '').toLowerCase();
    const safePlate = String(c.vehiclePlate || '').toLowerCase();
    const safeDriver = String(c.driverName || '').toLowerCase();

    const matchesSearch = 
      safeSto.includes(query) || 
      safeOrigin.includes(query) || 
      safeDest.includes(query) || 
      safePlate.includes(query) || 
      safeDriver.includes(query);

    if (!matchesSearch) return false;

    if (activeTab === 'Pending') return c.status === 'PENDING';
    if (activeTab === 'In Transit') return c.status === 'IN TRANSIT';
    if (activeTab === 'Completed') return c.status === 'RECEIVED & STORED';
    if (activeTab === 'Shrinkage Claim') return c.status === 'SHRINKAGE WRITTEN-OFF';

    return true;
  });

  const totalInTransitValuation = consignments
    .filter(c => c.status === 'IN TRANSIT' || c.status === 'PENDING')
    .reduce((acc, c) => acc + (c.valuation || 0), 0);

  const pendingOrdersCount = consignments.filter(c => c.status === 'PENDING').length;

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f4f7f9] min-h-screen font-sans">
      
      {/* 1. Breadcrumb & Main Header */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-2 text-xs font-bold text-[#1a56db]">
          <Link href="/dashboard/inventory" className="hover:underline">Inventory Ledger</Link>
          <span className="text-gray-400">&gt;</span>
          <span className="text-gray-600">Inter-Branch Logistics</span>
        </div>

        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-200/80 w-full">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Stock Transport Orders (STO) & Consignments</h1>
            <p className="text-gray-500 text-xs sm:text-sm mt-1">Coordinate central pharmacy bulk replenishment, in-transit fleet custody, cold-chain waybills, and shrinkage write-offs.</p>
          </div>
          <div className="flex items-center gap-3 w-full lg:w-auto">
            <button
              onClick={() => alert('Fleet Console: Active delivery trucks and cold-chain monitors are online.')}
              className="px-4 py-3 bg-white hover:bg-gray-50 text-gray-700 rounded-2xl text-xs font-bold border border-gray-200 transition-all shadow-sm flex items-center justify-center gap-2"
            >
              <Truck className="w-4 h-4 text-blue-600" /> Fleet Console
            </button>
            <button
              onClick={() => setIsModalOpen(true)}
              className="bg-[#0554F4] hover:bg-blue-700 text-white px-5 py-3 rounded-2xl text-xs font-bold transition-all shadow-md shadow-blue-500/20 flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" /> Raise Stock Transport Order
            </button>
          </div>
        </div>
      </div>

      {/* 2. Top 3 Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 w-full">
        
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-200/80 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">IN-TRANSIT FLEET CUSTODY</span>
            <div className="p-2.5 bg-blue-50 text-[#0554F4] rounded-2xl"><Truck className="w-4 h-4" /></div>
          </div>
          <div className="mt-4">
            <h2 className="text-2xl font-black text-[#0554F4] tracking-tight">KES {totalInTransitValuation.toLocaleString(undefined, { minimumFractionDigits: 2 })}</h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">Across active shipments</p>
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-200/80 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">REQUISITIONS PENDING PICK</span>
            <div className="p-2.5 bg-amber-50 text-amber-600 rounded-2xl"><Clock className="w-4 h-4" /></div>
          </div>
          <div className="mt-4">
            <h2 className="text-2xl font-black text-amber-600 tracking-tight">{pendingOrdersCount} Orders</h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">Awaiting central warehouse dispatch</p>
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-200/80 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">TOTAL CONSIGNMENTS</span>
            <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-2xl"><Package className="w-4 h-4" /></div>
          </div>
          <div className="mt-4">
            <h2 className="text-2xl font-black text-gray-900 tracking-tight">{consignments.length} Records</h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">Audited multi-branch transfers</p>
          </div>
        </div>

      </div>

      {/* 3. Control Search & Tab Filter Bar */}
      <div className="flex flex-col lg:flex-row justify-between items-center gap-4 bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-200/80 w-full">
        <div className="relative w-full lg:w-96">
          <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400"><Search className="w-4 h-4" /></span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by STO #, branch, vehicle plate, or driver..."
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-xs font-medium text-gray-900 focus:ring-2 focus:ring-[#1a56db] outline-none bg-gray-50/50"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 w-full lg:w-auto justify-start lg:justify-end">
          {['All Transfers', 'Pending', 'In Transit', 'Completed', 'Shrinkage Claim'].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === tab
                  ? 'bg-gray-900 text-white shadow-sm'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* 4. Main Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-200/80 w-full overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[1050px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/80">
              <tr>
                <th className="px-6 py-4 text-[11px] font-black text-gray-400 uppercase tracking-wider">STO NUMBER</th>
                <th className="px-6 py-4 text-[11px] font-black text-gray-400 uppercase tracking-wider">ORIGIN — DESTINATION ROUTE</th>
                <th className="px-6 py-4 text-[11px] font-black text-gray-400 uppercase tracking-wider">CARRIER & FLEET</th>
                <th className="px-6 py-4 text-[11px] font-black text-gray-400 uppercase tracking-wider">TRANSFER VALUATION</th>
                <th className="px-6 py-4 text-[11px] font-black text-gray-400 uppercase tracking-wider">STATUS</th>
                <th className="px-6 py-4 text-[11px] font-black text-gray-400 uppercase tracking-wider">DISPATCHED DATE</th>
                <th className="px-6 py-4 text-[11px] font-black text-gray-400 uppercase tracking-wider">RECEIVED DATE</th>
                <th className="px-6 py-4 text-[11px] font-black text-gray-400 uppercase tracking-wider text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs font-medium">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-16 text-center text-gray-400 font-medium animate-pulse">
                    Syncing transport orders...
                  </td>
                </tr>
              ) : filteredConsignments.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-16 text-center text-gray-500 font-medium">
                    No transport orders found matching your criteria.
                  </td>
                </tr>
              ) : (
                filteredConsignments.map((c) => (
                  <tr key={c.id} className="hover:bg-gray-50/50 transition-colors">
                    
                    <td className="px-6 py-4 font-mono font-bold text-gray-900">{c.stoNumber}</td>
                    
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-1.5 text-gray-800 font-bold">
                        <Building2 className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        <span>{c.origin}</span>
                        <span className="text-[#0554F4] font-normal">&rarr;</span>
                        <span className="text-gray-900">{c.destination}</span>
                      </div>
                    </td>

                    <td className="px-6 py-4">
                      <p className="font-mono font-bold text-gray-900">{c.vehiclePlate}</p>
                      <p className="text-[11px] text-gray-400 mt-0.5">Driver: {c.driverName}</p>
                    </td>

                    <td className="px-6 py-4 font-mono font-black text-gray-900">
                      KES {c.valuation.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      {c.lossValuation && c.lossValuation > 0 ? (
                        <p className="text-[10px] text-rose-600 font-bold mt-0.5">-KES {c.lossValuation.toLocaleString()} (Loss)</p>
                      ) : null}
                    </td>

                    <td className="px-6 py-4">
                      <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[10px] font-bold ${
                        c.status === 'RECEIVED & STORED' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                        c.status === 'PENDING' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                        c.status === 'IN TRANSIT' ? 'bg-blue-50 text-[#0554F4] border border-blue-200' :
                        'bg-purple-50 text-purple-700 border border-purple-200'
                      }`}>
                        {c.status === 'RECEIVED & STORED' && <span>✓</span>} {c.status}
                      </span>
                    </td>

                    <td className="px-6 py-4 text-gray-500 font-mono">{c.dispatchedDate}</td>
                    <td className="px-6 py-4 text-gray-500 font-mono">{c.receivedDate}</td>

                    <td className="px-6 py-4 text-right">
                      <button 
                        onClick={() => alert(`Inspecting waybill manifest for STO: ${c.stoNumber}`)}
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

      {/* 5. RAISE STOCK TRANSPORT ORDER MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-6 animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-xl font-black text-gray-900">Initiate Stock Transport Order (STO)</h2>
                <p className="text-xs text-gray-500 mt-0.5">Source replenishment stock from warehouse or outlet</p>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-700 font-bold text-lg">✕</button>
            </div>

            <form onSubmit={handleCreateSTO} className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">Source (Dispatching Branch) *</label>
                  <select 
                    value={sourceBranch}
                    onChange={(e) => setSourceBranch(e.target.value)}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white outline-none"
                  >
                    {branches.map((b: any) => (
                      <option key={b.id} value={b.name}>{b.name}</option>
                    ))}
                    <option value="Nairobi CBD Main Hub">Nairobi CBD Main Hub</option>
                    <option value="Central Pharmaceutical Warehouse">Central Pharmaceutical Warehouse</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">Destination (Receiving Branch) *</label>
                  <select 
                    value={destBranch}
                    onChange={(e) => setDestBranch(e.target.value)}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white outline-none"
                  >
                    {branches.map((b: any) => (
                      <option key={b.id} value={b.name}>{b.name}</option>
                    ))}
                    <option value="Kilimani Express Outlet">Kilimani Express Outlet</option>
                    <option value="Westlands Clinic Pharmacy">Westlands Clinic Pharmacy</option>
                    <option value="Main Pharmacy & Dispensing Unit">Main Pharmacy & Dispensing Unit</option>
                  </select>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <label className="text-[11px] font-black uppercase text-gray-500">Transfer Items</label>
                  <button 
                    type="button"
                    onClick={() => setTransferItems([...transferItems, { medicineId: '', qty: 20 }])}
                    className="text-xs font-bold text-[#0554F4] hover:underline"
                  >
                    + Add Medicine / Product
                  </button>
                </div>

                {transferItems.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-3">
                    <select 
                      value={item.medicineId}
                      onChange={(e) => {
                        const updated = [...transferItems];
                        updated[idx].medicineId = e.target.value;
                        setTransferItems(updated);
                      }}
                      className="flex-1 px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white outline-none"
                    >
                      <option value="">Select pharmaceutical item...</option>
                      {medicines.map((m: any) => (
                        <option key={m.id} value={m.id}>{m.medicineName || m.name} ({m.sku})</option>
                      ))}
                    </select>
                    <input 
                      type="number"
                      min="1"
                      value={item.qty}
                      onChange={(e) => {
                        const updated = [...transferItems];
                        updated[idx].qty = parseInt(e.target.value) || 20;
                        setTransferItems(updated);
                      }}
                      className="w-24 px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold outline-none font-mono"
                    />
                    <button 
                      type="button"
                      onClick={() => setTransferItems(transferItems.filter((_, i) => i !== idx))}
                      className="text-gray-400 hover:text-rose-600 p-2 font-bold"
                    >
                      🗑️
                    </button>
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-[11px] font-black uppercase text-gray-500 mb-1">Transfer Notes / Logistics Ref</label>
                <input 
                  type="text"
                  value={logisticsRef}
                  onChange={(e) => setLogisticsRef(e.target.value)}
                  placeholder="e.g. Replenishment for weekend rush via Company Van"
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold outline-none bg-gray-50/50"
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
                  className="px-6 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-md disabled:opacity-50"
                >
                  {submitting ? 'Creating...' : 'Create Transfer Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}