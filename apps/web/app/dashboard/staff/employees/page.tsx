'use client';

import { useState, useEffect, useCallback, JSX } from 'react';
import Link from 'next/link';
import { apiClient } from '@/lib/apiClient';
import {
  Shield,
  Plus,
  RefreshCw,
  Search,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react';

interface BranchOption {
  id: number;
  name: string;
}

interface EmployeeRow {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  role: string;
  branchId: number | null;
  branchName: string;
  isActive: boolean;
  hasPin: boolean;
  lastAccess: string | null;
  onDuty: boolean;
}

export default function EmployeesDirectoryPage(): JSX.Element {
  const [kpis, setKpis] = useState({
    totalWorkforce: 0,
    activeDutyCount: 0,
    pinEnrolledCount: 0,
    operatingOutletsCount: 0,
    deactivatedCount: 0,
  });
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [roles, setRoles] = useState<string[]>([]);
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);

  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [isProvisionOpen, setIsProvisionOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    phone: '',
    role: '',
    branchId: '',
    posPin: '',
  });

  const loadDirectory = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await apiClient('/api/shift-planner/directory');
      if (data) {
        if (data.kpis) setKpis(data.kpis);
        const bList = Array.isArray(data.branches) ? data.branches : [];
        const rList = Array.isArray(data.roles) ? data.roles : [];
        setBranches(bList);
        setRoles(rList);
        setEmployees(Array.isArray(data.employees) ? data.employees : []);
        setForm((prev) => ({
          ...prev,
          role: prev.role || rList[0] || '',
          branchId: prev.branchId || (bList[0] ? String(bList[0].id) : ''),
        }));
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load workforce directory.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDirectory();
  }, [loadDirectory]);

  const handleProvision = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      const res = await apiClient('/api/shift-planner/employees', {
        method: 'POST',
        body: JSON.stringify({
          fullName: form.fullName.trim(),
          email: form.email.trim(),
          password: form.password.trim(),
          phone: form.phone.trim() || null,
          role: form.role.trim(),
          branchId: form.branchId ? Number(form.branchId) : null,
          posPin: form.posPin.trim() || null,
        }),
      });
      setIsProvisionOpen(false);
      setForm((prev) => ({ ...prev, fullName: '', email: '', password: '', phone: '', posPin: '' }));
      setFeedback(res?.message || 'Employee provisioned.');
      await loadDirectory();
    } catch (err: any) {
      alert(err.message || 'Failed to provision employee.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (emp: EmployeeRow) => {
    const newPwd = window.prompt(`Enter new login password for ${emp.fullName} (min 8 chars):`);
    if (!newPwd || newPwd.trim().length < 8) {
      if (newPwd !== null) alert('Password must be at least 8 characters long.');
      return;
    }
    try {
      const res = await apiClient(`/api/shift-planner/employees/${emp.id}/password`, {
        method: 'PATCH',
        body: JSON.stringify({ password: newPwd.trim() }),
      });
      setFeedback(res?.message || `Password updated for ${emp.fullName}.`);
    } catch (err: any) {
      alert(err.message || 'Failed to reset password.');
    }
  };

  const handleToggleStatus = async (empId: number) => {
    try {
      await apiClient(`/api/shift-planner/employees/${empId}/toggle`, { method: 'PATCH' });
      await loadDirectory();
    } catch (err: any) {
      setError(err.message || 'Failed to update employee status.');
    }
  };

  const filtered = employees.filter((e) => {
    if (branchFilter !== 'ALL' && String(e.branchId) !== branchFilter) return false;
    if (roleFilter !== 'ALL' && e.role !== roleFilter) return false;
    if (statusFilter === 'ACTIVE' && !e.isActive) return false;
    if (statusFilter === 'DEACTIVATED' && e.isActive) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      e.fullName.toLowerCase().includes(q) ||
      e.email.toLowerCase().includes(q) ||
      e.phone.toLowerCase().includes(q)
    );
  });

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <p className="text-[11px] font-bold text-[#0554F4] uppercase tracking-wider mb-1">
            HUMAN CAPITAL &amp; ORGANIZATION &rsaquo; EMPLOYEE MASTER ROSTER &amp; ACCESS CONTROLS
          </p>
          <h1 className="text-2xl sm:text-3xl font-black text-[#041F56] tracking-tight">
            Workforce &amp; Employee Directory
          </h1>
          <p className="text-[#176E84] text-xs sm:text-sm mt-1">
            Administer pharmacy staff profiles, branch assignments, role clearances, and POS fast-login PINs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          <Link
            href="/dashboard/staff/roles"
            className="px-4 py-2.5 bg-white hover:bg-gray-50 text-[#041F56] border border-gray-200 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Shield className="w-4 h-4 text-[#0554F4]" /> RBAC Clearances
          </Link>
          <button
            type="button"
            onClick={() => setIsProvisionOpen(true)}
            className="px-5 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Provision Employee
          </button>
          <button
            type="button"
            onClick={loadDirectory}
            className="p-2.5 bg-white hover:bg-gray-50 text-gray-600 border border-gray-200 rounded-xl"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs font-bold text-rose-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-xs font-bold text-emerald-800 flex items-center justify-between">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> {feedback}
          </span>
          <button type="button" onClick={() => setFeedback(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 w-full">
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black text-gray-400 uppercase">TOTAL WORKFORCE</span>
          <h2 className="text-2xl font-black text-[#041F56] font-mono mt-1.5">{kpis.totalWorkforce}</h2>
        </div>
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black text-emerald-600 uppercase">ACTIVE DUTY</span>
          <h2 className="text-2xl font-black text-emerald-600 font-mono mt-1.5">{kpis.activeDutyCount}</h2>
        </div>
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black text-purple-600 uppercase">POS PIN ENROLLED</span>
          <h2 className="text-2xl font-black text-purple-700 font-mono mt-1.5">{kpis.pinEnrolledCount}</h2>
        </div>
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black text-[#0554F4] uppercase">OPERATING BRANCHES</span>
          <h2 className="text-2xl font-black text-[#0554F4] font-mono mt-1.5">{kpis.operatingOutletsCount}</h2>
        </div>
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black text-gray-400 uppercase">DEACTIVATED</span>
          <h2 className="text-2xl font-black text-gray-700 font-mono mt-1.5">{kpis.deactivatedCount}</h2>
        </div>
      </div>

      <div className="bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 flex flex-col lg:flex-row justify-between gap-3">
        <div className="relative w-full lg:w-96">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, phone..."
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-xs font-medium text-gray-900 bg-gray-50/50 outline-none focus:ring-2 focus:ring-[#0554F4]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white"
          >
            <option value="ALL">All Branches ({branches.length})</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white"
          >
            <option value="ALL">All Functional Roles</option>
            {roles.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white"
          >
            <option value="ALL">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="DEACTIVATED">Deactivated</option>
          </select>
        </div>
      </div>

      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100">
          <h2 className="text-xs font-black text-[#041F56] uppercase tracking-wider">
            MASTER EMPLOYEE LEDGER ({filtered.length} RECORDS)
          </h2>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[960px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/70">
              <tr>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">EMPLOYEE DETAILS</th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">ROLE &amp; CLEARANCE</th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">BASE BRANCH</th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">POS FAST-LOGIN</th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">EMPLOYMENT STATE</th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs font-medium">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-14 text-center text-gray-400 animate-pulse">
                    Loading pharmacy staff roster...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-14 text-center text-gray-400">
                    No employee records found. Click <strong>Provision Employee</strong> to add staff.
                  </td>
                </tr>
              ) : (
                filtered.map((emp) => (
                  <tr key={emp.id} className="hover:bg-gray-50/60">
                    <td className="px-6 py-4">
                      <p className="font-bold text-[#041F56]">{emp.fullName}</p>
                      <p className="text-[11px] text-gray-400">{emp.email || emp.phone || '—'}</p>
                    </td>
                    <td className="px-6 py-4 font-mono font-bold text-[#0554F4]">{emp.role}</td>
                    <td className="px-6 py-4 text-gray-700">{emp.branchName}</td>
                    <td className="px-6 py-4 font-mono text-gray-600">
                      {emp.hasPin ? 'PIN Enrolled' : 'Standard Login'}
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                          emp.isActive
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-gray-100 text-gray-500 border-gray-200'
                        }`}
                      >
                        {emp.onDuty ? 'ON DUTY' : emp.isActive ? 'ACTIVE' : 'DEACTIVATED'}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right space-x-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleResetPassword(emp)}
                        className="text-xs font-bold text-amber-600 hover:underline"
                      >
                        Set Password
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(emp.id)}
                        className="text-xs font-bold text-[#0554F4] hover:underline"
                      >
                        {emp.isActive ? 'Deactivate' : 'Reactivate'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isProvisionOpen && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-4">
            <div className="flex justify-between items-start pb-3 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-black text-[#041F56]">Provision Pharmacy Staff</h2>
                <p className="text-xs text-gray-500">Adds a staff profile with login credentials</p>
              </div>
              <button type="button" onClick={() => setIsProvisionOpen(false)} className="text-gray-400 hover:text-gray-700">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleProvision} className="space-y-3.5">
              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1">Full Name *</label>
                <input
                  required
                  type="text"
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900"
                />
              </div>
              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1">Work Email *</label>
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900"
                />
              </div>
              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1">Login Password *</label>
                <input
                  required
                  minLength={8}
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Minimum 8 characters"
                  className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1">Role *</label>
                  <input
                    required
                    type="text"
                    list="directory-roles"
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-bold text-gray-900"
                  />
                  <datalist id="directory-roles">
                    {roles.map((r) => (
                      <option key={r} value={r} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1">Base Branch</label>
                  <select
                    value={form.branchId}
                    onChange={(e) => setForm({ ...form, branchId: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white"
                  >
                    <option value="">All Branches</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1">Phone</label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1">POS PIN (4–8 digits)</label>
                  <input
                    type="password"
                    maxLength={8}
                    value={form.posPin}
                    onChange={(e) => setForm({ ...form, posPin: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-mono text-gray-900"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2.5 pt-3 border-t border-gray-100">
                <button type="button" onClick={() => setIsProvisionOpen(false)} className="px-4 py-2 bg-gray-100 rounded-xl text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" disabled={submitting} className="px-5 py-2 bg-[#0554F4] text-white rounded-xl text-xs font-bold">
                  {submitting ? 'Saving...' : 'Save Employee'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}