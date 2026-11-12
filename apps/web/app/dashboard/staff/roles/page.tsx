'use client';

import { useEffect, useState, JSX } from 'react';
import { ShieldCheck, Plus, Lock, X } from 'lucide-react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

interface Role {
  id: number;
  roleName: string;
  roleSlug: string;
  description: string;
  permissions: { permissionKey: string }[];
}

const PERMISSION_GROUPS = [
  {
    category: 'Point of Sale & Guest Service',
    permissions: [
      { key: 'ACCESS_POS', label: 'Access POS Terminal', desc: 'Can sign into active POS registers' },
      { key: 'PROCESS_CHECKOUTS', label: 'Process Checkouts', desc: 'Can tender cash, card, and mobile payments' },
      { key: 'VOID_ITEMS', label: 'Void Order Items', desc: 'Can void live ticket lines after firing' },
      { key: 'APPLY_DISCOUNTS', label: 'Apply Custom Discounts', desc: 'Can override item and order pricing' },
      { key: 'VIEW_LEDGER', label: 'View Order Ledger', desc: 'Can inspect past guest bills and receipts' },
      { key: 'MANAGE_LAYOUT', label: 'Manage Floor Layout', desc: 'Can merge, split, and transfer tables' },
      { key: 'MANAGE_RESERVATIONS', label: 'Manage Reservations Desk', desc: 'Can create bookings and manage waitlist' },
    ]
  },
  {
    category: 'Pharmacy Clinical Operations',
    permissions: [
      { key: 'VERIFY_PRESCRIPTIONS', label: 'Verify Prescriptions', desc: 'Can clinically review and approve patient prescriptions' },
      { key: 'DISPENSE_MEDICINES', label: 'Dispense Medicines', desc: 'Can execute batch dispensing and reduce stock balances' },
      { key: 'VIEW_PATIENT_RECORDS', label: 'View Patient Records', desc: 'Can access patient history and medication profiles' },
    ]
  },
  {
    category: 'Inventory, Logistics & Bins',
    permissions: [
      { key: 'VIEW_VALUATIONS', label: 'View Stock Valuations', desc: 'Can inspect on-hand inventory levels and bins' },
      { key: 'DIRECT_ADJUSTMENTS', label: 'Direct Stock Adjustments', desc: 'Can post manual stock variance writes' },
      { key: 'TRANSFERS_FLEET', label: 'Transfers & Logistics Fleet', desc: 'Can dispatch inter-branch consignments and carrier vans' },
      { key: 'PERFORM_STOCKTAKES', label: 'Perform Stocktakes', desc: 'Can initiate and finalize physical inventory audits' },
    ]
  },
  {
    category: 'Purchasing & Vendor Management',
    permissions: [
      { key: 'VIEW_POS', label: 'View Purchase Orders', desc: 'Can browse vendor records and requisitions' },
      { key: 'APPROVE_POS', label: 'Create & Approve POs', desc: 'Can commit purchase contracts to vendors' },
      { key: 'INTAKE_GRN', label: 'Intake Goods Received (GRN)', desc: 'Can inspect inbound shipments and credit inventory' },
    ]
  },
  {
    category: 'Treasury, Settlements & Ledger',
    permissions: [
      { key: 'VIEW_PAYMENTS', label: 'View Payment Ledgers', desc: 'Can review transaction settlement archives' },
      { key: 'BANK_RECON', label: 'Bank & M-Pesa Reconciliation', desc: 'Can balance bank accounts and statements' },
      { key: 'OPEN_FLOATS', label: 'Open Drawer Floats', desc: 'Can view cashier shift tills and cash counts' },
      { key: 'Z_OUT', label: 'End of Day Z-Out', desc: 'Can execute final drawer balancing and variances' },
      { key: 'PROCESS_REFUNDS', label: 'Process Payment Refunds', desc: 'Can authorize money reversals to customers' },
      { key: 'BI_REPORTS', label: 'Access Executive BI Reports', desc: 'Can generate profit/loss and gross margin reports' },
    ]
  },
  {
    category: 'Human Capital & Workforce Access',
    permissions: [
      { key: 'VIEW_DIRECTORY', label: 'View Employee Directory', desc: 'Can browse staff profiles and basic contact data' },
      { key: 'PROVISION_STAFF', label: 'Provision Staff & Reset PINs', desc: 'Can create accounts and configure POS credentials' },
      { key: 'ADMIN_RBAC', label: 'Administer RBAC Clearances', desc: 'Can configure functional role permissions' },
    ]
  },
  {
    category: 'Organization & System Settings',
    permissions: [
      { key: 'VIEW_TOPOLOGY', label: 'View System Topology', desc: 'Can review branch details and fiscal parameters' },
      { key: 'MODIFY_ARCH', label: 'Modify Company Architecture', desc: 'Can alter tax settings, eTIMS, and hardware integrations' },
    ]
  }
];

