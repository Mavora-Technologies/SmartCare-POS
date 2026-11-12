'use client';

import { useEffect, useState, JSX } from 'react';
import { Users, UserPlus, Search, Shield, Key, UserX, UserCheck, Activity, Briefcase } from 'lucide-react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

interface Employee {
  id: number;
  employeeIdentifier: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  jobTitle: string;
  department: string;
  employmentType: string;
  systemRole: string;
  status: string;
  shiftStatus: string;
}

export default function EmployeesDirectoryPage(): JSX.Element {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [stats, setStats] = useState({ total: 0, active: 0, suspended: 0, onShift: 0, offDuty: 0 });
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    employeeIdentifier: '',
    jobTitle: 'Pharmacist',
    department: 'Pharmacy Operations',
    employmentType: 'FULL_TIME',
    systemRole: 'Pharmacist'
  });

  const getHeaders = () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') || localStorage.getItem('token') : null;
    const user = typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('smartcare_user') || '{}') : {};
    return {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      'x-tenant-id': String(user.tenantId || '1'),
      'x-branch-id': String(user.branchId || '1')
    };
  };

  const fetchEmployees = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${API_URL}/api/employees`, { headers: getHeaders() });
      if (!res.ok) throw new Error('Failed to fetch employees');
      const data = await res.json();
      setEmployees(data.employees || []);
      setStats(data.stats || { total: 0, active: 0, suspended: 0, onShift: 0, offDuty: 0 });
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEmployees();
  }, []);

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`${API_URL}/api/employees`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(formData)
      });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Failed to create employee');
      }
      await fetchEmployees();
      setIsAddModalOpen(false);
      setFormData({ firstName: '', lastName: '', email: '', phone: '', employeeIdentifier: '', jobTitle: 'Pharmacist', department: 'Pharmacy Operations', employmentType: 'FULL_TIME', systemRole: 'Pharmacist' });
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSuspend = async (id: number) => {
    const reason = prompt('Enter suspension reason:');
    if (!reason) return;
    try {
      const res = await fetch(`${API_URL}/api/employees/${id}/suspend`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ suspensionReason: reason })
      });
      if (!res.ok) throw new Error('Failed to suspend employee');
      await fetchEmployees();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleReinstate = async (id: number) => {
    if (!confirm('Are you sure you want to reinstate this employee?')) return;
    try {
      const res = await fetch(`${API_URL}/api/employees/${id}/reinstate`, {
        method: 'POST',
        headers: getHeaders()
      });
      if (!res.ok) throw new Error('Failed to reinstate employee');
      await fetchEmployees();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handleResetPin = async (id: number) => {
    const newPin = prompt('Enter new 4-digit POS PIN for employee:');
    if (!newPin) return;
    try {
      const res = await fetch(`${API_URL}/api/employees/${id}/reset-pin`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ newPin })
      });
      if (!res.ok) throw new Error('Failed to reset PIN');
      alert('POS PIN successfully reset and securely hashed.');
    } catch (err: any) {
      alert(err.message);
    }
  };

  const filteredEmployees = employees.filter(e => 
    `${e.firstName} ${e.lastName}`.toLowerCase().includes(searchQuery.toLowerCase()) ||
    e.employeeIdentifier.toLowerCase().includes(searchQuery.toLowerCase()) ||
    e.email.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="p-6 space-y-6 bg-slate-50 min-h-screen">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-3xl shadow-sm border border-slate-100">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight flex items-center gap-3">
            <Users className="h-7 w-7 text-[#366498]" /> Employee Directory & Roster
          </h1>
          <p className="text-slate-500 text-sm mt-1">Manage pharmacy staff, multi-tenant branch rosters, roles, and POS PIN credentials.</p>
        </div>
        <button 
          onClick={() => setIsAddModalOpen(true)}
          className="bg-[#366498] text-white px-5 py-2.5 rounded-xl shadow-sm hover:bg-[#23456b] text-sm font-bold transition-all flex items-center gap-2"
        >
          <UserPlus className="h-4 w-4" /> Add Employee
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100">
          <p className="text-xs font-bold text-slate-400 uppercase">Total Staff</p>
          <p className="text-2xl font-black text-slate-900 mt-1">{stats.total}</p>
        </div>
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100">
          <p className="text-xs font-bold text-emerald-600 uppercase">Active</p>
          <p className="text-2xl font-black text-emerald-700 mt-1">{stats.active}</p>
        </div>
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100">
          <p className="text-xs font-bold text-rose-600 uppercase">Suspended</p>
          <p className="text-2xl font-black text-rose-700 mt-1">{stats.suspended}</p>
        </div>
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100">
          <p className="text-xs font-bold text-[#366498] uppercase">On Shift</p>
          <p className="text-2xl font-black text-[#366498] mt-1">{stats.onShift}</p>
        </div>
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-slate-100 col-span-2 md:col-span-1">
          <p className="text-xs font-bold text-slate-500 uppercase">Off Duty</p>
          <p className="text-2xl font-black text-slate-700 mt-1">{stats.offDuty}</p>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-slate-100 flex items-center gap-3">
        <Search className="h-5 w-5 text-slate-400 ml-2" />
        <input 
          type="text" 
          placeholder="Search by name, employee ID, or email..." 
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          className="w-full bg-transparent outline-none text-sm font-medium text-slate-800"
        />
      </div>

      {/* Employee Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 text-left">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase">Employee Details</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase">Job & Role</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase">Status</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase">Shift Status</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr><td colSpan={5} className="px-6 py-12 text-center text-slate-400 font-bold animate-pulse">Loading directory...</td></tr>
              ) : filteredEmployees.length === 0 ? (
                <tr><td colSpan={5} className="px-6 py-12 text-center text-slate-500 font-medium">No employees found.</td></tr>
              ) : (
                filteredEmployees.map(emp => (
                  <tr key={emp.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="font-bold text-slate-900">{emp.firstName} {emp.lastName}</div>
                      <div className="text-xs text-slate-400 font-mono">{emp.employeeIdentifier} | {emp.email}</div>
                    </td>
                    <td className="px-6 py-4">
                      <div className="font-medium text-slate-800">{emp.jobTitle}</div>
                      <span className="inline-block mt-1 px-2.5 py-0.5 bg-slate-100 text-slate-600 rounded-full text-xs font-bold">{emp.systemRole}</span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-3 py-1 rounded-full text-xs font-bold ${emp.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                        {emp.status}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`px-3 py-1 rounded-full text-xs font-bold ${emp.shiftStatus === 'ON_SHIFT' ? 'bg-blue-50 text-[#366498]' : 'bg-slate-100 text-slate-600'}`}>
                        {emp.shiftStatus}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right space-x-2">
                      <button onClick={() => handleResetPin(emp.id)} title="Reset POS PIN" className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors">
                        <Key className="h-4 w-4" />
                      </button>
                      {emp.status === 'ACTIVE' ? (
                        <button onClick={() => handleSuspend(emp.id)} title="Suspend Employee" className="p-2 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-xl transition-colors">
                          <UserX className="h-4 w-4" />
                        </button>
                      ) : (
                        <button onClick={() => handleReinstate(emp.id)} title="Reinstate Employee" className="p-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-600 rounded-xl transition-colors">
                          <UserCheck className="h-4 w-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Employee Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h3 className="text-xl font-black text-slate-900">Register New Employee</h3>
              <button onClick={() => setIsAddModalOpen(false)} className="text-slate-400 hover:text-slate-700">✕</button>
            </div>
            <form onSubmit={handleCreateEmployee} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">First Name *</label>
                  <input required type="text" value={formData.firstName} onChange={e => setFormData({...formData, firstName: e.target.value})} className="w-full border border-slate-200 rounded-xl p-3 text-sm outline-none focus:ring-2 focus:ring-[#366498]" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Last Name *</label>
                  <input required type="text" value={formData.lastName} onChange={e => setFormData({...formData, lastName: e.target.value})} className="w-full border border-slate-200 rounded-xl p-3 text-sm outline-none focus:ring-2 focus:ring-[#366498]" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Email Address *</label>
                <input required type="email" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} className="w-full border border-slate-200 rounded-xl p-3 text-sm outline-none focus:ring-2 focus:ring-[#366498]" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Employee ID / Number *</label>
                <input required type="text" value={formData.employeeIdentifier} onChange={e => setFormData({...formData, employeeIdentifier: e.target.value})} placeholder="e.g. EMP-001" className="w-full border border-slate-200 rounded-xl p-3 text-sm outline-none focus:ring-2 focus:ring-[#366498]" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Job Title</label>
                  <input type="text" value={formData.jobTitle} onChange={e => setFormData({...formData, jobTitle: e.target.value})} className="w-full border border-slate-200 rounded-xl p-3 text-sm outline-none focus:ring-2 focus:ring-[#366498]" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">System Role</label>
                  <select value={formData.systemRole} onChange={e => setFormData({...formData, systemRole: e.target.value})} className="w-full border border-slate-200 rounded-xl p-3 text-sm outline-none bg-white">
                    <option value="Pharmacist">Pharmacist</option>
                    <option value="Cashier">Cashier</option>
                    <option value="Branch Manager">Branch Manager</option>
                    <option value="Inventory Manager">Inventory Manager</option>
                    <option value="Super Administrator">Super Administrator</option>
                  </select>
                </div>
              </div>
              <div className="pt-4 flex gap-3">
                <button type="button" onClick={() => setIsAddModalOpen(false)} className="flex-1 py-3 text-sm font-bold text-slate-600 border border-slate-200 rounded-xl">Cancel</button>
                <button type="submit" disabled={saving} className="flex-1 py-3 text-sm font-bold text-white bg-[#366498] hover:bg-[#23456b] rounded-xl shadow-md">
                  {saving ? 'Saving...' : 'Save Employee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}