'use client';

import { useState, useEffect, useCallback, JSX } from 'react';
import { apiClient } from '@/lib/apiClient';
import {
  Wallet,
  Lock,
  DollarSign,
  Link2,
  AlertTriangle,
  Plus,
  RefreshCw,
  ArrowDownLeft,
  CheckCircle2,
  Search,
  X,
} from 'lucide-react';

export default function CashierTillShiftsPage(): JSX.Element {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'ALL' | 'OPEN' | 'CLOSED'>('ALL');
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const [isOpenModal, setIsOpenModal] = useState(false);
  const [openForm, setOpenForm] = useState({
    terminalId: '',
    cashierUserId: '',
    openingFloat: '5000',
  });

  const [actionTarget, setActionTarget] = useState<{ mode: 'DROP' | 'CLOSE'; shift: any } | null>(null);
  const [amountVal, setAmountVal] = useState('');
  const [noteVal, setNoteVal] = useState('');
  const [busy, setBusy] = useState(false);

  const loadShifts = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiClient('/api/payments/till-registers');
      if (res) {
        setData(res);
        setOpenForm((prev) => ({
          ...prev,
          terminalId: prev.terminalId || (res.terminals?.[0] ? String(res.terminals[0].id) : ''),
          cashierUserId: prev.cashierUserId || (res.staff?.[0] ? String(res.staff[0].id) : ''),
        }));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadShifts();
  }, [loadShifts]);

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusy(true);
      const res = await apiClient('/api/payments/till-registers/open', {
        method: 'POST',
        body: JSON.stringify({
          terminalId: openForm.terminalId ? Number(openForm.terminalId) : null,
          cashierUserId: openForm.cashierUserId ? Number(openForm.cashierUserId) : null,
          openingFloat: Number(openForm.openingFloat || 0),
        }),
      });
      setIsOpenModal(false);
      setFeedback(res?.message || 'Opened cashier shift.');
      await loadShifts();
    } catch (err: any) {
      alert(err.message || 'Failed to open shift.');
    } finally {
      setBusy(false);
    }
  };

  const handleAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionTarget) return;
    try {
      setBusy(true);
      if (actionTarget.mode === 'DROP') {
        const res = await apiClient('/api/payments/till-registers/safe-drop', {
          method: 'POST',
          body: JSON.stringify({
            shiftId: actionTarget.shift.id,
            amount: Number(amountVal),
            dropType: 'SAFE_DROP_PAYOUT',
            note: noteVal.trim() || null,
          }),
        });
        setFeedback(res?.message || 'Safe drop logged.');
      } else {
        const res = await apiClient('/api/payments/till-registers/close', {
          method: 'POST',
          body: JSON.stringify({
            shiftId: actionTarget.shift.id,
            physicalCount: Number(amountVal),
            notes: noteVal.trim() || null,
          }),
        });
        setFeedback(res?.message || 'Shift closed.');
      }
      setActionTarget(null);
      setAmountVal('');
      setNoteVal('');
      await loadShifts();
    } catch (err: any) {
      alert(err.message || 'Operation failed.');
    } finally {
      setBusy(false);
    }
  };

  const kpis = data?.shiftKpis || {
    activeSessionsCount: 0,
    reconciledCash: 0,
    netDriftVariance: 0,
    auditedBreachesCount: 0,
    totalRecordedShifts: 0,
  };
  const activeSession = data?.myActiveSession || null;
  const shifts: any[] = data?.shifts || [];
  const terminals: any[] = data?.terminals || [];
  const staff: any[] = data?.staff || [];

  const filteredShifts = shifts.filter((s) => {
    if (tab === 'OPEN' && s.status !== 'OPEN') return false;
    if (tab === 'CLOSED' && s.status === 'OPEN') return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      s.cashierName.toLowerCase().includes(q) ||
      s.registerName.toLowerCase().includes(q) ||
      s.shiftNumber.toLowerCase().includes(q)
    );
  });

  const formatKES = (n: number) =>
    `KES ${Number(n || 0).toLocaleString('en-KE', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    })}`;

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100">
        <div>
          <p className="text-[11px] font-bold text-gray-400 mb-1">
            Enterprise Control &rsaquo; <span className="text-[#041F56]">Treasury &amp; Workforce Custody</span>
          </p>
          <div className="flex items-center gap-2.5">
            <Wallet className="w-6 h-6 text-[#0554F4]" />
            <h1 className="text-2xl sm:text-3xl font-black text-[#041F56] tracking-tight">
              Cashier Shift &amp; Drawer Settlement Cockpit
            </h1>
          </div>
          <p className="text-[#176E84] text-xs sm:text-sm mt-1">
            Multi-cashier pharmacy POS custody, drawer allocation, mid-shift safe drops, and Z-report closeouts.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsOpenModal(true)}
            className="px-5 py-3 bg-[#0554F4] hover:bg-blue-700 text-white rounded-2xl text-xs font-bold shadow-md inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Open Cashier Shift
          </button>
          <button
            type="button"
            onClick={loadShifts}
            className="p-3 bg-white hover:bg-gray-50 text-gray-600 border border-gray-200 rounded-2xl"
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

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black text-gray-400 uppercase">ACTIVE SESSIONS</span>
            <h2 className="text-2xl font-black text-[#041F56] font-mono mt-1.5">
              {kpis.activeSessionsCount}
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">Concurrent Open Shifts</p>
          </div>
          <div className="p-3 bg-blue-50 text-[#0554F4] rounded-2xl">
            <Lock className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black text-gray-400 uppercase">RECONCILED CASH</span>
            <h2 className="text-2xl font-black text-emerald-600 font-mono mt-1.5">
              {formatKES(kpis.reconciledCash)}
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">Closed &amp; Counted Tills</p>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl">
            <DollarSign className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black text-gray-400 uppercase">NET DRIFT VARIANCE</span>
            <h2
              className={`text-2xl font-black font-mono mt-1.5 ${
                kpis.netDriftVariance < 0 ? 'text-rose-600' : 'text-[#041F56]'
              }`}
            >
              {formatKES(kpis.netDriftVariance)}
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">Cumulative Over / Short</p>
          </div>
          <div className="p-3 bg-purple-50 text-purple-600 rounded-2xl">
            <Link2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black text-gray-400 uppercase">AUDITED BREACHES</span>
            <h2 className="text-2xl font-black text-rose-600 font-mono mt-1.5">
              {kpis.auditedBreachesCount}
            </h2>
            <p className="text-[11px] font-bold text-rose-500 mt-1">&gt; KES 50 Tolerance</p>
          </div>
          <div className="p-3 bg-rose-50 text-rose-600 rounded-2xl">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Active Session Banner */}
      {activeSession && (
        <div className="bg-white p-6 rounded-3xl shadow-sm border-2 border-blue-200 flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-0.5 rounded-md bg-blue-50 text-[#0554F4] font-black uppercase text-[10px]">
                &bull; ACTIVE SESSION
              </span>
              <span className="font-mono font-bold text-gray-700">
                {activeSession.registerName}
              </span>
              <span className="text-gray-400 text-[11px]">
                Opened {activeSession.operationalDate} &bull; {activeSession.cashierName}
              </span>
            </div>
            <h2 className="text-lg font-black text-[#041F56]">
              Shift #{activeSession.shiftNumber} &bull; {activeSession.branchName}
            </h2>
            <p className="text-xs font-mono text-gray-600">
              Float: {formatKES(activeSession.openingFloat)} | Cash Sales:{' '}
              <span className="text-emerald-600 font-bold">+{formatKES(activeSession.cashSalesTotal)}</span> | Safe Drops:{' '}
              <span className="text-amber-700 font-bold">-{formatKES(activeSession.safeDropsTotal)}</span>
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
            <div className="text-left sm:text-right">
              <p className="text-[10px] font-black text-gray-400 uppercase">LIVE EXPECTED BALANCE</p>
              <p className="text-xl font-black font-mono text-[#0554F4]">
                {formatKES(activeSession.expectedCash)}
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setActionTarget({ mode: 'DROP', shift: activeSession });
                  setAmountVal('');
                  setNoteVal('');
                }}
                className="px-4 py-2.5 bg-white hover:bg-gray-50 text-[#041F56] border border-gray-200 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <ArrowDownLeft className="w-3.5 h-3.5 text-amber-600" /> Safe Drop / Payout
              </button>
              <button
                type="button"
                onClick={() => {
                  setActionTarget({ mode: 'CLOSE', shift: activeSession });
                  setAmountVal(String(activeSession.expectedCash));
                  setNoteVal('');
                }}
                className="px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Reconcile &amp; Close Shift
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filter Tabs + Search + Shift Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-gray-100 flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { k: 'ALL', label: 'All Shifts' },
                { k: 'OPEN', label: 'In Service (Open)' },
                { k: 'CLOSED', label: 'Reconciled (Closed)' },
              ] as const
            ).map((t) => (
              <button
                key={t.k}
                type="button"
                onClick={() => setTab(t.k)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                  tab === t.k ? 'bg-[#041F56] text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search cashier..."
                className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-xs text-gray-900"
              />
            </div>
            <span className="text-xs font-mono text-gray-400 whitespace-nowrap">
              {shifts.length} Recorded Shifts
            </span>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[1080px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/70">
              <tr>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">SHIFT ID</th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">CASHIER CUSTODIAN</th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">BRANCH &amp; TILL</th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase text-right">OPENING FLOAT</th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase text-right">POS SALES SO FAR</th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase text-right">EXPECTED CASH</th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase text-right">COUNTED CASH</th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase text-right">VARIANCE</th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">AUDIT STATUS</th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase text-right">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs font-medium">
              {filteredShifts.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-6 py-14 text-center text-gray-400">
                    No cashier shift sessions recorded yet.
                  </td>
                </tr>
              ) : (
                filteredShifts.map((s) => {
                  const isOpen = s.status === 'OPEN';
                  return (
                    <tr key={s.id} className="hover:bg-gray-50/60">
                      <td className="px-6 py-4 font-mono font-bold text-[#041F56]">#{s.shiftNumber}</td>
                      <td className="px-6 py-4">
                        <p className="font-bold text-[#041F56]">{s.cashierName}</p>
                        <p className="text-[10px] font-mono text-gray-400">{s.cashierRole}</p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-semibold text-gray-800">{s.branchName}</p>
                        <p className="text-[10px] text-gray-400">{s.registerName}</p>
                      </td>
                      <td className="px-6 py-4 text-right font-mono text-gray-700">
                        {formatKES(s.openingFloat)}
                      </td>
                      <td className="px-6 py-4 text-right font-mono font-bold text-emerald-600">
                        +{formatKES(s.cashSalesTotal)}
                      </td>
                      <td className="px-6 py-4 text-right font-mono font-bold text-[#0554F4]">
                        {formatKES(s.expectedCash)}
                      </td>
                      <td className="px-6 py-4 text-right font-mono text-gray-700">
                        {s.physicalCount !== null ? formatKES(s.physicalCount) : '—'}
                      </td>
                      <td
                        className={`px-6 py-4 text-right font-mono font-bold ${
                          s.cashVariance !== null && s.cashVariance < 0
                            ? 'text-rose-600'
                            : 'text-gray-600'
                        }`}
                      >
                        {s.cashVariance !== null ? formatKES(s.cashVariance) : 'Pending'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase border ${
                            isOpen
                              ? 'bg-blue-50 text-[#0554F4] border-blue-200'
                              : s.status === 'DISCREPANCY'
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {isOpen ? 'ACTIVE (OPEN)' : s.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right whitespace-nowrap">
                        {isOpen ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setActionTarget({ mode: 'DROP', shift: s });
                                setAmountVal('');
                                setNoteVal('');
                              }}
                              className="px-2.5 py-1 bg-white hover:bg-gray-50 text-[#041F56] border border-gray-200 rounded-lg text-[11px] font-bold"
                            >
                              Drop
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setActionTarget({ mode: 'CLOSE', shift: s });
                                setAmountVal(String(s.expectedCash));
                                setNoteVal('');
                              }}
                              className="px-2.5 py-1 bg-white hover:bg-gray-50 text-[#041F56] border border-gray-200 rounded-lg text-[11px] font-bold"
                            >
                              Close
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-gray-400">Reconciled</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* OPEN CASHIER SHIFT MODAL */}
      {isOpenModal && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-4">
            <div className="flex justify-between items-start pb-3 border-b border-gray-100">
              <h2 className="text-lg font-black text-[#041F56]">Open Cashier Shift</h2>
              <button type="button" onClick={() => setIsOpenModal(false)} className="text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleOpenShift} className="space-y-3.5">
              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1">Register Terminal *</label>
                <select
                  value={openForm.terminalId}
                  onChange={(e) => setOpenForm({ ...openForm, terminalId: e.target.value })}
                  className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white"
                >
                  {terminals.map((t: any) => (
                    <option key={t.id} value={t.id}>
                      {t.registerName} ({t.terminalCode})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1">Cashier Custodian *</label>
                <select
                  value={openForm.cashierUserId}
                  onChange={(e) => setOpenForm({ ...openForm, cashierUserId: e.target.value })}
                  className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white"
                >
                  {staff.map((s: any) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName} ({s.role})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1">Opening Float (KES) *</label>
                <input
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  value={openForm.openingFloat}
                  onChange={(e) => setOpenForm({ ...openForm, openingFloat: e.target.value })}
                  className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-xs font-mono text-gray-900"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-3 border-t border-gray-100">
                <button type="button" onClick={() => setIsOpenModal(false)} className="px-4 py-2 bg-gray-100 rounded-xl text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="px-5 py-2 bg-[#0554F4] text-white rounded-xl text-xs font-bold">
                  {busy ? 'Opening...' : 'Open Shift'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DROP / CLOSE MODAL */}
      {actionTarget && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-4">
            <div className="flex justify-between items-start pb-3 border-b border-gray-100">
              <h2 className="text-lg font-black text-[#041F56]">
                {actionTarget.mode === 'DROP' ? 'Record Safe Drop / Payout' : 'Reconcile & Close Shift'}
              </h2>
              <button type="button" onClick={() => setActionTarget(null)} className="text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAction} className="space-y-3.5">
              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1">
                  {actionTarget.mode === 'DROP' ? 'Drop Amount (KES) *' : 'Counted Cash (KES) *'}
                </label>
                <input
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  value={amountVal}
                  onChange={(e) => setAmountVal(e.target.value)}
                  className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-xs font-mono font-bold text-gray-900"
                />
              </div>
              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1">Notes</label>
                <input
                  type="text"
                  value={noteVal}
                  onChange={(e) => setNoteVal(e.target.value)}
                  className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-xs text-gray-900"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-3 border-t border-gray-100">
                <button type="button" onClick={() => setActionTarget(null)} className="px-4 py-2 bg-gray-100 rounded-xl text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="px-5 py-2 bg-[#0554F4] text-white rounded-xl text-xs font-bold">
                  {busy ? 'Saving...' : 'Confirm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}