export default function RolesPermissionsPage(): JSX.Element {
  const [roles, setRoles] = useState<Role[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [roleName, setRoleName] = useState('');
  const [roleSlug, setRoleSlug] = useState('');
  const [description, setDescription] = useState('');
  const [selectedPermissions, setSelectedPermissions] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);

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

  const handleTogglePerm = (key: string) => {
    setSelectedPermissions(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSelectAllGroup = (groupPerms: { key: string }[]) => {
    const keys = groupPerms.map(p => p.key);
    const allSelected = keys.every(k => selectedPermissions[k]);
    setSelectedPermissions(prev => {
      const next = { ...prev };
      keys.forEach(k => { next[k] = !allSelected; });
      return next;
    });
  };

  const selectedCount = Object.values(selectedPermissions).filter(Boolean).length;

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const activeKeys = Object.keys(selectedPermissions).filter(k => selectedPermissions[k]);

      const res = await fetch(`${API_URL}/api/roles`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ roleName, roleSlug, description, selectedPermissions: activeKeys })
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Failed to provision security profile');
      }

      await fetchRoles();
      setIsModalOpen(false);
      setRoleName('');
      setRoleSlug('');
      setDescription('');
      setSelectedPermissions({});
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
            <ShieldCheck className="h-7 w-7 text-[#366498]" /> Enterprise Role-Based Access Control
          </h1>
          <p className="text-slate-500 text-sm mt-1">Manage custom security profiles, granular functional permissions, and operational clearances.</p>
        </div>
        <button 
          onClick={() => setIsModalOpen(true)}
          className="bg-[#366498] text-white px-5 py-2.5 rounded-xl shadow-sm hover:bg-[#23456b] text-sm font-bold transition-all flex items-center gap-2"
        >
          <Plus className="h-4 w-4" /> Provision Custom Enterprise Role
        </button>
      </div>

      {/* Roles Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {loading ? (
          <div className="col-span-2 p-12 text-center text-slate-400 font-bold animate-pulse">Loading security roles...</div>
        ) : roles.length === 0 ? (
          <div className="col-span-2 p-12 text-center text-slate-500 bg-white rounded-3xl border border-slate-100">No custom roles provisioned yet. Click the button above to create one.</div>
        ) : (
          roles.map(role => (
            <div key={role.id} className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100 space-y-4">
              <div className="flex justify-between items-start">
                <div>
                  <h3 className="text-lg font-black text-slate-900">{role.roleName}</h3>
                  <span className="inline-block mt-1 px-2.5 py-0.5 bg-slate-100 font-mono text-slate-600 rounded text-xs font-bold">{role.roleSlug}</span>
                  <p className="text-sm text-slate-500 mt-2">{role.description || 'No functional description provided.'}</p>
                </div>
                <span className="px-3 py-1 bg-emerald-50 text-emerald-700 rounded-full text-xs font-bold">Active Profile</span>
              </div>

              <div className="border-t border-slate-100 pt-3">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Assigned Clearances ({role.permissions?.length || 0})</p>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {role.permissions?.map((p, idx) => (
                    <span key={idx} className="px-2.5 py-1 bg-blue-50 text-[#366498] rounded-lg text-xs font-medium flex items-center gap-1">
                      <Lock className="w-3 h-3" /> {p.permissionKey}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Provision Custom Enterprise Role Modal (Exact Reference UI) */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-3xl overflow-hidden my-8">
            
            {/* Modal Header */}
            <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-white">
              <div>
                <h2 className="text-xl font-black text-slate-900 tracking-tight">Provision Custom Enterprise Role</h2>
                <p className="text-xs text-slate-500 mt-0.5">Map granular permissions and operational clearances</p>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-700 p-2 rounded-full hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateRole} className="p-6 space-y-6 max-h-[70vh] overflow-y-auto bg-white">
              
              {/* Role Title & Slug */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">Role Title *</label>
                  <input 
                    required 
                    type="text" 
                    value={roleName} 
                    onChange={e => setRoleName(e.target.value)} 
                    placeholder="e.g. Floor Shift Lead" 
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium outline-none focus:bg-white focus:ring-2 focus:ring-[#366498]" 
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1.5">System Identifier Slug *</label>
                  <input 
                    required 
                    type="text" 
                    value={roleSlug} 
                    onChange={e => setRoleSlug(e.target.value)} 
                    placeholder="E.G. SHIFT_SUPERVISOR" 
                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-medium outline-none focus:bg-white focus:ring-2 focus:ring-[#366498]" 
                  />
                </div>
              </div>

              {/* Functional Description */}
              <div>
                <label className="block text-xs font-bold text-slate-800 mb-1.5">Functional Description</label>
                <input 
                  type="text" 
                  value={description} 
                  onChange={e => setDescription(e.target.value)} 
                  placeholder="e.g. Responsible for opening floats, floor supervision, and cashier shift z-outs" 
                  className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium outline-none focus:bg-white focus:ring-2 focus:ring-[#366498]" 
                />
              </div>

              {/* Functional Permissions Header */}
              <div className="pt-2 border-t border-slate-100">
                <h3 className="text-sm font-bold text-slate-900">Functional Permissions ({selectedCount} Selected)</h3>
              </div>

              {/* Permission Groups */}
              <div className="space-y-6">
                {PERMISSION_GROUPS.map(group => {
                  const groupKeys = group.permissions.map(p => p.key);
                  const allSelectedInGroup = groupKeys.every(k => selectedPermissions[k]);

                  return (
                    <div key={group.category} className="border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
                      <div className="bg-slate-50 px-5 py-3 border-b border-slate-200 flex justify-between items-center">
                        <span className="text-xs font-bold text-slate-800 uppercase tracking-wide">{group.category}</span>
                        <button 
                          type="button" 
                          onClick={() => handleSelectAllGroup(group.permissions)} 
                          className="text-xs font-bold text-[#366498] hover:underline"
                        >
                          {allSelectedInGroup ? 'Deselect All' : 'Select All'}
                        </button>
                      </div>

                      <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3 bg-white">
                        {group.permissions.map(perm => {
                          const isChecked = !!selectedPermissions[perm.key];
                          return (
                            <div 
                              key={perm.key} 
                              onClick={() => handleTogglePerm(perm.key)}
                              className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3 ${
                                isChecked ? 'border-[#366498] bg-blue-50/30 ring-1 ring-[#366498]' : 'border-slate-200 hover:border-slate-300 bg-white'
                              }`}
                            >
                              <input 
                                type="checkbox" 
                                checked={isChecked} 
                                onChange={() => {}} 
                                className="mt-1 h-4 w-4 rounded border-slate-300 text-[#366498] focus:ring-[#366498] pointer-events-none" 
                              />
                              <div>
                                <p className="text-sm font-bold text-slate-900 leading-tight">{perm.label}</p>
                                <p className="text-xs text-slate-500 mt-1 leading-normal">{perm.desc}</p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Footer Actions */}
              <div className="pt-4 border-t border-slate-100 flex justify-end gap-3 sticky bottom-0 bg-white py-3">
                <button 
                  type="button" 
                  onClick={() => setIsModalOpen(false)} 
                  className="px-6 py-3 text-sm font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  disabled={saving} 
                  className="px-8 py-3 text-sm font-bold text-white bg-[#0066FF] hover:bg-blue-700 rounded-xl shadow-md transition-all disabled:opacity-50"
                >
                  {saving ? 'Saving Security Profile...' : 'Save Security Profile'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}
    </div>
  );
}