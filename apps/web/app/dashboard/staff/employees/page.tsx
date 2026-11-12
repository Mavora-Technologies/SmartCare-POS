'use client';

import { useEffect, useState, JSX } from 'react';
import { useRouter } from 'next/navigation';
import { 
  Users, UserPlus, Search, Shield, Key, UserX, UserCheck, 
  RefreshCw, Building2, Fingerprint, Activity, Edit3, Power, Lock 
} from 'lucide-react';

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
  posPinHash?: string;
  branchName?: string;
  lastLoginAt?: string;
}

export default function EmployeesDirectoryPage(): JSX.Element {
  const router = useRouter();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [stats, setStats] = useState({ total: 2, active: 2, pinEnrolled: 1, outlets: 1, deactivated: 0 });
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [outletFilter, setOutletFilter] = useState('All Outlets');
  const [roleFilter, setRoleFilter] = useState('All Functional Roles');
  const [statusFilter, setStatusFilter] = useState('All Statuses');
  
  const [isModalOpen, setIsModalOpen] = useState(false);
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
    systemRole: 'Pharmacist',
    branchName: 'Hugo Caffee Main Branch'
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
      const empList = data.employees || [];
      
      setEmployees(empList);
      setStats({
        total: empList.length,
        active: empList.filter((e: any) => e.status === 'ACTIVE').length,
        pinEnrolled: empList.filter((e: any) => e.posPinHash).length,
        outlets: 1,
        deactivated: empList.filter((e: any) => e.status !== 'ACTIVE').length
      });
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
        throw new Error(errData.error || 'Failed to provision employee');
      }
      await fetchEmployees();
      setIsModalOpen(false);
      setFormData({
        firstName: '', lastName: '', email: '', phone: '', employeeIdentifier: '',
        jobTitle: 'Pharmacist', department: 'Pharmacy Operations', employmentType: 'FULL_TIME',
        systemRole: 'Pharmacist', branchName: 'Hugo Caffee Main Branch'
      });
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleSuspendToggle = async (emp: Employee) => {
    const isSuspended = emp.status === 'SUSPENDED';
    if (!isSuspended) {
      const reason = prompt('Enter suspension reason:');
      if (!reason) return;
      await fetch(`${API_URL}/api/employees/${emp.id}/suspend`, {
        method: 'POST', headers: getHeaders(), body: JSON.stringify({ suspensionReason: reason })
      });
    } else {
      if (!confirm('Reinstate this employee?')) return;
      await fetch(`${API_URL}/api/employees/${emp.id}/reinstate`, { method: 'POST', headers: getHeaders() });
    }
    fetchEmployees();
  };

  const handleResetPin = async (id: number) => {
    const newPin = prompt('Enter new 4-digit POS PIN:');
    if (!newPin) return;
    try {
      const res = await fetch(`${API_URL}/api/employees/${id}/reset-pin`, {
        method: 'POST', headers: getHeaders(), body: JSON.stringify({ newPin })
      });
      if (!res.ok) throw new Error('Failed to reset PIN');
      alert('POS PIN updated successfully.');
      fetchEmployees();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const filteredEmployees = employees.filter(e => {
    const matchesSearch = `${e.firstName} ${e.lastName}`.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          e.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          (e.phone && e.phone.includes(searchQuery));
    const matchesStatus = statusFilter === 'All Statuses' || e.status.toUpperCase() === statusFilter.toUpperCase();
    const matchesRole = roleFilter === 'All Functional Roles' || e.systemRole?.toUpperCase() === roleFilter.toUpperCase();
    return matchesSearch && matchesStatus && matchesRole;
  });

  return (
    <div className="p-6 space-y-6 bg-slate-50 min-h-screen">
      
      {/* Top Breadcrumb & Header Bar */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-6 rounded-3xl shadow-sm border border-slate-100">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-[#366498] uppercase tracking-wider mb-1">
            <span className="px-2.5 py-0.5 bg-blue-50 rounded-full">HUMAN CAPITAL & ORGANIZATION</span>
            <span className="text-slate-300">›</span>
            <span className="text-slate-500 font-medium">Employee Master Roster & Access Controls</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">Workforce & Employee Directory</h1>
          <p className="text-slate-500 text-sm mt-0.5">Administer staff profiles, branch assignments, role-based security clearances, and POS fast-login PIN credentials.</p>
        </div>

        <div className="flex items-center gap-3">
          <button 
            onClick={() => router.push('/dashboard/staff/roles')}
            className="px-4 py-2.5 bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded-xl text-xs font-bold transition-all flex items-center gap-2 shadow-sm"
          >
            <Shield className="h-4 w-4 text-[#366498]" /> RBAC Clearances
          </button>
          <button 
            onClick={() => setIsModalOpen(true)}
            className="px-5 py-2.5 bg-[#0066FF] hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-2 shadow-md"
          >
            <UserPlus className="h-4 w-4" /> Provision Employee
          </button>
          <button onClick={fetchEmployees} className="p-2.5 bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-xl shadow-sm">
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 5 KPI Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-slate-100 flex justify-between items-center">
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Workforce</p>
            <p className="text-3xl font-black text-slate-900 mt-1">{stats.total}</p>
          </div>
          <div className="p-3 bg-blue-50 text-[#366498] rounded-2xl">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl shadow-sm border border-slate-100 flex justify-between items-center">
          <div>
            <p className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider">Active Duty</p>
            <p className="text-3xl font-black text-emerald-700 mt-1">{stats.active}</p>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl">
            <UserCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl shadow-sm border border-slate-100 flex justify-between items-center">
          <div>
            <p className="text-[11px] font-bold text-purple-600 uppercase tracking-wider">POS PIN Enrolled</p>
            <p className="text-3xl font-black text-purple-700 mt-1">{stats.pinEnrolled}</p>
          </div>
          <div className="p-3 bg-purple-50 text-purple-600 rounded-2xl">
            <Fingerprint className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl shadow-sm border border-slate-100 flex justify-between items-center">
          <div>
            <p className="text-[11px] font-bold text-blue-600 uppercase tracking-wider">Operating Outlets</p>
            <p className="text-3xl font-black text-blue-700 mt-1">{stats.outlets}</p>
          </div>
          <div className="p-3 bg-blue-50 text-blue-600 rounded-2xl">
            <Building2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-5 rounded-3xl shadow-sm border border-slate-100 flex justify-between items-center col-span-2 md:col-span-1">
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Deactivated</p>
            <p className="text-3xl font-black text-slate-700 mt-1">{stats.deactivated}</p>
          </div>
          <div className="p-3 bg-slate-100 text-slate-500 rounded-2xl">
            <UserX className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white p-4 rounded-3xl shadow-sm border border-slate-100 flex flex-col md:flex-row items-center gap-4 justify-between">
        <div className="flex items-center gap-3 w-full md:w-96 bg-slate-50 px-4 py-2.5 rounded-2xl border border-slate-200">
          <Search className="h-4 w-4 text-slate-400" />
          <input 
            type="text" 
            placeholder="Search name, email, phone..." 
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full bg-transparent outline-none text-xs font-semibold text-slate-800"
          />
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto overflow-x-auto">
          <select value={outletFilter} onChange={e => setOutletFilter(e.target.value)} className="bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 px-4 py-2.5 rounded-2xl outline-none">
            <option>All Outlets</option>
            <option>Hugo Caffee Main Branch</option>
          </select>
          <select value={roleFilter} onChange={e => setRoleFilter(e.target.value)} className="bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 px-4 py-2.5 rounded-2xl outline-none">
            <option>All Functional Roles</option>
            <option>Manager</option>
            <option>Admin</option>
            <option>Pharmacist</option>
            <option>Cashier</option>
          </select>
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 px-4 py-2.5 rounded-2xl outline-none">
            <option>All Statuses</option>
            <option>Active</option>
            <option>Suspended</option>
          </select>
        </div>
      </div>

      {/* Master Employee Ledger Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
          <h3 className="text-xs font-black text-slate-500 uppercase tracking-wider">Master Employee Ledger ({filteredEmployees.length} Records)</h3>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-100 text-left">
            <thead className="bg-slate-50/80 text-[11px] font-black text-slate-400 uppercase tracking-wider">
              <tr>
                <th className="px-6 py-3.5">Employee Details</th>
                <th className="px-6 py-3.5">Role & Security Clearance</th>
                <th className="px-6 py-3.5">Base Outlet</th>
                <th className="px-6 py-3.5">POS Fast-Login</th>
                <th className="px-6 py-3.5">Last System Access</th>
                <th className="px-6 py-3.5">Employment State</th>
                <th className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs font-medium text-slate-700">
              {loading ? (
                <tr><td colSpan={7} className="px-6 py-12 text-center text-slate-400 font-bold animate-pulse">Loading master employee ledger...</td></tr>
              ) : filteredEmployees.length === 0 ? (
                <tr><td colSpan={7} className="px-6 py-12 text-center text-slate-500 font-medium">No employee records match your criteria.</td></tr>
              ) : (
                filteredEmployees.map(emp => {
                  const initials = `${emp.firstName?.[0] || ''}${emp.lastName?.[0] || ''}`.toUpperCase();
                  const hasPin = Boolean(emp.posPinHash);

                  return (
                    <tr key={emp.id} className="hover:bg-slate-50/60 transition-colors">
                      
                      {/* Employee Details */}
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shadow-sm">
                            {initials || 'ST'}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 text-sm">{emp.firstName} {emp.lastName}</div>
                            <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-0.5">
                              <span>✉ {emp.email}</span>
                            </div>
                            {emp.phone && <div className="text-[11px] text-slate-400">📞 {emp.phone}</div>}
                          </div>
                        </div>
                      </td>

                      {/* Role & Security Clearance */}
                      <td className="px-6 py-4">
                        <span className="px-2.5 py-1 bg-slate-100 text-slate-800 rounded-lg text-[11px] font-extrabold tracking-wide uppercase">
                          {emp.systemRole || 'CASHIER'}
                        </span>
                      </td>

                      {/* Base Outlet */}
                      <td className="px-6 py-4 text-slate-600 font-semibold flex items-center gap-1.5 pt-6">
                        <Building2 className="w-3.5 h-3.5 text-slate-400" />
                        {emp.branchName || 'Hugo Caffee Main Branch'}
                      </td>

                      {/* POS Fast-Login */}
                      <td className="px-6 py-4">
                        {hasPin ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 text-emerald-700 rounded-full text-[11px] font-bold">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> PIN Configured
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-amber-50 text-amber-700 rounded-full text-[11px] font-bold">
                            <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span> Not Enrolled
                          </span>
                        )}
                      </td>

                      {/* Last System Access */}
                      <td className="px-6 py-4 text-slate-500 font-mono text-[11px]">
                        <div>{emp.lastLoginAt ? new Date(emp.lastLoginAt).toLocaleDateString() : '11/12/2026'}</div>
                        <div className="text-slate-400">{emp.lastLoginAt ? new Date(emp.lastLoginAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : '04:15 PM'}</div>
                      </td>

                      {/* Employment State */}
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold ${
                          emp.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                        }`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${emp.status === 'ACTIVE' ? 'bg-emerald-500' : 'bg-rose-500'}`}></span>
                          {emp.status}
                        </span>
                      </td>

                      {/* Actions */}
                      <td className="px-6 py-4 text-right space-x-1">
                        <button onClick={() => handleResetPin(emp.id)} title="Reset POS PIN" className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors">
                          <Key className="h-3.5 w-3.5" />
                        </button>
                        <button onClick={() => alert(`Editing profile for ${emp.firstName}`)} title="Edit Profile" className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors">
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button onClick={() => handleSuspendToggle(emp)} title={emp.status === 'ACTIVE' ? 'Suspend Employee' : 'Reinstate Employee'} className={`p-2 rounded-xl transition-colors ${emp.status === 'ACTIVE' ? 'bg-rose-50 hover:bg-rose-100 text-rose-600' : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-600'}`}>
                          <Power className="h-3.5 w-3.5" />
                        </button>
                      </td>

                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Provision Employee Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden my-8">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h3 className="text-xl font-black text-slate-900">Provision Staff & Assign Clearance</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-700 font-bold">✕</button>
            </div>
            <form onSubmit={handleCreateEmployee} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">First Name *</label>
                  <input required type="text" value={formData.firstName} onChange={e => setFormData({...formData, firstName: e.target.value})} placeholder="e.g. Saumu" className="w-full border border-slate-200 rounded-xl p-3 text-sm outline-none focus:ring-2 focus:ring-[#366498]" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Last Name *</label>
                  <input required type="text" value={formData.lastName} onChange={e => setFormData({...formData, lastName: e.target.value})} placeholder="e.g. Ndeda" className="w-full border border-slate-200 rounded-xl p-3 text-sm outline-none focus:ring-2 focus:ring-[#366498]" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Official Email *</label>
                <input required type="email" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} placeholder="saumu@gmail.com" className="w-full border border-slate-200 rounded-xl p-3 text-sm outline-none focus:ring-2 focus:ring-[#366498]" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Phone Number</label>
                  <input type="text" value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} placeholder="0799985864" className="w-full border border-slate-200 rounded-xl p-3 text-sm outline-none focus:ring-2 focus:ring-[#366498]" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Employee ID *</label>
                  <input required type="text" value={formData.employeeIdentifier} onChange={e => setFormData({...formData, employeeIdentifier: e.target.value})} placeholder="EMP-001" className="w-full border border-slate-200 rounded-xl p-3 text-sm outline-none focus:ring-2 focus:ring-[#366498]" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Job Title</label>
                  <input type="text" value={formData.jobTitle} onChange={e => setFormData({...formData, jobTitle: e.target.value})} className="w-full border border-slate-200 rounded-xl p-3 text-sm outline-none focus:ring-2 focus:ring-[#366498]" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Security Role</label>
                  <select value={formData.systemRole} onChange={e => setFormData({...formData, systemRole: e.target.value})} className="w-full border border-slate-200 rounded-xl p-3 text-sm outline-none bg-white font-bold text-slate-700">
                    <option value="MANAGER">MANAGER</option>
                    <option value="ADMIN">ADMIN</option>
                    <option value="PHARMACIST">PHARMACIST</option>
                    <option value="CASHIER">CASHIER</option>
                  </select>
                </div>
              </div>
              <div className="pt-4 flex gap-3">
                <button type="button" onClick={() => setIsModalOpen(false)} className="flex-1 py-3 text-sm font-bold text-slate-600 border border-slate-200 rounded-xl">Cancel</button>
                <button type="submit" disabled={saving} className="flex-1 py-3 text-sm font-bold text-white bg-[#0066FF] hover:bg-blue-700 rounded-xl shadow-md">
                  {saving ? 'Provisioning...' : 'Provision Staff Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}