'use client';

import { useEffect, useState, JSX } from 'react';
import { useRouter } from 'next/navigation';
import { 
  Users, UserPlus, Search, Shield, Key, UserX, UserCheck, 
  RefreshCw, Building2, Fingerprint, Edit3, Power, X 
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
  systemRole: string;
  status: string;
  shiftStatus: string;
  posPinHash?: string;
  branchName?: string;
  lastLoginAt?: string;
}

interface Branch {
  id: number;
  branchName: string;
  location?: string;
}

interface RoleItem {
  id: number;
  roleName: string;
  roleSlug: string;
}

export default function EmployeesDirectoryPage(): JSX.Element {
  const router = useRouter();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [rolesList, setRolesList] = useState<RoleItem[]>([]);
  const [stats, setStats] = useState({ total: 0, active: 0, pinEnrolled: 0, outlets: 0, deactivated: 0 });
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [outletFilter, setOutletFilter] = useState('All Outlets');
  const [roleFilter, setRoleFilter] = useState('All Functional Roles');
  const [statusFilter, setStatusFilter] = useState('All Statuses');
  
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  // Form state precisely aligned with the enterprise modal screenshot specification
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    systemRole: 'Administrator',
    branchId: '1',
    portalPassword: '',
    posPin: ''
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

  const fetchEnterpriseData = async () => {
    try {
      setLoading(true);
      const headers = getHeaders();

      // Fetch employees, dynamic pharmacy branches/outlets, and custom RBAC roles in parallel
      const [empRes, branchRes, rolesRes] = await Promise.all([
        fetch(`${API_URL}/api/employees`, { headers }),
        fetch(`${API_URL}/api/branches`, { headers }).catch(() => ({ ok: false, json: () => [] })),
        fetch(`${API_URL}/api/roles`, { headers }).catch(() => ({ ok: false, json: () => [] }))
      ]);

      const empData = empRes.ok ? await empRes.json() : { employees: [] };
      const empList = empData.employees || [];
      
      const branchData = typeof branchRes.json === 'function' ? await branchRes.json() : [];
      const branchList = Array.isArray(branchData) ? branchData : (branchData.branches || [{ id: 1, branchName: 'Hugo Caffee Main Branch (MAIN)' }]);

      const rolesData = typeof rolesRes.json === 'function' ? await rolesRes.json() : [];
      const rolesArr = Array.isArray(rolesData) ? rolesData : [];

      setEmployees(empList);
      setBranches(branchList);
      setRolesList(rolesArr);

      setStats({
        total: empList.length,
        active: empList.filter((e: any) => e.status === 'ACTIVE').length,
        pinEnrolled: empList.filter((e: any) => e.posPinHash).length,
        outlets: branchList.length,
        deactivated: empList.filter((e: any) => e.status !== 'ACTIVE').length
      });
    } catch (err) {
      console.error('FETCH ENTERPRISE DATA ERROR:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEnterpriseData();
  }, []);

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`${API_URL}/api/employees`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          ...formData,
          employeeIdentifier: 'EMP-' + Math.floor(1000 + Math.random() * 9000),
          jobTitle: formData.systemRole,
          department: 'Pharmacy & Operations'
        })
      });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Failed to provision employee account');
      }
      await fetchEnterpriseData();
      setIsModalOpen(false);
      setFormData({
        firstName: '', lastName: '', email: '', phone: '',
        systemRole: 'Administrator', branchId: '1',
        portalPassword: '', posPin: ''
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
    fetchEnterpriseData();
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
      fetchEnterpriseData();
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
      
      {/* Top Header Bar */}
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
          <button onClick={fetchEnterpriseData} className="p-2.5 bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-xl shadow-sm">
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
          <div className="p-3 bg-blue-50 text-[#366498] rounded-2xl"><Users className="w-5 h-5" /></div>
        </div>

        <div className="bg-white p-5 rounded-3xl shadow-sm border border-slate-100 flex justify-between items-center">
          <div>
            <p className="text-[11px] font-bold text-emerald-600 uppercase tracking-wider">Active Duty</p>
            <p className="text-3xl font-black text-emerald-700 mt-1">{stats.active}</p>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl"><UserCheck className="w-5 h-5" /></div>
        </div>

        <div className="bg-white p-5 rounded-3xl shadow-sm border border-slate-100 flex justify-between items-center">
          <div>
            <p className="text-[11px] font-bold text-purple-600 uppercase tracking-wider">POS PIN Enrolled</p>
            <p className="text-3xl font-black text-purple-700 mt-1">{stats.pinEnrolled}</p>
          </div>
          <div className="p-3 bg-purple-50 text-purple-600 rounded-2xl"><Fingerprint className="w-5 h-5" /></div>
        </div>

        <div className="bg-white p-5 rounded-3xl shadow-sm border border-slate-100 flex justify-between items-center">
          <div>
            <p className="text-[11px] font-bold text-blue-600 uppercase tracking-wider">Operating Outlets</p>
            <p className="text-3xl font-black text-blue-700 mt-1">{stats.outlets}</p>
          </div>
          <div className="p-3 bg-blue-50 text-blue-600 rounded-2xl"><Building2 className="w-5 h-5" /></div>
        </div>

        <div className="bg-white p-5 rounded-3xl shadow-sm border border-slate-100 flex justify-between items-center col-span-2 md:col-span-1">
          <div>
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Deactivated</p>
            <p className="text-3xl font-black text-slate-700 mt-1">{stats.deactivated}</p>
          </div>
          <div className="p-3 bg-slate-100 text-slate-500 rounded-2xl"><UserX className="w-5 h-5" /></div>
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
            {branches.map(b => <option key={b.id}>{b.branchName}</option>)}
          </select>
          <select value={roleFilter} onChange={e => setRoleFilter(e.target.value)} className="bg-slate-50 border border-slate-200 text-xs font-bold text-slate-700 px-4 py-2.5 rounded-2xl outline-none">
            <option>All Functional Roles</option>
            <option>Administrator</option>
            <option>Manager</option>
            <option>Pharmacist</option>
            <option>Cashier</option>
            {rolesList.map(r => <option key={r.id}>{r.roleName}</option>)}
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
                <tr><td colSpan={7} className="px-6 py-12 text-center text-slate-400 font-bold animate-pulse">Loading master employee ledger from database...</td></tr>
              ) : filteredEmployees.length === 0 ? (
                <tr><td colSpan={7} className="px-6 py-12 text-center text-slate-500 font-medium">No employee records found.</td></tr>
              ) : (
                filteredEmployees.map(emp => {
                  const initials = `${emp.firstName?.[0] || ''}${emp.lastName?.[0] || ''}`.toUpperCase();
                  const hasPin = Boolean(emp.posPinHash);

                  return (
                    <tr key={emp.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs shadow-sm">
                            {initials || 'ST'}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 text-sm">{emp.firstName} {emp.lastName}</div>
                            <div className="text-[11px] text-slate-400">✉ {emp.email}</div>
                            {emp.phone && <div className="text-[11px] text-slate-400">📞 {emp.phone}</div>}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className="px-2.5 py-1 bg-slate-100 text-slate-800 rounded-lg text-[11px] font-extrabold tracking-wide uppercase">
                          {emp.systemRole || 'CASHIER'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-slate-600 font-semibold flex items-center gap-1.5 pt-6">
                        <Building2 className="w-3.5 h-3.5 text-slate-400" />
                        {emp.branchName || 'Hugo Caffee Main Branch'}
                      </td>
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
                      <td className="px-6 py-4 text-slate-500 font-mono text-[11px]">
                        <div>{emp.lastLoginAt ? new Date(emp.lastLoginAt).toLocaleDateString() : '11/12/2026'}</div>
                        <div className="text-slate-400">{emp.lastLoginAt ? new Date(emp.lastLoginAt).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : '04:15 PM'}</div>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold ${
                          emp.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                        }`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${emp.status === 'ACTIVE' ? 'bg-emerald-500' : 'bg-rose-500'}`}></span>
                          {emp.status}
                        </span>
                      </td>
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

      {/* Provision New Employee Account Modal (Adopted from design reference) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-xl overflow-hidden my-8">
            
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-white">
              <div>
                <h3 className="text-xl font-black text-slate-900 tracking-tight">Provision New Employee Account</h3>
                <p className="text-xs text-slate-500 mt-0.5">Assign role clearance, default branch, and credentials</p>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-700 p-2 rounded-full hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateEmployee} className="p-6 space-y-4 bg-white">
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">First Name *</label>
                  <input required type="text" value={formData.firstName} onChange={e => setFormData({...formData, firstName: e.target.value})} placeholder="e.g. Samuel" className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium outline-none focus:bg-white focus:ring-2 focus:ring-[#0066FF]" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">Last Name *</label>
                  <input required type="text" value={formData.lastName} onChange={e => setFormData({...formData, lastName: e.target.value})} placeholder="e.g. Ochieng" className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium outline-none focus:bg-white focus:ring-2 focus:ring-[#0066FF]" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">Work Email *</label>
                  <input required type="email" value={formData.email} onChange={e => setFormData({...formData, email: e.target.value})} placeholder="samuel@servora.com" className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium outline-none focus:bg-white focus:ring-2 focus:ring-[#0066FF]" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">Phone Number</label>
                  <input type="text" value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} placeholder="2547XXXXXXXX" className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium outline-none focus:bg-white focus:ring-2 focus:ring-[#0066FF]" />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">Functional Role *</label>
                  <select value={formData.systemRole} onChange={e => setFormData({...formData, systemRole: e.target.value})} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 outline-none focus:bg-white focus:ring-2 focus:ring-[#0066FF]">
                    <option value="Administrator">Administrator</option>
                    <option value="Manager">Manager</option>
                    <option value="Pharmacist">Pharmacist</option>
                    <option value="Cashier">Cashier</option>
                    {rolesList.map(r => <option key={r.id} value={r.roleName}>{r.roleName}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">Default Base Outlet *</label>
                  <select value={formData.branchId} onChange={e => setFormData({...formData, branchId: e.target.value})} className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-700 outline-none focus:bg-white focus:ring-2 focus:ring-[#0066FF]">
                    {branches.map(b => <option key={b.id} value={b.id}>{b.branchName}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">Portal Password *</label>
                  <input required type="password" value={formData.portalPassword} onChange={e => setFormData({...formData, portalPassword: e.target.value})} placeholder="Minimum 8 characters" className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium outline-none focus:bg-white focus:ring-2 focus:ring-[#0066FF]" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">POS Fast-Login PIN (4 Digits)</label>
                  <input type="text" maxLength={4} value={formData.posPin} onChange={e => setFormData({...formData, posPin: e.target.value})} placeholder="e.g. 1234" className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-medium outline-none focus:bg-white focus:ring-2 focus:ring-[#0066FF]" />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex gap-3">
                <button type="button" onClick={() => setIsModalOpen(false)} className="flex-1 py-3 text-sm font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="flex-1 py-3 text-sm font-bold text-white bg-[#0066FF] hover:bg-blue-700 rounded-xl shadow-md transition-all">
                  {saving ? 'Provisioning Account...' : 'Provision Account'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}

    </div>
  );
}