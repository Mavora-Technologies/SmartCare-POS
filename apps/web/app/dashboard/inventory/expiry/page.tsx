'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiClient } from '@/lib/apiClient';
import { Package, Box, Clock, AlertOctagon, Search, Plus } from 'lucide-react';

interface BatchItem {
  id: number;
  lotCode: string;
  medicineName: string;
  sku: string;
  currentQuantity: number;
  initialQuantity: number;
  unitCost: number;
  storageLocation: string;
  intakeTemp?: string;
  expiryDate: string;
  status: 'FRESH' | 'EXPIRING SOON' | 'EXPIRED' | 'DEPLETED' | 'QUARANTINED';
  daysDiff: number;
}

export default function BatchesAndExpirationsPage() {
  const [batches, setBatches] = useState<BatchItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('All Lots');

  const fetchBatches = async () => {
    try {
      setLoading(true);
      // REAL API FETCH - NO MOCK DATA
      const res = await apiClient('/api/inventory/batches');

      if (res) {
        const raw = Array.isArray(res) ? res : res.data || [];
        
        const now = new Date();
        const mappedData = raw.map((b: any) => {
          const expDate = b.expiryDate || b.expiry_date ? new Date(b.expiryDate || b.expiry_date) : new Date();
          const diffTime = expDate.getTime() - now.getTime();
          const daysDiff = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

          let status: 'FRESH' | 'EXPIRING SOON' | 'EXPIRED' | 'DEPLETED' | 'QUARANTINED' = 'FRESH';
          
          if (b.isQuarantined || b.status === 'QUARANTINED') status = 'QUARANTINED';
          else if (b.currentQuantity <= 0) status = 'DEPLETED';
          else if (daysDiff < 0) status = 'EXPIRED';
          else if (daysDiff <= 30) status = 'EXPIRING SOON';

          return {
            id: b.id,
            lotCode: String(b.batchNumber || b.batch_number || `BAT-${b.id}`),
            medicineName: String(b.medicineName || b.medicine_name || 'Unknown Medicine'),
            sku: String(b.sku || 'N/A'),
            currentQuantity: Number(b.currentQuantity || b.current_quantity || 0),
            initialQuantity: Number(b.initialQuantity || b.initial_quantity || 0),
            unitCost: Number(b.unitCost || b.unit_cost || 0),
            storageLocation: String(b.storageLocation || b.storage_location || 'General Dispensary'),
            intakeTemp: b.intakeTemp || undefined,
            expiryDate: expDate.toLocaleDateString(),
            status,
            daysDiff
          };
        });

        setBatches(mappedData);
      }
    } catch (err: any) {
      console.error('Failed to fetch batches:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBatches();
  }, []);

  // 100% BULLETPROOF FILTERING 
  const filteredBatches = batches.filter((b) => {
    if (!b) return false;
    
    const query = String(searchQuery || '').toLowerCase();
    const stringifiedRecord = JSON.stringify(b).toLowerCase();

    if (query && !stringifiedRecord.includes(query)) return false;

    if (activeTab === 'Active Unrestricted') return b.status === 'FRESH';
    if (activeTab === 'Quarantine') return b.status === 'QUARANTINED';
    if (activeTab === 'Expiring Soon') return b.status === 'EXPIRING SOON';
    if (activeTab === 'Expired') return b.status === 'EXPIRED';

    return true;
  });

  const activeLotsCount = batches.filter(b => b.status === 'FRESH' || b.status === 'EXPIRING SOON').length;
  const totalValuation = batches.filter(b => b.currentQuantity > 0).reduce((acc, b) => acc + (b.unitCost * b.currentQuantity), 0);
  const nearExpiryCount = batches.filter(b => b.status === 'EXPIRING SOON').length;
  const expiredCount = batches.filter(b => b.status === 'EXPIRED').length;
  const quarantinedCount = batches.filter(b => b.status === 'QUARANTINED').length;

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans">
      
      {/* 1. Breadcrumb & Main Header */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-xs font-bold text-[#1a56db]">
          <Link href="/dashboard/inventory" className="hover:underline">Inventory Ledger</Link>
          <span className="text-gray-300">&gt;</span>
          <span className="text-gray-500 font-semibold">Lot & Quality Management</span>
        </div>

        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Batches, Expirations & FEFO Control</h1>
            <p className="text-gray-500 text-xs sm:text-sm mt-1">Monitor perishable pharmacy lots, First-Expired, First-Out (FEFO) rules, quarantine holds, and storage bin assignments.</p>
          </div>
          <div className="flex items-center gap-3 w-full lg:w-auto">
            <button
              onClick={() => alert('Opening batch intake modal...')}
              className="bg-[#0554F4] hover:bg-blue-700 text-white px-5 py-3 rounded-2xl text-xs font-bold transition-all shadow-md shadow-blue-500/20 flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" /> Receive Batch / Lot
            </button>
          </div>
        </div>
      </div>

      {/* 2. Top 4 Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 w-full">
        
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">ACTIVE LOTS</span>
            <div className="p-2 bg-blue-50 text-[#0554F4] rounded-full"><Package className="w-4 h-4" /></div>
          </div>
          <div className="mt-3">
            <h2 className="text-2xl font-black text-gray-900 tracking-tight">{activeLotsCount} Batches</h2>
            <p className="text-[11px] font-bold text-[#0554F4] mt-0.5">Tracking on shelf</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">LOT VALUATION</span>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-full"><Box className="w-4 h-4" /></div>
          </div>
          <div className="mt-3">
            <h2 className="text-2xl font-black text-gray-900 tracking-tight">KES {totalValuation.toLocaleString(undefined, { minimumFractionDigits: 2 })}</h2>
            <p className="text-[11px] font-bold text-emerald-600 mt-0.5">Active lot holdings</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">NEAR EXPIRY (≤ 30 DAYS)</span>
            <div className="p-2 bg-amber-50 text-amber-600 rounded-full"><Clock className="w-4 h-4" /></div>
          </div>
          <div className="mt-3">
            <h2 className="text-2xl font-black text-amber-600 tracking-tight">{nearExpiryCount} Lots</h2>
            <p className="text-[11px] font-bold text-amber-600 mt-0.5">Prioritize in dispensary</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">QUARANTINED / EXPIRED</span>
            <div className="p-2 bg-rose-50 text-rose-600 rounded-full"><AlertOctagon className="w-4 h-4" /></div>
          </div>
          <div className="mt-3">
            <h2 className="text-2xl font-black text-rose-600 tracking-tight">{quarantinedCount + expiredCount} Lots</h2>
            <p className="text-[11px] font-bold text-rose-600 mt-0.5">{quarantinedCount} in QC / {expiredCount} expired</p>
          </div>
        </div>

      </div>

      {/* 3. Control Search & Tab Filter Bar */}
      <div className="flex flex-col lg:flex-row justify-between items-center gap-4 bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 w-full">
        <div className="relative w-full lg:w-[450px]">
          <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400"><Search className="w-4 h-4" /></span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by medicine, lot #, supplier batch, bin, or SKU..."
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-xs font-medium text-gray-900 focus:ring-2 focus:ring-[#1a56db] outline-none bg-gray-50/50"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 w-full lg:w-auto justify-start lg:justify-end">
          {[
            { label: 'All Lots', name: 'All Lots' },
            { label: 'Active Unrestricted', name: 'Active Unrestricted' },
            { label: `Quarantine (${quarantinedCount})`, name: 'Quarantine' },
            { label: `Expiring Soon (${nearExpiryCount})`, name: 'Expiring Soon' },
            { label: `Expired (${expiredCount})`, name: 'Expired' }
          ].map((tab) => (
            <button
              key={tab.name}
              onClick={() => setActiveTab(tab.name)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === tab.name
                  ? 'bg-gray-900 text-white shadow-sm'
                  : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 4. Main Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[1050px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/80">
              <tr>
                <th className="px-6 py-4 text-[11px] font-black text-gray-500 uppercase tracking-wider">LOT CODE</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">MEDICINE & SKU</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">REMAINING BALANCE</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">UNIT COST</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">STORAGE LOCATION BIN</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">EXPIRATION DATE</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">FEFO / QC STATUS</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs font-medium">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-16 text-center text-gray-400 font-medium animate-pulse">
                    Syncing pharmaceutical lot records...
                  </td>
                </tr>
              ) : filteredBatches.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-16 text-center text-gray-500 font-medium">
                    No batches found matching your criteria.
                  </td>
                </tr>
              ) : (
                filteredBatches.map((b) => (
                  <tr key={b.id} className="hover:bg-gray-50/50 transition-colors">
                    
                    <td className="px-6 py-4 font-mono font-bold text-gray-900">{b.lotCode}</td>
                    
                    <td className="px-6 py-4">
                      <p className="font-bold text-[#1a56db]">{b.medicineName}</p>
                      <p className="text-[10px] text-gray-400 font-mono mt-0.5">{b.sku}</p>
                    </td>

                    <td className="px-6 py-4">
                      {b.currentQuantity > 0 ? (
                        <>
                          <p className="font-black text-gray-900">{b.currentQuantity.toLocaleString()} units</p>
                          <p className="text-[10px] text-gray-400 mt-0.5">of {b.initialQuantity.toLocaleString()} initial</p>
                        </>
                      ) : (
                        <>
                          <p className="font-black text-gray-400 line-through">0 units</p>
                          <p className="text-[10px] text-gray-400 mt-0.5">of {b.initialQuantity.toLocaleString()} initial</p>
                        </>
                      )}
                    </td>

                    <td className="px-6 py-4 font-mono font-bold text-gray-700">
                      KES {b.unitCost.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </td>

                    <td className="px-6 py-4">
                      <p className="text-gray-700 font-medium">{b.storageLocation}</p>
                      {b.intakeTemp && (
                        <p className="text-[10px] font-bold text-purple-600 mt-0.5">Cold Chain: {b.intakeTemp}</p>
                      )}
                    </td>

                    <td className="px-6 py-4 font-mono font-bold text-rose-600">
                      {b.expiryDate}
                    </td>

                    <td className="px-6 py-4">
                      {b.status === 'EXPIRED' ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                          <AlertOctagon className="w-3 h-3" /> EXPIRED ({Math.abs(b.daysDiff)}D AGO)
                        </span>
                      ) : b.status === 'DEPLETED' ? (
                        <span className="inline-flex items-center px-3 py-1 rounded-full text-[10px] font-bold bg-gray-100 text-gray-500 border border-gray-200">
                          DEPLETED
                        </span>
                      ) : b.status === 'EXPIRING SOON' ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                          <Clock className="w-3 h-3" /> EXPIRING ({b.daysDiff}D)
                        </span>
                      ) : b.status === 'FRESH' ? (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <Package className="w-3 h-3" /> FRESH ({b.daysDiff}D)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                          <AlertOctagon className="w-3 h-3" /> QUARANTINED
                        </span>
                      )}
                    </td>

                    <td className="px-6 py-4 text-right flex items-center justify-end gap-3">
                      <button 
                        onClick={() => alert(`Tracing batch history for: ${b.lotCode}`)}
                        className="text-[#1a56db] hover:text-blue-800 font-bold text-xs"
                      >
                        Trace &rarr;
                      </button>
                      <button 
                        className="text-rose-500 hover:text-rose-700 transition-colors"
                        title="Quarantine or Write-off"
                      >
                        🗑️
                      </button>
                    </td>

                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

    </div>
  );
}