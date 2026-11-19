'use client';

import { useState, useEffect, useCallback, JSX } from 'react';
import { apiClient } from '@/lib/apiClient';
import { Shield, Plus, RefreshCw, Search, Users, X, CheckCircle2 } from 'lucide-react';

interface AuthorityItem {
  key: string;
  label: string;
  description: string;
  highAuthority: boolean;
}

interface AuthorityGroup {
  group: string;
  items: AuthorityItem[];
}

interface RoleRecord {
  id: number;
  roleName: string;
  description: string | null;
  permissions: string[];
  staffCount: number;
  isCustom: boolean;
}

export default function StaffRolesMatrixPage(): JSX.Element {
  const [catalog, setCatalog] = useState<AuthorityGroup[]>([]);
  const [roles, setRoles] = useState<RoleRecord[]>([]);
  const [selectedRoleName, setSelectedRoleName] = useState<string>('');
  const [roleSearch, setRoleSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [isNewRoleOpen, setIsNewRoleOpen] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [saving, setSaving] = useState(false);

  const loadRoles = useCallback(async () => {
    try {
      setLoading(true);
      const data = await apiClient('/api/shift-planner/roles');
      if (data) {
        setCatalog(Array.isArray(data.authorityCatalog) ? data.authorityCatalog : []);
        const rList: RoleRecord[] = Array.isArray(data.roles) ? data.roles : [];
        setRoles(rList);
        setSelectedRoleName((prev) => prev || rList[0]?.roleName || '');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRoles();
  }, [loadRoles]);

  const activeRole = roles.find((r) => r.roleName === selectedRoleName) || roles[0] || null;
  const activePermsSet = new Set<string>(activeRole?.permissions || []);

  const handleTogglePermission = async (permKey: string) => {
    if (!activeRole) return;
    const nextPerms = activePermsSet.has(permKey)
      ? Array.from(activePermsSet).filter((k) => k !== permKey)
      : [...Array.from(activePermsSet), permKey];

    try {
      setSaving(true);
      await apiClient('/api/shift-planner/roles', {
        method: 'POST',
        body: JSON.stringify({
          roleName: activeRole.roleName,
          description: activeRole.description,
          permissions: nextPerms,
        }),
      });
      setFeedback(`Updated authority "${permKey}" for ${activeRole.roleName}.`);
      await loadRoles();
    } catch (err: any) {
      alert(err.message || 'Failed to update authority.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateCustomRole = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await apiClient('/api/shift-planner/roles', {
        method: 'POST',
        body: JSON.stringify({
          roleName: newRoleName.trim(),
          description: newRoleDesc.trim() || null,
          permissions: activeRole?.permissions || [],
        }),
      });
      setIsNewRoleOpen(false);
      const createdName = newRoleName.trim().toUpperCase();
      setNewRoleName('');
      setNewRoleDesc('');
      setSelectedRoleName(createdName);
      setFeedback(res?.message || 'Role created.');
      await loadRoles();
    } catch (err: any) {
      alert(err.message || 'Failed to create role.');
    } finally {
      setSaving(false);
    }
  };

  const filteredRoles = roles.filter((r) =>
    !roleSearch.trim()
      ? true
      : r.roleName.toLowerCase().includes(roleSearch.trim().toLowerCase()) ||
        (r.description || '').toLowerCase().includes(roleSearch.trim().toLowerCase())
  );

  const totalCatalogItems = catalog.reduce((sum, g) => sum + g.items.length, 0);

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100">
        <div>
          <p className="text-[11px] font-bold text-gray-400 mb-1">
            Staff Directory &rsaquo; <span className="text-[#041F56]">Security Clearances &amp; RBAC</span>
          </p>
          <div className="flex items-center gap-2.5">
            <Shield className="w-6 h-6 text-[#0554F4]" />
            <h1 className="text-2xl sm:text-3xl font-black text-[#041F56] tracking-tight">
              Role Clearances &amp; Access Authority Matrix
            </h1>
          </div>
          <p className="text-[#176E84] text-xs sm:text-sm mt-1">
            Configure pharmacy dispensing boundaries, cash drawer access, and override authorizations across your tenant.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsNewRoleOpen(true)}
            className="px-5 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Provision Custom Role
          </button>
          <button
            type="button"
            onClick={loadRoles}
            className="p-2.5 bg-white hover:bg-gray-50 text-gray-600 border border-gray-200 rounded-xl"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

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

      {loading ? (
        <div className="bg-white p-14 rounded-3xl text-center text-xs text-gray-400 animate-pulse">
          Loading pharmacy role matrix...
        </div>
      ) : roles.length === 0 ? (
        <div className="bg-white p-14 rounded-3xl shadow-sm border border-gray-100 text-center space-y-3">
          <p className="text-sm font-black text-[#041F56]">No roles found in tenant directory yet</p>
          <p className="text-xs text-gray-500">
            Click <strong>Provision Custom Role</strong> above to define a pharmacy role and configure its authority boundaries.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left: Security Roles List */}
          <div className="xl:col-span-4 bg-white p-5 rounded-3xl shadow-sm border border-gray-100 space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="text-xs font-black text-[#041F56]">Security Roles ({roles.length})</h2>
              <span className="text-[11px] text-gray-400">
                {roles.filter((r) => r.isCustom).length} Custom &bull; {roles.filter((r) => !r.isCustom).length} Directory
              </span>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={roleSearch}
                onChange={(e) => setRoleSearch(e.target.value)}
                placeholder="Search roles..."
                className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-xs text-gray-900 outline-none"
              />
            </div>

            <div className="space-y-2.5">
              {filteredRoles.map((r) => {
                const selected = activeRole?.roleName === r.roleName;
                return (
                  <button
                    key={r.roleName}
                    type="button"
                    onClick={() => setSelectedRoleName(r.roleName)}
                    className={`w-full p-4 rounded-2xl border text-left transition-all space-y-1.5 ${
                      selected
                        ? 'bg-[#F5F8FE] border-[#0554F4]'
                        : 'bg-white border-gray-100 hover:border-gray-200'
                    }`}
                  >
                    <div className="flex justify-between items-center gap-2">
                      <span className="text-xs font-black text-[#041F56]">{r.roleName}</span>
                      <span className="px-2 py-0.5 rounded bg-blue-50 text-[#0554F4] text-[10px] font-bold">
                        {r.staffCount} Staff
                      </span>
                    </div>
                    <p className="text-[11px] text-gray-500 line-clamp-2">
                      {r.description || 'Pharmacy operational role'}
                    </p>
                    <p className="text-[10px] font-mono font-bold text-[#0554F4] pt-1">
                      {r.permissions.length} Authorities Enabled
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Authority Matrix for Selected Role */}
          {activeRole && (
            <div className="xl:col-span-8 bg-white p-6 rounded-3xl shadow-sm border border-gray-100 space-y-6">
              <div className="border-b border-gray-100 pb-4">
                <h2 className="text-lg font-black text-[#041F56]">{activeRole.roleName}</h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  {activeRole.description || 'Configure functional permissions for this pharmacy role.'}
                </p>
                <div className="mt-3 p-3.5 rounded-2xl bg-[#F5F8FE] border border-blue-100 flex items-center justify-between text-xs">
                  <span className="font-bold text-[#041F56] inline-flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#0554F4]" /> Currently assigned to{' '}
                    {activeRole.staffCount} active employee(s)
                  </span>
                  <span className="font-mono font-bold text-[#0554F4]">
                    {activeRole.permissions.length} of {totalCatalogItems} Enabled
                  </span>
                </div>
              </div>

              {catalog.map((grp) => (
                <div key={grp.group} className="space-y-3">
                  <h3 className="text-xs font-black text-[#041F56]">{grp.group}</h3>
                  <div className="divide-y divide-gray-100 border border-gray-100 rounded-2xl overflow-hidden">
                    {grp.items.map((item) => {
                      const enabled = activePermsSet.has(item.key);
                      return (
                        <div
                          key={item.key}
                          className="p-4 flex items-center justify-between gap-4 bg-white hover:bg-gray-50/50"
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-[#041F56]">{item.label}</span>
                              {item.highAuthority && (
                                <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[9px] font-bold">
                                  High Authority
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-gray-500">{item.description}</p>
                            <p className="text-[10px] font-mono text-gray-400">{item.key}</p>
                          </div>

                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleTogglePermission(item.key)}
                            className={`px-3 py-1 rounded-full text-[10px] font-bold border transition-all shrink-0 ${
                              enabled
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : 'bg-gray-100 text-gray-500 border-gray-200'
                            }`}
                          >
                            {enabled ? 'Authorized' : 'Restricted'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {isNewRoleOpen && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-4">
            <div className="flex justify-between items-start pb-3 border-b border-gray-100">
              <h2 className="text-lg font-black text-[#041F56]">Provision Custom Role</h2>
              <button type="button" onClick={() => setIsNewRoleOpen(false)} className="text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateCustomRole} className="space-y-3.5">
              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1">Role Name *</label>
                <input
                  required
                  type="text"
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  placeholder="e.g. PHARMACIST_IN_CHARGE"
                  className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-xs font-mono font-bold text-gray-900 uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1">Description</label>
                <input
                  type="text"
                  value={newRoleDesc}
                  onChange={(e) => setNewRoleDesc(e.target.value)}
                  placeholder="Scope of responsibilities and clearances"
                  className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-3 border-t border-gray-100">
                <button type="button" onClick={() => setIsNewRoleOpen(false)} className="px-4 py-2 bg-gray-100 rounded-xl text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-5 py-2 bg-[#0554F4] text-white rounded-xl text-xs font-bold">
                  {saving ? 'Saving...' : 'Create Role'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}