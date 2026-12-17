//apps/web/app/dashboard/purchasing/page.tsx
'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { apiClient } from '@/lib/apiClient';
import { Building2, Search, Plus, Phone, Mail, FileText, CheckCircle2 } from 'lucide-react';

interface Supplier {
  id: number;
  companyName: string;
  contactPerson: string;
  phone: string;
  email: string;
  taxPin: string;
  paymentTerms: string;
  isActive: boolean;
}

export default function ApprovedSuppliersPage() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState('All');

  useEffect(() => {
    const fetchSuppliers = async () => {
      try {
        setLoading(true);
        const data = await apiClient('/api/inventory/procurement/suppliers');
        if (data && Array.isArray(data)) {
          setSuppliers(data);
        }
      } catch (error) {
        console.error('Failed to fetch suppliers:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchSuppliers();
  }, []);

  // Crash-proof filtering
  const filteredSuppliers = suppliers.filter(s => {
    if (!s) return false;
    const query = (searchTerm || '').toLowerCase();
    const stringified = JSON.stringify(s).toLowerCase();

    if (query && !stringified.includes(query)) return false;

    if (activeTab === 'Active' && !s.isActive) return false;
    if (activeTab === 'Disabled' && s.isActive) return false;

    return true;
  });

  const activeCount = suppliers.filter(s => s.isActive).length;
  const disabledCount = suppliers.filter(s => !s.isActive).length;

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      
      {/* Header */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Approved Suppliers & Vendor Registry</h1>
          <p className="text-gray-500 text-xs sm:text-sm mt-1">Configure wholesale purveyors, lead times, credit payment terms, KRA fiscal PINs, and supply channels.</p>
        </div>
        <Link 
          href="/dashboard/inventory/procurement/suppliers/new"
          className="w-full sm:w-auto px-6 py-3.5 bg-[#0554F4] hover:bg-blue-700 text-white text-sm font-bold rounded-2xl shadow-md shadow-blue-500/20 transition-all flex items-center justify-center gap-2 flex-shrink-0"
        >
          <Plus className="w-4 h-4" /> Add Vendor Profile
        </Link>
      </div>

      {/* Search & Tabs Filter Bar */}
      <div className="flex flex-col lg:flex-row justify-between items-center gap-4 bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 w-full">
        <div className="relative w-full lg:w-[450px]">
          <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400"><Search className="w-4 h-4" /></span>
          <input 
            type="text" 
            value={searchTerm} 
            onChange={(e) => setSearchTerm(e.target.value)} 
            placeholder="Search vendor name, contact person, phone, or KRA PIN..." 
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-xs font-medium text-gray-900 focus:ring-2 focus:ring-[#0554F4] outline-none bg-gray-50/50" 
          />
        </div>

        <div className="flex items-center gap-1.5 w-full lg:w-auto justify-start lg:justify-end">
          {[
            { label: `All (${suppliers.length})`, val: 'All' },
            { label: `Active (${activeCount})`, val: 'Active' },
            { label: `Disabled (${disabledCount})`, val: 'Disabled' }
          ].map((tab) => (
            <button
              key={tab.val}
              onClick={() => setActiveTab(tab.val)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                activeTab === tab.val ? 'bg-gray-900 text-white shadow-sm' : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Supplier Cards Grid */}
      {loading ? (
        <div className="text-center py-20 text-gray-400 animate-pulse font-medium">Syncing database vendor directory...</div>
      ) : filteredSuppliers.length === 0 ? (
        <div className="bg-white rounded-3xl p-16 text-center border border-gray-100 shadow-sm text-gray-500 font-medium">
          No suppliers found matching your criteria.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredSuppliers.map((supplier) => (
            <div key={supplier.id} className="bg-white rounded-3xl p-6 shadow-sm border border-gray-100 hover:shadow-md transition-all flex flex-col justify-between space-y-4">
              
              <div className="space-y-3">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="inline-block px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-wider bg-blue-50 text-[#0554F4] border border-blue-100">
                      {supplier.paymentTerms || 'Net 30'}
                    </span>
                    <h3 className="text-lg font-black text-gray-900 mt-2">{supplier.companyName}</h3>
                    <p className="text-xs text-gray-500 font-medium">Contact: {supplier.contactPerson || 'Not Specified'}</p>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${
                    supplier.isActive ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-gray-100 text-gray-500'
                  }`}>
                    {supplier.isActive ? 'ACTIVE' : 'DISABLED'}
                  </span>
                </div>

                <div className="space-y-1.5 pt-2 border-t border-gray-50 text-xs text-gray-600 font-medium">
                  <div className="flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-gray-400" />
                    <span>{supplier.phone || 'No phone recorded'}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-gray-400" />
                    <span className="truncate">{supplier.email || 'No email recorded'}</span>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-[11px]">
                    <FileText className="w-3.5 h-3.5 text-gray-400" />
                    <span>PIN: {supplier.taxPin || 'N/A'}</span>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-gray-100 flex justify-between items-center text-xs">
                <span className="font-mono text-gray-400">SUP-{String(supplier.id).padStart(3, '0')}</span>
                <button 
                  onClick={() => alert(`Editing profile for: ${supplier.companyName}`)}
                  className="text-[#0554F4] font-bold hover:underline"
                >
                  Edit Profile &rarr;
                </button>
              </div>

            </div>
          ))}
        </div>
      )}

    </div>
  );
}