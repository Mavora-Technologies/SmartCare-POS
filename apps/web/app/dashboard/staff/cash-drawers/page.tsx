'use client';

import { useState, useEffect, useCallback, JSX } from 'react';
import { apiClient } from '@/lib/apiClient';
import { Wallet, Plus, RefreshCw, X } from 'lucide-react';

export default function CashDrawerCustodiansPage(): JSX.Element {
  const [kpis, setKpis] = useState({
    activeCustodiansOpen: 0,
    entrustedFloat: 0,
    refundAuthorizedCount: 0,
    totalAllocations: 0,
  });
  const [staff, setStaff] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [drawers, setDrawers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [isAssignOpen, setIsAssignOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    branchId: '',
    registerName: '',
    cashierName: '',
    shiftType: 'Morning Shift',
    assignmentDate: new Date().toISOString().slice(0, 10),
    openingFloat: '0',
    maxTillLimit: '50000',
    allowOpenTill: true,
    allowRefunds: false,
    allowDiscounts: false,
    supervisorNotes: '',
  });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const data = await apiClient('/api/shift-planner/cash-drawers');
      if (data) {
        if (data.kpis) setKpis(data.kpis);
        const sList = Array.isArray(data.staff) ? data.staff : [];
        const bList = Array.isArray(data.branches) ? data.branches : [];
        setStaff(sList);
        setBranches(bList);
        setDrawers(Array.isArray(data.drawers) ? data.drawers : []);
        setForm((prev) => ({
          ...prev,
          branchId: prev.branchId || (bList[0] ? String(bList[0].id) : ''),
          cashierName: prev.cashierName || (sList[0] ? sList[0].fullName : ''),
        }));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAssignCustody = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await apiClient('/api/shift-planner/cash-drawers/open', {
        method: 'POST',
        body: JSON.stringify({
          branchId: form.branchId ? Number(form.branchId) : null,
          registerName: form.registerName.trim(),
          cashierName: form.cashierName.trim(),
          shiftType: form.shiftType,
          assignmentDate: form.assignmentDate,
          openingFloat: Number(form.openingFloat || 0),
          maxTillLimit: Number(form.maxTillLimit || 0),
          allowOpenTill: form.allowOpenTill,
          allowRefunds: form.allowRefunds,
          allowDiscounts: form.allowDiscounts,
          supervisorNotes: form.supervisorNotes.trim() || null,
        }),
      });
      setIsAssignOpen(false);
      setForm((prev) => ({ ...prev, registerName: '', supervisorNotes: '' }));
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to assign custody.');
    } finally {
      setSaving(false);
    }
  };

  const handleReleaseDrawer = async (drawerId: number, expectedCash: number) => {
    const rawCount = window.prompt('Enter closing physical cash count (KES):', String(expectedCash));
    if (rawCount === null) return;
    const countNum = Number(rawCount);
    if (isNaN(countNum) || countNum < 0) return;

    try {
      await apiClient(`/api/shift-planner/cash-drawers/${drawerId}/close`, {
        method: 'POST',
        body: JSON.stringify({ physicalCount: countNum }),
      });
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to release till.');
    }
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100">
        <div>
          <p className="text-[11px] font-bold text-gray-400 mb-1">
            Staff Directory &rsaquo; <span className="text-[#041F56]">Cashier Custody &amp; Till Authorization</span>
          </p>
          <div className="flex items-center gap-2.5">
            <Wallet className="w-6 h-6 text-[#0554F4]" />
            <h1 className="text-2xl sm:text-3xl font-black text-[#041F56] tracking-tight">
              Cash Drawer Custodians &amp; Terminal Allocations
            </h1>
          </div>
          <p className="text-[#176E84] text-xs sm:text-sm mt-1">
            Assign designated pharmacy staff custodians to POS cash drawers, set till limits, and manage refund/discount clearances.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsAssignOpen(true)}
            className="px-5 py-3 bg-[#0554F4] hover:bg-blue-700 text-white rounded-2xl text-xs font-bold shadow-md inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Assign Custodian
          </button>
          <button
            type="button"
            onClick={loadData}
            className="p-3 bg-white hover:bg-gray-50 text-gray-600 border border-gray-200 rounded-2xl"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black text-gray-400 uppercase">ACTIVE CUSTODIANS</span>
          <h2 className="text-2xl font-black text-emerald-600 mt-1.5">
            &bull; {kpis.activeCustodiansOpen} Tills Open
          </h2>
        </div>
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black text-gray-400 uppercase">ENTRUSTED FLOAT</span>
          <h2 className="text-2xl font-black text-[#041F56] font-mono mt-1.5">
            KES {Number(kpis.entrustedFloat || 0).toLocaleString('en-KE')}
          </h2>
        </div>
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black text-purple-600 uppercase">REFUND AUTHORIZED</span>
          <h2 className="text-2xl font-black text-purple-700 mt-1.5">{kpis.refundAuthorizedCount} Cashiers</h2>
        </div>
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black text-gray-400 uppercase">TOTAL ALLOCATIONS</span>
          <h2 className="text-2xl font-black text-[#041F56] font-mono mt-1.5">{kpis.totalAllocations}</h2>
        </div>
      </div>

      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-x-auto">
        <table className="w-full min-w-[980px] divide-y divide-gray-100 text-left">
          <thead className="bg-gray-50/70">
            <tr>
              <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">DATE &amp; SHIFT</th>
              <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">TERMINAL &amp; DRAWER</th>
              <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">ASSIGNED CUSTODIAN</th>
              <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">OPENING FLOAT / LIMIT</th>
              <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">CLEARANCES</th>
              <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">CUSTODY STATE</th>
              <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase text-right">ACTION</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 text-xs font-medium">
            {drawers.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-6 py-14 text-center text-gray-400">
                  No cash drawer custody allocations found.
                </td>
              </tr>
            ) : (
              drawers.map((d) => (
                <tr key={d.id} className="hover:bg-gray-50/60">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <p className="font-mono font-bold text-[#041F56]">{d.operationalDate}</p>
                    <p className="text-[10px] font-bold text-[#0554F4] uppercase">{d.shiftType}</p>
                  </td>
                  <td className="px-6 py-4">
                    <p className="font-bold text-[#041F56]">{d.registerName}</p>
                    <p className="text-[10px] text-gray-400">{d.branchName}</p>
                  </td>
                  <td className="px-6 py-4 font-bold text-gray-800">{d.cashierName}</td>
                  <td className="px-6 py-4 font-mono whitespace-nowrap">
                    <p className="font-bold text-[#041F56]">Float: KES {d.openingFloat.toLocaleString('en-KE')}</p>
                    {d.maxTillLimit > 0 && (
                      <p className="text-[10px] text-gray-400">Limit: KES {d.maxTillLimit.toLocaleString('en-KE')}</p>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex flex-wrap gap-1">
                      {d.allowOpenTill && (
                        <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 text-[10px] font-bold">Open Till</span>
                      )}
                      {d.allowRefunds && (
                        <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-700 text-[10px] font-bold">Refunds</span>
                      )}
                      {d.allowDiscounts && (
                        <span className="px-2 py-0.5 rounded bg-blue-50 text-[#0554F4] text-[10px] font-bold">Discounts</span>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                        d.status === 'OPEN'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-gray-100 text-gray-600 border-gray-200'
                      }`}
                    >
                      {d.status === 'OPEN' ? 'Open Custody' : 'Released'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right whitespace-nowrap">
                    {d.status === 'OPEN' ? (
                      <button
                        type="button"
                        onClick={() => handleReleaseDrawer(d.id, d.expectedCash)}
                        className="px-3 py-1.5 bg-[#0554F4] text-white rounded-xl text-[11px] font-bold"
                      >
                        Release &amp; Count
                      </button>
                    ) : (
                      <span className="text-[11px] font-mono text-gray-400">
                        {d.physicalCount !== null ? `Count: KES ${d.physicalCount}` : 'Released'}
                      </span>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {isAssignOpen && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex justify-between items-start pb-3 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-black text-[#041F56]">Assign Cash Drawer Custody</h2>
                <p className="text-xs text-gray-500">Entrust opening float and configure terminal clearances</p>
              </div>
              <button type="button" onClick={() => setIsAssignOpen(false)} className="text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAssignCustody} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1">Operating Branch *</label>
                  <select
                    value={form.branchId}
                    onChange={(e) => setForm({ ...form, branchId: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1">Physical Cash Drawer / Till *</label>
                  <input
                    required
                    type="text"
                    value={form.registerName}
                    onChange={(e) => setForm({ ...form, registerName: e.target.value })}
                    placeholder="e.g. Dispensary Counter Till 1"
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1">Cashier Custodian *</label>
                  <select
                    required
                    value={form.cashierName}
                    onChange={(e) => setForm({ ...form, cashierName: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white"
                  >
                    {staff.map((m) => (
                      <option key={m.id} value={m.fullName}>
                        {m.fullName} ({m.role})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1">Shift Type *</label>
                  <select
                    value={form.shiftType}
                    onChange={(e) => setForm({ ...form, shiftType: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white"
                  >
                    <option value="Morning Shift">Morning Shift</option>
                    <option value="Afternoon Shift">Afternoon Shift</option>
                    <option value="Night Shift">Night Shift</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1">Assignment Date *</label>
                  <input
                    required
                    type="date"
                    value={form.assignmentDate}
                    onChange={(e) => setForm({ ...form, assignmentDate: e.target.value })}
                    className="w-full px-2.5 py-2 border border-gray-200 rounded-xl text-xs font-mono text-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1">Opening Float (KES) *</label>
                  <input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.openingFloat}
                    onChange={(e) => setForm({ ...form, openingFloat: e.target.value })}
                    className="w-full px-2.5 py-2 border border-gray-200 rounded-xl text-xs font-mono text-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1">Max Till Limit (KES)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.maxTillLimit}
                    onChange={(e) => setForm({ ...form, maxTillLimit: e.target.value })}
                    className="w-full px-2.5 py-2 border border-gray-200 rounded-xl text-xs font-mono text-gray-900"
                  />
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-gray-50 border border-gray-100 space-y-2 text-xs">
                <p className="font-black text-[#041F56]">Operational Clearances at Terminal</p>
                <div className="flex flex-wrap gap-4">
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={form.allowOpenTill} onChange={(e) => setForm({ ...form, allowOpenTill: e.target.checked })} />
                    <span>Open Till</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={form.allowRefunds} onChange={(e) => setForm({ ...form, allowRefunds: e.target.checked })} />
                    <span>Process Refunds</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={form.allowDiscounts} onChange={(e) => setForm({ ...form, allowDiscounts: e.target.checked })} />
                    <span>Item Discounts</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1">Supervisor Notes</label>
                <input
                  type="text"
                  value={form.supervisorNotes}
                  onChange={(e) => setForm({ ...form, supervisorNotes: e.target.value })}
                  placeholder="Optional float verification or shift instructions"
                  className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-xs text-gray-900"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-gray-100">
                <button type="button" onClick={() => setIsAssignOpen(false)} className="px-4 py-2 bg-gray-100 rounded-xl text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-5 py-2 bg-[#0554F4] text-white rounded-xl text-xs font-bold">
                  {saving ? 'Assigning...' : 'Assign Custody'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}