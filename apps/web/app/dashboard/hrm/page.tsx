'use client';

import { useState, useEffect } from 'react';
import { Users, UserPlus, Search, Shield, Building, Mail, X, CheckCircle, Lock } from 'lucide-react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

interface StaffMember {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  role: string;
  branchId: number;
  createdAt: string;
}

export default function HRMPage() {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // RBAC UI State
  const [currentUserRole, setCurrentUserRole] = useState<string>('cashier');
  const [currentBranchId, setCurrentBranchId] = useState<number>(1);

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    role: 'cashier',
    branchId: 1, 
  });

  const fetchStaff = async () => {
    try {
      const res = await fetch(`${API_URL}/api/hrm/staff`);
      if (res.ok) {
        const data = await res.json();
        setStaff(Array.isArray(data) ? data : []);
      } else {
        setStaff([]);
      }
    } catch (err) {
      console.error('Failed to load staff:', err);
      setStaff([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // 1. Establish secure context for frontend RBAC
    const userStr = typeof window !== 'undefined' ? localStorage.getItem('smartcare_user') : null;
    if (userStr) {
      try {
        const user = JSON.parse(userStr);
        setCurrentUserRole(user.role || 'cashier');
        setCurrentBranchId(user.branchId || 1);
        setFormData(prev => ({ ...prev, branchId: user.branchId || 1 }));
      } catch (e) {}
    }

    // 2. Fetch directory
    fetchStaff();
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage(null);

    try {
      const res = await fetch(`${API_URL}/api/hrm/staff`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to register staff member');
      }

      setMessage({ type: 'success', text: 'Staff member securely onboarded & audited.' });
      setIsModalOpen(false);
      setFormData(prev => ({ ...prev, firstName: '', lastName: '', email: '', password: '', role: 'cashier' }));
      fetchStaff();
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Operation failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const filteredStaff = staff.filter(s => 
    `${s.firstName} ${s.lastName}`.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.role.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // RBAC Helper Boolean
  const hasManagementAccess = currentUserRole === 'admin' || currentUserRole === 'manager';

  return (
    <div className="w-full space-y-6 pb-12 font-sans animate-fadeIn">
      
      {/* Header */}
      <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Staff & RBAC Management</h1>
          <p className="text-gray-500 text-sm mt-1">
            Manage your pharmacy workforce, enforce role-based access limits, and track audit compliance.
          </p>
        </div>
        
        {/* RBAC: Hide onboarding button from standard staff */}
        {hasManagementAccess ? (
          <button 
            onClick={() => setIsModalOpen(true)}
            className="flex items-center justify-center gap-2 bg-[#0052ff] hover:bg-blue-700 text-white px-6 py-3.5 rounded-xl font-bold text-sm shadow-md transition-all"
          >
            <UserPlus className="w-4 h-4" /> Onboard New Staff
          </button>
        ) : (
          <div className="flex items-center gap-2 px-4 py-2 bg-gray-50 text-gray-500 rounded-lg border border-gray-200 text-xs font-bold">
            <Lock className="w-3.5 h-3.5" /> Read-Only Directory Access
          </div>
        )}
      </div>

      {message && (
        <div className={`p-4 rounded-xl text-sm font-bold flex items-center gap-2 ${message.type === 'success' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
          {message.type === 'success' ? <CheckCircle className="w-4 h-4" /> : <X className="w-4 h-4" />}
          {message.text}
        </div>
      )}

      {/* Control Bar */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="relative w-full sm:w-96">
          <Search className="absolute left-4 top-3.5 w-4 h-4 text-gray-400" />
          <input 
            type="text" 
            placeholder="Search staff directory..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-11 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0052ff]"
          />
        </div>
        <div className="text-sm font-bold text-gray-500">
          Total Workforce: <span className="text-[#0a2540]">{staff.length}</span>
        </div>
      </div>

      {/* Staff Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[900px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/80">
              <tr>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">Staff Name</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">Email Contact</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">Security Role</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">Assigned Branch</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase">Onboarded</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-6 py-16 text-center text-gray-400 font-medium animate-pulse">Syncing secure staff records...</td>
                </tr>
              ) : filteredStaff.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-16 text-center text-gray-500 font-medium">No personnel found in this tenant workspace.</td>
                </tr>
              ) : (
                filteredStaff.map((member) => (
                  <tr key={member.id} className="hover:bg-gray-50/50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-blue-100 text-[#0052ff] flex items-center justify-center font-black text-xs">
                          {member.firstName.charAt(0)}{member.lastName.charAt(0)}
                        </div>
                        <span className="font-bold text-gray-900">{member.firstName} {member.lastName}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-2 text-gray-600 font-medium">
                        <Mail className="w-3.5 h-3.5 text-gray-400" /> {member.email}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-3 py-1 inline-flex text-xs font-bold rounded-full uppercase tracking-wide border ${
                        member.role === 'admin' ? 'bg-purple-50 text-purple-700 border-purple-200' :
                        member.role === 'manager' ? 'bg-blue-50 text-blue-700 border-blue-200' :
                        'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}>
                        <Shield className="w-3 h-3 mr-1.5 mt-0.5" /> {member.role.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-gray-700 font-medium flex items-center gap-2">
                      <Building className="w-4 h-4 text-gray-400" /> Branch #{member.branchId}
                    </td>
                    <td className="px-6 py-4 text-xs font-mono text-gray-500">
                      {new Date(member.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ONBOARD MODAL (Only renders if user has management access) */}
      {isModalOpen && hasManagementAccess && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
              <h3 className="text-lg font-black text-gray-900 flex items-center gap-2">
                <Users className="w-5 h-5 text-[#0052ff]" /> Register Personnel
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-900">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateStaff} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-extrabold text-gray-700 mb-1.5">First Name *</label>
                  <input type="text" name="firstName" required value={formData.firstName} onChange={handleInputChange} className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-[#0052ff]" />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-gray-700 mb-1.5">Last Name *</label>
                  <input type="text" name="lastName" required value={formData.lastName} onChange={handleInputChange} className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-[#0052ff]" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-gray-700 mb-1.5">Email Address *</label>
                <input type="email" name="email" required value={formData.email} onChange={handleInputChange} className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-[#0052ff]" />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-gray-700 mb-1.5">Temporary Password *</label>
                <input type="password" name="password" required minLength={8} value={formData.password} onChange={handleInputChange} className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-[#0052ff]" />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-extrabold text-gray-700 mb-1.5">Security Role (RBAC) *</label>
                  <select name="role" value={formData.role} onChange={handleInputChange} className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-[#0052ff]">
                    {currentUserRole === 'admin' && <option value="admin">System Administrator</option>}
                    <option value="manager">Manager / Supervisor</option>
                    <option value="pharmacist">Pharmacist</option>
                    <option value="cashier">Cashier</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-gray-700 mb-1.5">Branch Assignment *</label>
                  <input 
                    type="number" 
                    name="branchId" 
                    required 
                    value={formData.branchId} 
                    onChange={handleInputChange} 
                    min={1}
                    className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-[#0052ff]" 
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100 mt-6">
                <button type="button" onClick={() => setIsModalOpen(false)} className="px-5 py-2.5 rounded-xl text-sm font-bold text-gray-600 hover:bg-gray-100">Cancel</button>
                <button type="submit" disabled={submitting} className="bg-[#0052ff] hover:bg-blue-700 text-white px-6 py-2.5 rounded-xl font-bold text-sm shadow-md disabled:opacity-50">
                  {submitting ? 'Authenticating...' : 'Secure & Register Staff'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}