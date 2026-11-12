'use client';

import { useEffect, useState, JSX } from 'react';
import { Search, Users, Plus, Loader2, User, Phone, Hash } from 'lucide-react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

interface Patient {
  id: number;
  name?: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  identifier?: string;
  createdAt?: string;
  created_at?: string;
}

export default function PatientsPage(): JSX.Element {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    identifier: ''
  });

  const fetchPatients = async () => {
    try {
      setLoading(true);
      const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') || localStorage.getItem('token') : null;
      const user = typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('smartcare_user') || '{}') : {};
      
      const response = await fetch(`${API_URL}/api/patients`, {
        headers: { 
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': String(user.tenantId || '1'),
          'x-branch-id': String(user.branchId || '1')
        },
      });
      
      if (!response.ok) throw new Error('Failed to fetch patients');
      const data = await response.json();
      setPatients(Array.isArray(data) ? data : data.data || []);
    } catch (error) {
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPatients();
  }, []);

  const handleCreatePatient = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') || localStorage.getItem('token') : null;
      const user = typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('smartcare_user') || '{}') : {};
      
      const response = await fetch(`${API_URL}/api/patients`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': String(user.tenantId || '1'),
          'x-branch-id': String(user.branchId || '1')
        },
        body: JSON.stringify(formData)
      });
      
      if (!response.ok) throw new Error('Failed to add patient');
      
      await fetchPatients();
      setIsModalOpen(false);
      setFormData({ name: '', phone: '', identifier: '' });
    } catch (error: any) {
      alert(error.message);
    } finally {
      setSaving(false);
    }
  };

  const filteredPatients = patients.filter(p => {
    const fullName = p.name || `${p.firstName || ''} ${p.lastName || ''}`.trim() || 'Unknown';
    return fullName.toLowerCase().includes(searchQuery.toLowerCase()) || 
           (p.phone && p.phone.includes(searchQuery)) ||
           (p.identifier && p.identifier.toLowerCase().includes(searchQuery.toLowerCase()));
  });

  return (
    <div className="p-6 space-y-6 bg-slate-50 min-h-[100dvh]">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-slate-100">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight flex items-center gap-3">
            <Users className="h-7 w-7 text-[#366498]" /> Patient Directory
          </h1>
          <p className="text-slate-500 text-sm mt-1">Manage patient profiles, contact information, and records.</p>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input 
              type="text" 
              placeholder="Search patients..." 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-[#366498] outline-none text-sm"
            />
          </div>
          <button 
            onClick={() => setIsModalOpen(true)}
            className="bg-[#366498] text-white px-5 py-2.5 rounded-xl shadow-sm hover:bg-[#23456b] text-sm font-bold transition-all flex items-center gap-2 whitespace-nowrap"
          >
            <Plus className="h-4 w-4" /> Add Patient
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 text-left">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Patient Details</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Contact Info</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Patient ID</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">Registered On</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr><td colSpan={4} className="px-6 py-16 text-center text-slate-400 font-bold animate-pulse">Loading directory...</td></tr>
              ) : filteredPatients.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-16 text-center text-slate-500">
                    <Users className="h-12 w-12 mx-auto text-slate-300 mb-3" />
                    <p className="font-bold text-slate-700 text-lg">No patients found</p>
                    <p className="text-sm mt-1">Try adjusting your search or add a new patient.</p>
                  </td>
                </tr>
              ) : (
                filteredPatients.map((p) => {
                  const fullName = p.name || `${p.firstName || ''} ${p.lastName || ''}`.trim() || 'Unknown';
                  const date = p.createdAt || p.created_at;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 rounded-full bg-[#366498]/10 text-[#366498] flex items-center justify-center font-bold text-lg">
                            {fullName.charAt(0).toUpperCase()}
                          </div>
                          <span className="font-bold text-slate-900">{fullName}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-slate-600 font-medium">
                        {p.phone ? p.phone : <span className="text-slate-400 italic">Not provided</span>}
                      </td>
                      <td className="px-6 py-4 font-mono text-slate-500 text-xs">
                        {p.identifier || `PAT-00${p.id}`}
                      </td>
                      <td className="px-6 py-4 text-slate-600 text-xs font-medium">
                        {date ? new Date(date).toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: 'numeric' }) : '-'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Patient Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
              <h3 className="text-xl font-black text-slate-900">Add New Patient</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-700 bg-white rounded-full p-2 shadow-sm border border-slate-200">✕</button>
            </div>
            
            <form onSubmit={handleCreatePatient} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-2 flex items-center gap-1.5"><User className="h-3.5 w-3.5"/> Full Name *</label>
                <input required type="text" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} placeholder="e.g. Jane Doe" className="w-full border border-slate-200 rounded-xl p-3.5 text-sm font-medium focus:ring-2 focus:ring-[#366498] outline-none" />
              </div>
              
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-2 flex items-center gap-1.5"><Phone className="h-3.5 w-3.5"/> Phone Number</label>
                <input type="text" value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} placeholder="e.g. 0712345678" className="w-full border border-slate-200 rounded-xl p-3.5 text-sm font-medium focus:ring-2 focus:ring-[#366498] outline-none" />
              </div>
              
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-2 flex items-center gap-1.5"><Hash className="h-3.5 w-3.5"/> National ID / Passport (Optional)</label>
                <input type="text" value={formData.identifier} onChange={e => setFormData({...formData, identifier: e.target.value})} placeholder="ID Number" className="w-full border border-slate-200 rounded-xl p-3.5 text-sm font-medium focus:ring-2 focus:ring-[#366498] outline-none" />
              </div>

              <div className="pt-4 flex gap-3">
                <button type="button" onClick={() => setIsModalOpen(false)} className="flex-1 py-3.5 text-sm font-bold text-slate-600 hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors">Cancel</button>
                <button type="submit" disabled={saving} className="flex-1 py-3.5 text-sm font-bold text-white bg-[#366498] hover:bg-[#23456b] rounded-xl shadow-md transition-all disabled:opacity-50 flex items-center justify-center">
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save Patient'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}