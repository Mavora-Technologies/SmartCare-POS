'use client';

import { useState, useEffect, useCallback, JSX } from 'react';
import { apiClient } from '@/lib/apiClient';
import { ClipboardList, Plus, RefreshCw, CheckSquare, X } from 'lucide-react';

export default function ManagerHandoverConsolePage(): JSX.Element {
  const [kpis, setKpis] = useState({
    totalShiftLogs: 0,
    pendingSignOff: 0,
    balancedTills: 0,
    cashDiscrepancies: 0,
  });
  const [branches, setBranches] = useState<any[]>([]);
  const [handovers, setHandovers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [isOpen, setIsOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    branchId: '',
    shiftType: 'Morning Shift',
    handoverDate: new Date().toISOString().slice(0, 10),
    outgoingName: '',
    incomingName: '',
    openingFloat: '0',
    tillCashAmount: '0',
    handoverNotes: '',
    stockAlertsNote: '',
    facilityHealthNote: '',
    pendingItemsSummary: '',
    tillReconciled: true,
    rxQueueCleared: true,
    coldChainLogged: true,
    safeKeysTransferred: true,
  });

  const loadHandovers = useCallback(async () => {
    try {
      setLoading(true);
      const data = await apiClient('/api/shift-planner/handovers');
      if (data) {
        if (data.kpis) setKpis(data.kpis);
        const bList = Array.isArray(data.branches) ? data.branches : [];
        setBranches(bList);
        setHandovers(Array.isArray(data.handovers) ? data.handovers : []);
        setForm((prev) => ({
          ...prev,
          branchId: prev.branchId || (bList[0] ? String(bList[0].id) : ''),
        }));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHandovers();
  }, [loadHandovers]);

  const variance = Number(form.tillCashAmount || 0) - Number(form.openingFloat || 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await apiClient('/api/shift-planner/handovers', {
        method: 'POST',
        body: JSON.stringify({
          branchId: form.branchId ? Number(form.branchId) : null,
          shiftType: form.shiftType,
          handoverDate: form.handoverDate,
          outgoingName: form.outgoingName.trim(),
          incomingName: form.incomingName.trim() || null,
          openingFloat: Number(form.openingFloat || 0),
          tillCashAmount: Number(form.tillCashAmount || 0),
          handoverNotes: form.handoverNotes.trim(),
          stockAlertsNote: form.stockAlertsNote.trim() || null,
          facilityHealthNote: form.facilityHealthNote.trim() || null,
          pendingItemsSummary: form.pendingItemsSummary.trim() || null,
          checklist: {
            tillReconciled: form.tillReconciled,
            rxQueueCleared: form.rxQueueCleared,
            coldChainLogged: form.coldChainLogged,
            safeKeysTransferred: form.safeKeysTransferred,
          },
        }),
      });
      setIsOpen(false);
      await loadHandovers();
    } catch (err: any) {
      alert(err.message || 'Failed to submit handover.');
    } finally {
      setSaving(false);
    }
  };

  const handleSignOff = async (id: number) => {
    try {
      await apiClient(`/api/shift-planner/handovers/${id}/acknowledge`, { method: 'PATCH' });
      await loadHandovers();
    } catch (err: any) {
      alert(err.message || 'Failed to sign off handover.');
    }
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100">
        <div>
          <p className="text-[11px] font-bold text-gray-400 mb-1">
            Staff Directory &rsaquo; <span className="text-[#041F56]">Shift Handover &amp; Operations Logbook</span>
          </p>
          <div className="flex items-center gap-2.5">
            <ClipboardList className="w-6 h-6 text-[#0554F4]" />
            <h1 className="text-2xl sm:text-3xl font-black text-[#041F56] tracking-tight">
              Manager Shift Handover Console
            </h1>
          </div>
          <p className="text-[#176E84] text-xs sm:text-sm mt-1">
            Log pharmacy shift changeovers, till balances, cold-chain/stock alerts, and countersign operational transfers.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsOpen(true)}
            className="px-5 py-3 bg-[#0554F4] hover:bg-blue-700 text-white rounded-2xl text-xs font-bold shadow-md inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Submit Handover
          </button>
          <button
            type="button"
            onClick={loadHandovers}
            className="p-3 bg-white hover:bg-gray-50 text-gray-600 border border-gray-200 rounded-2xl"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black text-gray-400 uppercase">TOTAL SHIFT LOGS</span>
          <h2 className="text-2xl font-black text-[#041F56] font-mono mt-1.5">{kpis.totalShiftLogs}</h2>
        </div>
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black text-amber-600 uppercase">PENDING SIGN-OFF</span>
          <h2 className="text-2xl font-black text-amber-600 font-mono mt-1.5">{kpis.pendingSignOff}</h2>
        </div>
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black text-emerald-600 uppercase">BALANCED TILLS</span>
          <h2 className="text-2xl font-black text-emerald-600 font-mono mt-1.5">{kpis.balancedTills}</h2>
        </div>
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black text-rose-600 uppercase">CASH DISCREPANCIES</span>
          <h2 className="text-2xl font-black text-rose-600 font-mono mt-1.5">{kpis.cashDiscrepancies}</h2>
        </div>
      </div>

      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-x-auto">
        <table className="w-full min-w-[980px] divide-y divide-gray-100 text-left">
          <thead className="bg-gray-50/70">
            <tr>
              <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">DATE &amp; SHIFT</th>
              <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">BRANCH</th>
              <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">OUTGOING / INCOMING</th>
              <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">CASH FLOAT &amp; VARIANCE</th>
              <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">NOTES</th>
              <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase text-right">STATUS / ACTION</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 text-xs font-medium">
            {handovers.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-6 py-14 text-center text-gray-400">
                  No shift handover logs recorded yet.
                </td>
              </tr>
            ) : (
              handovers.map((h) => (
                <tr key={h.id} className="hover:bg-gray-50/60">
                  <td className="px-6 py-4 whitespace-nowrap">
                    <p className="font-mono font-bold text-[#041F56]">{h.handoverDate}</p>
                    <p className="text-[10px] font-bold text-[#0554F4] uppercase">{h.shiftType}</p>
                  </td>
                  <td className="px-6 py-4 text-gray-700 whitespace-nowrap">{h.branchName}</td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <p className="font-bold text-[#041F56]">{h.outgoingName}</p>
                    <p className="text-[10px] text-gray-400">To: {h.incomingName}</p>
                  </td>
                  <td className="px-6 py-4 font-mono whitespace-nowrap">
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px] font-bold mr-1.5">
                      {Math.abs(h.cashVariance) < 0.01 ? 'Balanced' : `Var: ${h.cashVariance}`}
                    </span>
                    <span className="text-gray-600">Cash: KES {Number(h.tillCashAmount).toFixed(2)}</span>
                  </td>
                  <td className="px-6 py-4 max-w-xs text-gray-600">{h.handoverNotes}</td>
                  <td className="px-6 py-4 text-right whitespace-nowrap">
                    {h.status === 'SIGNED_OFF' ? (
                      <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Signed Off
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSignOff(h.id)}
                        className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-xl text-[11px] font-bold"
                      >
                        Countersign
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {isOpen && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex justify-between items-start pb-3 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-black text-[#041F56]">Submit Shift Handover</h2>
                <p className="text-xs text-gray-500">Reconcile cash till, document alerts, and hand over tasks</p>
              </div>
              <button type="button" onClick={() => setIsOpen(false)} className="text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                  <label className="block text-xs font-black text-[#041F56] mb-1">Shift Type *</label>
                  <select
                    value={form.shiftType}
                    onChange={(e) => setForm({ ...form, shiftType: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white"
                  >
                    <option value="Morning Shift">Morning Shift</option>
                    <option value="Afternoon Shift">Afternoon Shift</option>
                    <option value="Night / Overnight Shift">Night / Overnight Shift</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1">Handover Date *</label>
                  <input
                    required
                    type="date"
                    value={form.handoverDate}
                    onChange={(e) => setForm({ ...form, handoverDate: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-mono text-gray-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1">Outgoing Staff *</label>
                  <input
                    required
                    type="text"
                    value={form.outgoingName}
                    onChange={(e) => setForm({ ...form, outgoingName: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1">Incoming Staff</label>
                  <input
                    type="text"
                    value={form.incomingName}
                    onChange={(e) => setForm({ ...form, incomingName: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900"
                  />
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200 grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-gray-500 mb-1">Opening Float (KES)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.openingFloat}
                    onChange={(e) => setForm({ ...form, openingFloat: e.target.value })}
                    className="w-full px-2.5 py-2 border border-gray-200 rounded-xl text-xs font-mono bg-white text-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-gray-500 mb-1">Counted Cash (KES)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.tillCashAmount}
                    onChange={(e) => setForm({ ...form, tillCashAmount: e.target.value })}
                    className="w-full px-2.5 py-2 border border-gray-200 rounded-xl text-xs font-mono bg-white text-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-gray-500 mb-1">Calculated Variance</label>
                  <div className="px-2.5 py-2 rounded-xl border border-gray-200 bg-white text-xs font-mono font-bold text-emerald-700">
                    {variance.toFixed(0)} {Math.abs(variance) < 0.01 ? 'BALANCED' : ''}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1">
                  Operational Incidents, Prescriptions &amp; Handover Notes *
                </label>
                <textarea
                  required
                  rows={2}
                  value={form.handoverNotes}
                  onChange={(e) => setForm({ ...form, handoverNotes: e.target.value })}
                  placeholder="Pending prescriptions, insurance claims, patient follow-ups..."
                  className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-xs text-gray-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1">
                    Stock Depletions / FEFO Watch
                  </label>
                  <input
                    type="text"
                    value={form.stockAlertsNote}
                    onChange={(e) => setForm({ ...form, stockAlertsNote: e.target.value })}
                    placeholder="Low-stock or near-expiry batches"
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs text-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1">
                    Cold-Chain &amp; Hardware Status
                  </label>
                  <input
                    type="text"
                    value={form.facilityHealthNote}
                    onChange={(e) => setForm({ ...form, facilityHealthNote: e.target.value })}
                    placeholder="Fridge temp, POS terminal, printer"
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs text-gray-900"
                  />
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-gray-50/70 border border-gray-100 space-y-2 text-xs">
                <div className="flex items-center gap-1.5 font-black text-[#041F56]">
                  <CheckSquare className="w-3.5 h-3.5 text-[#0554F4]" />
                  <span>Duty Transition Checklist</span>
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={form.tillReconciled} onChange={(e) => setForm({ ...form, tillReconciled: e.target.checked })} />
                  <span>Cash drawer float reconciled with shift report</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={form.rxQueueCleared} onChange={(e) => setForm({ ...form, rxQueueCleared: e.target.checked })} />
                  <span>Active dispensing &amp; prescription handoffs documented</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={form.coldChainLogged} onChange={(e) => setForm({ ...form, coldChainLogged: e.target.checked })} />
                  <span>Refrigerated medicine / cold-chain check verified</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={form.safeKeysTransferred} onChange={(e) => setForm({ ...form, safeKeysTransferred: e.target.checked })} />
                  <span>Safe &amp; controlled-stock keys transferred</span>
                </label>
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-gray-100">
                <button type="button" onClick={() => setIsOpen(false)} className="px-4 py-2 bg-gray-100 rounded-xl text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-5 py-2 bg-[#0554F4] text-white rounded-xl text-xs font-bold">
                  {saving ? 'Submitting...' : 'Sign & Submit Handover'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}