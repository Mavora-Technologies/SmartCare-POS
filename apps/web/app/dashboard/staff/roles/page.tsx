'use client';

import { useEffect, useState, JSX } from 'react';
import { ShieldCheck, Plus, Lock, CheckCircle2, XCircle } from 'lucide-react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

interface Role {
  id: number;
  roleName: string;
  description: string;
  permissions: {
    moduleName: string;
    canCreate: boolean;
    canRead: boolean;
    canUpdate: boolean;
    canDelete: boolean;
    canApprove: boolean;
    canExport: boolean;
  }[];
}

const MODULES = [
  'Dashboard', 'POS Terminal', 'Medicines', 'Prescriptions', 
  'Inventory', 'Purchasing', 'Customers', 'Reports', 'Employees', 'Audit Logs'
];

export default function RolesPermissionsPage(): JSX.Element {
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [roleName, setRoleName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  // Dynamic permission state matrix for new role
  const [permMatrix, setPermMatrix] = useState<Record<string, any>>(
    MODULES.reduce((acc, mod) => ({ ...acc, [mod]: { canCreate: false, canRead: true, canUpdate: false, canDelete: false, canApprove: false, canExport: false } }), {})
  );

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

  const fetchRoles = async () => {
    try {
      setLoading(true);
      const res = await fetch(`${API_URL}/api/roles`, { headers: getHeaders() });
      if (!res.ok) throw new Error('Failed to fetch roles');
      const data = await res.json();
      setRoles(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRoles();
  }, []);

  const handleTogglePerm = (moduleName: string, action: string) => {
    setPermMatrix(prev => ({
      ...prev,
      [moduleName]: {
        ...prev[moduleName],
        [action]: !prev[moduleName][action]
      }
    }));
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const permissionsPayload = Object.keys(permMatrix).map(mod => ({
        moduleName: mod,
        ...permMatrix[mod]
      }));

      const res = await fetch(`${API_URL}/api/roles`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ roleName, description, permissions: permissionsPayload })
      });

      if (!res.ok) throw new Error('Failed to create role');

      await fetchRoles();
      setIsModalOpen(false);
      setRoleName('');
      setDescription('');
    } catch (err: any) {
      alert(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-6 space-y-6 bg-slate-50 min-h-screen">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 rounded-3xl shadow-sm border border-slate-100">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight flex items-center gap-3">
            <ShieldCheck className="h-7 w-7 text-[#366498]" /> Role-Based Access Control (RBAC)
          </h1>
          <p className="text-slate-500 text-sm mt-1">Configure granular module-level permissions, approval thresholds, and export controls.</p>
        </div>
        <button 
          onClick={() => setIsModalOpen(true)}
          className="bg-[#366498] text-white px-5 py-2.5 rounded-xl shadow-sm hover:bg-[#23456b] text-sm font-bold transition-all flex items-center gap-2"
        >
          <Plus className="h-4 w-4" /> Create Custom Role
        </button>
      </div>

      {/* Roles List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {loading ? (
          <div className="col-span-2 p-12 text-center text-slate-400 font-bold animate-pulse">Loading access roles...</div>
        ) : roles.length === 0 ? (
          <div className="col-span-2 p-12 text-center text-slate-500 bg-white rounded-3xl border border-slate-100">No custom roles defined yet.</div>
        ) : (
          roles.map(role => (
            <div key={role.id} className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 space-y-4">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="text-lg font-black text-slate-900">{role.roleName}</h3>
                  <p className="text-sm text-slate-500 mt-0.5">{role.description || 'No description provided.'}</p>
                </div>
                <span className="px-3 py-1 bg-blue-50 text-[#366498] rounded-full text-xs font-bold">Active Role</span>
              </div>

              <div className="border-t border-slate-100 pt-3">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Module Permissions Summary</p>
                <div className="flex flex-wrap gap-1.5">
                  {role.permissions?.map((p, idx) => (
                    <span key={idx} className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg text-xs font-medium flex items-center gap-1.5">
                      <Lock className="w-3 h-3 text-[#366498]" /> {p.moduleName}: 
                      {p.canCreate ? 'C ' : ''}{p.canRead ? 'R ' : ''}{p.canUpdate ? 'U ' : ''}{p.canDelete ? 'D ' : ''}{p.canApprove ? 'Appr ' : ''}{p.canExport ? 'Exp' : ''}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Create Role Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden my-8">
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h3 className="text-xl font-black text-slate-900">Define New Role & Permissions</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-700">✕</button>
            </div>
            <form onSubmit={handleCreateRole} className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Role Name *</label>
                <input required type="text" value={roleName} onChange={e => setRoleName(e.target.value)} placeholder="e.g. Senior Pharmacist" className="w-full border border-slate-200 rounded-xl p-3 text-sm outline-none focus:ring-2 focus:ring-[#366498]" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Description</label>
                <input type="text" value={description} onChange={e => setDescription(e.target.value)} placeholder="Describe responsibilities..." className="w-full border border-slate-200 rounded-xl p-3 text-sm outline-none focus:ring-2 focus:ring-[#366498]" />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-3">Granular Module Access Matrix</label>
                <div className="space-y-3">
                  {MODULES.map(mod => (
                    <div key={mod} className="p-3 bg-slate-50 rounded-2xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-800">{mod}</span>
                      <div className="flex flex-wrap gap-3 text-xs font-semibold text-slate-600">
                        {['canCreate', 'canRead', 'canUpdate', 'canDelete', 'canApprove', 'canExport'].map(action => (
                          <label key={action} className="flex items-center gap-1 cursor-pointer">
                            <input 
                              type="checkbox" 
                              checked={permMatrix[mod][action]} 
                              onChange={() => handleTogglePerm(mod, action)}
                              className="rounded border-slate-300 text-[#366498] focus:ring-[#366498]"
                            />
                            {action.replace('can', '')}
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-4 flex gap-3 border-t border-slate-100">
                <button type="button" onClick={() => setIsModalOpen(false)} className="flex-1 py-3 text-sm font-bold text-slate-600 border border-slate-200 rounded-xl">Cancel</button>
                <button type="submit" disabled={saving} className="flex-1 py-3 text-sm font-bold text-white bg-[#366498] hover:bg-[#23456b] rounded-xl shadow-md">
                  {saving ? 'Saving Role...' : 'Save Role & Permissions'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}