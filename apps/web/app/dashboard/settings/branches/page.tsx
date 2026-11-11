'use client';

import { useState, useEffect } from 'react';
import { Store, Plus, Search, MapPin, Edit3, Power, X, Check, Building2 } from 'lucide-react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

interface Branch {
  id: number;
  branchName: string;
  branchCode?: string;
  location?: string;
  phone?: string;
  email?: string;
  isActive: boolean;
  isMain?: boolean;
}

export default function BranchesPage() {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // New Branch Form State
  const [formData, setFormData] = useState({
    branchName: '',
    branchCode: '',
    location: '',
    phone: '',
    email: '',
    isMain: false,
    isActive: true,
  });

  // Fetch real branches from backend API without hardcoded fallbacks
  const fetchBranches = async () => {
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') || localStorage.getItem('token') : null;
      const tenantId = typeof window !== 'undefined' ? localStorage.getItem('tenantId') || '1' : '1';
      
      const res = await fetch(`${API_URL}/api/branches`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenantId,
        }
      });

      if (res.ok) {
        const data = await res.json();
        setBranches(Array.isArray(data) ? data : []);
      } else {
        setBranches([]);
      }
    } catch (err) {
      console.error('Failed to load branches:', err);
      setBranches([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBranches();
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value, type, checked } = e.target;
    setFormData({
      ...formData,
      [name]: type === 'checkbox' ? checked : value,
    });
  };

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage(null);

    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') || localStorage.getItem('token') : null;
      const tenantId = typeof window !== 'undefined' ? localStorage.getItem('tenantId') || '1' : '1';

      const res = await fetch(`${API_URL}/api/branches`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenantId,
        },
        body: JSON.stringify(formData),
      });

      if (!res.ok) throw new Error('Failed to create branch location');

      setMessage({ type: 'success', text: 'Pharmacy branch created successfully!' });
      setIsModalOpen(false);
      setFormData({ branchName: '', branchCode: '', location: '', phone: '', email: '', isMain: false, isActive: true });
      fetchBranches();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Failed to create branch.' });
    } finally {
      setSubmitting(false);
    }
  };

  const filteredBranches = branches.filter(b => 
    (b.branchName || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    (b.location || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
    (b.branchCode || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="w-full space-y-6 pb-12 font-sans">
      
      {/* Top Header */}
      <div className="bg-white p-6 sm:p-8 rounded-2xl shadow-sm border border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-gray-400 mb-1">
            <span>Settings</span>
            <span>/</span>
            <span className="text-[#0a2540]">Multi-Branch Topology</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#0a2540] tracking-tight">
            Pharmacy Branches & Stores
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Configure multi-outlet clinical locations, central dispensaries, and inventory transfer routes.
          </p>
        </div>

        <button 
          onClick={() => setIsModalOpen(true)}
          className="flex items-center gap-2 bg-[#0052ff] hover:bg-blue-700 text-white px-5 py-3 rounded-xl font-bold text-sm shadow-md transition-all whitespace-nowrap"
        >
          <Plus className="w-4 h-4" /> Add Pharmacy Branch
        </button>
      </div>

      {message && (
        <div className={`p-4 rounded-xl text-sm font-bold ${message.type === 'success' ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
          {message.text}
        </div>
      )}

      {/* Search & Counter Bar */}
      <div className="bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="relative w-full sm:w-96">
          <Search className="absolute left-4 top-3.5 w-4 h-4 text-gray-400" />
          <input 
            type="text" 
            placeholder="Search branch name, code, or address..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-11 pr-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0052ff]"
          />
        </div>
        <span className="text-xs font-bold text-gray-500">
          {filteredBranches.length} Registered Outlets
        </span>
      </div>

      {/* Branch Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {loading ? (
          <div className="col-span-full py-12 flex justify-center items-center text-sm font-bold text-gray-400 animate-pulse">
            Loading active pharmacy network...
          </div>
        ) : filteredBranches.length === 0 ? (
          <div className="col-span-full py-12 flex justify-center items-center text-sm font-bold text-gray-500">
            No registered branches found. Please create one to begin operating.
          </div>
        ) : (
          filteredBranches.map((branch) => (
            <div key={branch.id} className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 flex flex-col justify-between space-y-6 relative hover:shadow-md transition-shadow">
              
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className={`px-2.5 py-0.5 text-[10px] font-black rounded uppercase tracking-wider ${branch.isMain ? 'bg-blue-50 text-[#0052ff] border border-blue-100' : 'bg-gray-100 text-gray-600'}`}>
                    {branch.isMain ? 'MAIN STORE' : 'OUTLET'}
                  </span>
                  <span className={`px-2.5 py-0.5 text-[10px] font-black rounded uppercase tracking-wider ${branch.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>
                    {branch.isActive ? 'ACTIVE' : 'INACTIVE'}
                  </span>
                </div>

                <div>
                  <h3 className="text-base font-extrabold text-[#0a2540]">{branch.branchName}</h3>
                  {branch.branchCode && <p className="text-xs font-mono text-gray-400 mt-0.5">Code: {branch.branchCode}</p>}
                </div>

                <div className="flex items-start gap-2 text-xs font-medium text-gray-500 pt-1">
                  <MapPin className="w-4 h-4 text-gray-400 shrink-0 mt-0.5" />
                  <span>{branch.location || 'No physical address provided'}</span>
                </div>
              </div>

              <div className="pt-4 border-t border-gray-100 flex items-center justify-between">
                <button className="flex items-center gap-1.5 text-xs font-bold text-red-600 hover:text-red-700">
                  <Power className="w-3.5 h-3.5" /> {branch.isActive ? 'Deactivate' : 'Activate'}
                </button>
                <button className="flex items-center gap-1.5 text-xs font-bold text-[#0052ff] hover:text-blue-700">
                  <Edit3 className="w-3.5 h-3.5" /> Edit
                </button>
              </div>

            </div>
          ))
        )}
      </div>

      {/* ADD BRANCH MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95">
            
            {/* Modal Header */}
            <div className="p-6 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-blue-50 text-[#0052ff] rounded-2xl">
                  <Building2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-[#0a2540]">New Pharmacy Branch</h3>
                  <p className="text-xs text-gray-500">Outlet specifications and clinical identity</p>
                </div>
              </div>
              <button 
                onClick={() => setIsModalOpen(false)}
                className="p-2 text-gray-400 hover:text-gray-600 rounded-xl hover:bg-gray-50 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleCreateBranch} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-extrabold text-gray-700 mb-1.5">Branch Name *</label>
                <input 
                  type="text" 
                  name="branchName"
                  required
                  placeholder="e.g. Westlands Retail Pharmacy"
                  value={formData.branchName}
                  onChange={handleInputChange}
                  className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0052ff]"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-gray-700 mb-1.5">Branch Code *</label>
                <input 
                  type="text" 
                  name="branchCode"
                  required
                  placeholder="WST-01"
                  value={formData.branchCode}
                  onChange={handleInputChange}
                  className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-mono font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0052ff] uppercase"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-gray-700 mb-1.5">Physical Street Address</label>
                <input 
                  type="text" 
                  name="location"
                  placeholder="e.g. Ring Road Parklands, Block B, Nairobi"
                  value={formData.location}
                  onChange={handleInputChange}
                  className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0052ff]"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-extrabold text-gray-700 mb-1.5">Phone Contact</label>
                  <input 
                    type="text" 
                    name="phone"
                    placeholder="+254 700 000000"
                    value={formData.phone}
                    onChange={handleInputChange}
                    className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0052ff]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-gray-700 mb-1.5">Branch Email</label>
                  <input 
                    type="email" 
                    name="email"
                    placeholder="branch@smartcare.app"
                    value={formData.email}
                    onChange={handleInputChange}
                    className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0052ff]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-gray-700">
                  <input 
                    type="checkbox" 
                    name="isMain"
                    checked={formData.isMain}
                    onChange={handleInputChange}
                    className="w-4 h-4 rounded text-[#0052ff] focus:ring-[#0052ff]"
                  />
                  Central / Headquarters Store
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-gray-700">
                  <input 
                    type="checkbox" 
                    name="isActive"
                    checked={formData.isActive}
                    onChange={handleInputChange}
                    className="w-4 h-4 rounded text-[#0052ff] focus:ring-[#0052ff]"
                  />
                  Active Outlet
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100 mt-6">
                <button 
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl text-xs font-bold text-gray-600 hover:bg-gray-100 transition-colors"
                >
                  Cancel
                </button>
                <button 
                  type="submit"
                  disabled={submitting}
                  className="bg-[#0052ff] hover:bg-blue-700 text-white px-6 py-2.5 rounded-xl font-bold text-xs shadow-md transition-all disabled:opacity-50"
                >
                  {submitting ? 'Creating...' : 'Create Branch'}
                </button>
              </div>
            </form>

          </div>
        </div>
      )}

    </div>
  );
}