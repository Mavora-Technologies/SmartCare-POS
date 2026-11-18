'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { apiClient } from '@/lib/apiClient';
// FIXED: Added Clock to the lucide-react imports
import { Trash2, AlertTriangle, FileText, DollarSign, Droplet, Search, Clock } from 'lucide-react';

interface WastageRecord {
  id: string;
  date: string;
  medicineName: string;
  sku: string;
  batchNumber: string;
  quantity: number;
  unitCost: number;
  valueLost: number;
  reason: string;
  reportedBy: string;
  notes: string;
  costCenter: string;
}

export default function WastageAndSpoilagePage() {
  const [records, setRecords] = useState<WastageRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState('All Incidents');

  useEffect(() => {
    const fetchWastage = async () => {
      try {
        setLoading(true);
        const data = await apiClient('/api/inventory/procurement/wastage');
        
        if (data && Array.isArray(data)) {
          setRecords(data);
        } else {
          setRecords([]);
        }
      } catch (error) {
        console.error('Failed to fetch wastage records:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchWastage();
  }, []);

  // 100% CRASH-PROOF FILTERING
  const filteredRecords = records.filter(r => {
    if (!r) return false;
    
    const query = (searchTerm || '').toLowerCase();
    const stringifiedRecord = JSON.stringify(r).toLowerCase();

    if (query && !stringifiedRecord.includes(query)) return false;

    // Filter by Tab
    if (activeTab === 'Expired' && r.reason !== 'EXPIRY') return false;
    if (activeTab === 'Storage Spoilage' && r.reason !== 'DAMAGE' && r.reason !== 'SHRINKAGE') return false;
    if (activeTab === 'Quarantine' && r.reason !== 'QUARANTINE') return false;

    return true;
  });

  // Calculate Metrics safely
  const totalFinancialLoss = records.reduce((acc, r) => acc + (Number(r.valueLost) || 0), 0);
  const totalIncidents = records.length;
  
  // Find top loss reason safely
  const lossVectors = records.reduce((acc: any, r) => {
    acc[r.reason] = (acc[r.reason] || 0) + (Number(r.valueLost) || 0);
    return acc;
  }, {});
  const topLossVector = Object.entries(lossVectors).sort((a: any, b: any) => b[1] - a[1])[0] || ['None', 0];

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      
      {/* 1. Breadcrumb & Header */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 text-xs font-bold text-[#1a56db]">
          <Link href="/dashboard/inventory" className="hover:underline">Inventory Ledger</Link>
          <span className="text-gray-300">&gt;</span>
          <span className="text-gray-500 font-semibold">Loss Prevention & Scrap</span>
        </div>

        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Wastage, Spoilage & Loss Control</h1>
            <p className="text-gray-500 text-xs sm:text-sm mt-1">Audit pharmaceutical yield losses, dispensing errors, temperature breaches, and lot scrap with live material ledger balancing.</p>
          </div>
          <Link 
            href="/dashboard/inventory/procurement/wastage/new"
            className="w-full sm:w-auto px-6 py-3.5 bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold rounded-2xl shadow-md shadow-rose-500/20 transition-all flex items-center justify-center gap-2 flex-shrink-0"
          >
            <Trash2 className="w-4 h-4" /> Log Waste Incident
          </Link>
        </div>
      </div>

      {/* 2. Top Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 w-full">
        
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-rose-100 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">TOTAL FINANCIAL LOSS</span>
            <div className="p-2 bg-rose-50 text-rose-600 rounded-full"><DollarSign className="w-4 h-4" /></div>
          </div>
          <div className="mt-3">
            <h2 className="text-2xl font-black text-rose-600 tracking-tight">KES {totalFinancialLoss.toLocaleString(undefined, { minimumFractionDigits: 2 })}</h2>
            <p className="text-[11px] font-bold text-rose-600 mt-0.5">Dispensary loss this period</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">LOGGED INCIDENTS</span>
            <div className="p-2 bg-blue-50 text-[#1a56db] rounded-full"><FileText className="w-4 h-4" /></div>
          </div>
          <div className="mt-3">
            <h2 className="text-2xl font-black text-gray-900 tracking-tight">{totalIncidents} Entries</h2>
            <p className="text-[11px] font-bold text-[#1a56db] mt-0.5">Across all pharmacy stations</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">TOP LOSS VECTOR</span>
            <div className="p-2 bg-amber-50 text-amber-600 rounded-full"><AlertTriangle className="w-4 h-4" /></div>
          </div>
          <div className="mt-3">
            <h2 className="text-2xl font-black text-amber-600 tracking-tight">KES {Number(topLossVector[1]).toLocaleString()}</h2>
            <p className="text-[11px] font-bold text-amber-600 mt-0.5 capitalize">{String(topLossVector[0]).toLowerCase()} Issues</p>
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">PHARMACY COST-CENTER</span>
            <div className="p-2 bg-gray-50 text-gray-600 rounded-full"><Droplet className="w-4 h-4" /></div>
          </div>
          <div className="mt-3">
            <h2 className="text-2xl font-black text-gray-900 tracking-tight">KES {totalFinancialLoss.toLocaleString()}</h2>
            <p className="text-[11px] font-bold text-gray-500 mt-0.5">Main dispensing line</p>
          </div>
        </div>

      </div>

      {/* 3. Control Search & Tab Filter Bar */}
      <div className="flex flex-col lg:flex-row justify-between items-center gap-4 bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 w-full">
        <div className="relative w-full lg:w-[450px]">
          <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400"><Search className="w-4 h-4" /></span>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by medicine, SKU, document #, or lot..."
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-xs font-medium text-gray-900 focus:ring-2 focus:ring-rose-500 outline-none bg-gray-50/50"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 w-full lg:w-auto justify-start lg:justify-end">
          {['All Incidents', 'Storage Spoilage', 'Expired', 'Quarantine'].map((tab) => (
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

      {/* 4. Main Data Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[1100px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/80">
              <tr>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">DOC # & DATE</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">DISCARDED ITEM & LOT</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">COST CENTER</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">LOSS CLASSIFICATION</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">WRITTEN-OFF QTY</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">STANDARD COST</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">TOTAL FINANCIAL LOSS</th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider">AUDITOR / NOTES</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs font-medium">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-16 text-center text-gray-400 font-medium animate-pulse">Syncing loss prevention ledger...</td>
                </tr>
              ) : filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-16 text-center text-gray-500 font-medium">No wastage records found matching your criteria.</td>
                </tr>
              ) : (
                filteredRecords.map((record) => {
                  // Determine classification badge styling safely
                  let reasonBadge = "bg-gray-100 text-gray-800 border-gray-200";
                  if (record.reason === 'EXPIRY') reasonBadge = "bg-rose-50 text-rose-700 border-rose-200";
                  if (record.reason === 'DAMAGE') reasonBadge = "bg-amber-50 text-amber-700 border-amber-200";
                  if (record.reason === 'QUARANTINE') reasonBadge = "bg-purple-50 text-purple-700 border-purple-200";

                  return (
                    <tr key={record.id} className="hover:bg-gray-50/50 transition-colors">
                      
                      <td className="px-6 py-4">
                        <p className="font-mono font-bold text-gray-900">{record.id}</p>
                        <p className="text-[10px] text-gray-400 mt-0.5">
                          {record.date ? new Date(record.date).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'Unknown Date'}
                        </p>
                      </td>

                      <td className="px-6 py-4">
                        <p className="font-bold text-[#1a56db]">{record.medicineName}</p>
                        <p className="text-[10px] text-gray-400 font-mono mt-0.5">{record.sku} • Lot: {record.batchNumber}</p>
                      </td>

                      <td className="px-6 py-4">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold bg-gray-50 text-gray-700 border border-gray-200">
                          ⚕️ {record.costCenter}
                        </span>
                      </td>

                      <td className="px-6 py-4">
                        <span className={`px-2.5 py-1 inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider rounded-full border ${reasonBadge}`}>
                          {record.reason === 'EXPIRY' ? <Clock className="w-3 h-3"/> : <AlertTriangle className="w-3 h-3"/>}
                          {record.reason}
                        </span>
                      </td>

                      <td className="px-6 py-4 font-black text-rose-600">
                        -{record.quantity} <span className="text-[10px] font-normal text-rose-400">units</span>
                      </td>

                      <td className="px-6 py-4 font-mono font-bold text-gray-500">
                        KES {Number(record.unitCost).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>

                      <td className="px-6 py-4 font-mono font-black text-rose-600">
                        KES {Number(record.valueLost).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </td>

                      <td className="px-6 py-4">
                        <div className="flex items-start gap-1.5 text-gray-700">
                          <span className="text-gray-400">👤</span>
                          <div>
                            <p className="font-bold text-xs">{record.reportedBy}</p>
                            <p className="text-[10px] text-gray-500 font-normal mt-0.5 line-clamp-1">{record.notes}</p>
                          </div>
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
    </div>
  );
}