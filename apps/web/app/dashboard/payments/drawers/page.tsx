'use client';

import { useState, useEffect, useCallback, JSX } from 'react';
import Link from 'next/link';
import { apiClient } from '@/lib/apiClient';
import {
  Wallet,
  Lock,
  TrendingUp,
  DollarSign,
  Plus,
  RefreshCw,
  ArrowDownLeft,
  CheckCircle2,
  User,
  X,
  AlertCircle,
} from 'lucide-react';

export default function CashDrawerRegistersPage(): JSX.Element {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Register Terminal Modal
  const [isTermModalOpen, setIsTermModalOpen] = useState(false);
  const [termForm, setTermForm] = useState({
    branchId: '',
    terminalCode: '',
    registerName: '',
    stationZone: 'Dispensing Counter',
  });

  // Open Shift Float Modal
  const [isOpenShiftModal, setIsOpenShiftModal] = useState(false);
  const [openShiftForm, setOpenShiftForm] = useState({
    terminalId: '',
    registerName: '',
    cashierUserId: '',
    openingFloat: '5000',
  });

  // Safe Drop / Close Shift Modal
  const [actionTarget, setActionTarget] = useState<{
    mode: 'DROP' | 'CLOSE';
    shift: any;
  } | null>(null);
  const [amountInput, setAmountInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [busy, setBusy] = useState(false);

  const loadSnapshot = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await apiClient('/api/payments/till-registers');
      if (res) {
        setData(res);
        const firstBranch = res.branches?.[0]?.id ? String(res.branches[0].id) : '';
        const firstStaff = res.staff?.[0]?.id ? String(res.staff[0].id) : '';
        setTermForm((prev) => ({ ...prev, branchId: prev.branchId || firstBranch }));
        setOpenShiftForm((prev) => ({ ...prev, cashierUserId: prev.cashierUserId || firstStaff }));
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load POS cash drawer registers.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSnapshot();
  }, [loadSnapshot]);

  const handleRegisterTerminal = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusy(true);
      const res = await apiClient('/api/payments/till-registers/terminals', {
        method: 'POST',
        body: JSON.stringify({
          branchId: termForm.branchId ? Number(termForm.branchId) : null,
          terminalCode: termForm.terminalCode.trim() || null,
          registerName: termForm.registerName.trim(),
          stationZone: termForm.stationZone.trim(),
        }),
      });
      setIsTermModalOpen(false);
      setTermForm((prev) => ({ ...prev, terminalCode: '', registerName: '' }));
      setFeedback(res?.message || 'Terminal registered.');
      await loadSnapshot();
    } catch (err: any) {
      alert(err.message || 'Failed to register terminal.');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenFloat = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setBusy(true);
      const res = await apiClient('/api/payments/till-registers/open', {
        method: 'POST',
        body: JSON.stringify({
          terminalId: openShiftForm.terminalId ? Number(openShiftForm.terminalId) : null,
          registerName: openShiftForm.registerName.trim() || undefined,
          cashierUserId: openShiftForm.cashierUserId ? Number(openShiftForm.cashierUserId) : null,
          openingFloat: Number(openShiftForm.openingFloat || 0),
        }),
      });
      setIsOpenShiftModal(false);
      setFeedback(res?.message || 'Opened new shift float.');
      await loadSnapshot();
    } catch (err: any) {
      alert(err.message || 'Failed to open shift float.');
    } finally {
      setBusy(false);
    }
  };

  const handleActionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionTarget) return;
    try {
      setBusy(true);
      if (actionTarget.mode === 'DROP') {
        const res = await apiClient('/api/payments/till-registers/safe-drop', {
          method: 'POST',
          body: JSON.stringify({
            shiftId: actionTarget.shift.id,
            amount: Number(amountInput),
            dropType: 'SAFE_DROP',
            note: noteInput.trim() || null,
          }),
        });
        setFeedback(res?.message || 'Safe drop recorded.');
      } else {
        const res = await apiClient('/api/payments/till-registers/close', {
          method: 'POST',
          body: JSON.stringify({
            shiftId: actionTarget.shift.id,
            physicalCount: Number(amountInput),
            notes: noteInput.trim() || null,
          }),
        });
        setFeedback(res?.message || 'Shift reconciled & closed.');
      }
      setActionTarget(null);
      setAmountInput('');
      setNoteInput('');
      await loadSnapshot();
    } catch (err: any) {
      alert(err.message || 'Operation failed.');
    } finally {
      setBusy(false);
    }
  };

  const kpis = data?.registerKpis || {
    totalTerminalsCount: 0,
    activeSessionsCount: 0,
    livePosCashSales: 0,
    totalDrawerLiquidity: 0,
  };
  const terminals: any[] = data?.terminals || [];
  const branches: any[] = data?.branches || [];
  const staff: any[] = data?.staff || [];

  const formatKES = (n: number) =>
    `KES ${Number(n || 0).toLocaleString('en-KE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100">
        <div>
          <p className="text-[11px] font-bold text-gray-400 mb-1">
            Cash Management &amp; Treasury &rsaquo; <span className="text-[#041F56]">POS Cash Drawers</span>
          </p>
          <div className="flex items-center gap-2.5">
            <Wallet className="w-6 h-6 text-[#0554F4]" />
            <h1 className="text-2xl sm:text-3xl font-black text-[#041F56] tracking-tight">
              POS Cash Drawers &amp; Live Register Custody
            </h1>
          </div>
          <p className="text-[#176E84] text-xs sm:text-sm mt-1">
            Real-time pharmacy register liquidity tracking starting floats, live cash sales, safe drops, and assigned custodians.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setIsTermModalOpen(true)}
            className="px-4 py-2.5 bg-white hover:bg-gray-50 text-[#041F56] border border-gray-200 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4 text-[#0554F4]" /> Register Terminal
          </button>
          <button
            type="button"
            onClick={() => {
              setOpenShiftForm((prev) => ({
                ...prev,
                terminalId: terminals[0] ? String(terminals[0].id) : '',
                registerName: terminals[0]?.registerName || '',
              }));
              setIsOpenShiftModal(true);
            }}
            className="px-5 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Open New Shift Float
          </button>
          <button
            type="button"
            onClick={loadSnapshot}
            className="p-2.5 bg-white hover:bg-gray-50 text-gray-600 border border-gray-200 rounded-xl"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs font-bold text-rose-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" /> <span>{error}</span>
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

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black text-gray-400 uppercase">TOTAL TERMINALS</span>
            <h2 className="text-2xl font-black text-[#041F56] font-mono mt-1.5">
              {kpis.totalTerminalsCount} Drawers
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">Registered POS stations</p>
          </div>
          <div className="p-3 bg-blue-50 text-[#0554F4] rounded-2xl">
            <Wallet className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black text-gray-400 uppercase">ACTIVE SESSIONS</span>
            <h2 className="text-2xl font-black text-emerald-600 font-mono mt-1.5">
              {kpis.activeSessionsCount} Open
            </h2>
            <p className="text-[11px] font-bold text-emerald-600/80 mt-1">Terminals currently trading</p>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl">
            <Lock className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black text-gray-400 uppercase">LIVE POS CASH SALES</span>
            <h2 className="text-2xl font-black text-[#0554F4] font-mono mt-1.5">
              {formatKES(kpis.livePosCashSales)}
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">Collected across active shifts</p>
          </div>
          <div className="p-3 bg-indigo-50 text-indigo-600 rounded-2xl">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black text-gray-400 uppercase">TOTAL DRAWER LIQUIDITY</span>
            <h2 className="text-2xl font-black text-emerald-600 font-mono mt-1.5">
              {formatKES(kpis.totalDrawerLiquidity)}
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">Float + Cash Sales - Drops</p>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl">
            <DollarSign className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Registered POS Cash Terminals */}
      <div className="space-y-4">
        <div className="flex justify-between items-center">
          <h2 className="text-xs font-black text-[#041F56] uppercase tracking-wider">
            REGISTERED POS CASH TERMINALS &amp; LIVE BALANCES
          </h2>
          <Link
            href="/dashboard/staff/cash-drawers"
            className="text-xs font-bold text-[#0554F4] hover:underline"
          >
            Manage Staff Custodian Assignments &rarr;
          </Link>
        </div>

        {loading ? (
          <div className="bg-white p-12 rounded-3xl text-center text-xs text-gray-400 animate-pulse">
            Loading POS registers...
          </div>
        ) : terminals.length === 0 ? (
          <div className="bg-white p-12 rounded-3xl shadow-sm border border-gray-100 text-center space-y-2">
            <p className="text-sm font-black text-[#041F56]">No POS cash terminals registered yet</p>
            <p className="text-xs text-gray-500">
              Click <strong>Register Terminal</strong> above to add your pharmacy dispensing tills.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {terminals.map((t) => {
              const active = t.activeShift;
              return (
                <div
                  key={t.id}
                  className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-1">
                    <div className="flex justify-between items-center gap-2 text-[10px] font-mono text-gray-400">
                      <span>
                        {t.terminalCode} &bull; {t.branchName}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-sans font-black uppercase border ${
                          active
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-gray-100 text-gray-500 border-gray-200'
                        }`}
                      >
                        {active ? 'ACTIVE SHIFT' : 'CLOSED'}
                      </span>
                    </div>
                    <h3 className="text-base font-black text-[#041F56]">{t.registerName}</h3>
                  </div>

                  {active ? (
                    <>
                      <div className="px-3.5 py-2.5 rounded-2xl bg-gray-50/80 border border-gray-100 flex items-center justify-between text-xs">
                        <span className="text-gray-500 inline-flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-[#0554F4]" /> Active Custodian:
                        </span>
                        <span className="font-bold text-[#041F56]">
                          {active.cashierName} ({active.cashierRole})
                        </span>
                      </div>

                      <div className="p-4 rounded-2xl bg-[#F5F8FE]/70 border border-blue-100/70 space-y-2 text-xs">
                        <div className="flex justify-between">
                          <span className="text-gray-500">Starting Cash Float:</span>
                          <span className="font-mono font-bold text-[#041F56]">
                            {formatKES(active.openingFloat)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-gray-500">POS Cash Sales So Far:</span>
                          <span className="font-mono font-bold text-emerald-600">
                            +{formatKES(active.cashSalesTotal)}
                          </span>
                        </div>
                        {active.safeDropsTotal > 0 && (
                          <div className="flex justify-between">
                            <span className="text-gray-500">Safe Drops / Payouts:</span>
                            <span className="font-mono font-bold text-amber-700">
                              -{formatKES(active.safeDropsTotal)}
                            </span>
                          </div>
                        )}
                        <div className="flex justify-between pt-2 border-t border-blue-100 font-black">
                          <span className="text-[#041F56]">Total Expected in Drawer:</span>
                          <span className="font-mono text-[#0554F4]">
                            {formatKES(active.expectedCash)}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setActionTarget({ mode: 'DROP', shift: active });
                            setAmountInput('');
                            setNoteInput('');
                          }}
                          className="py-2.5 px-3 bg-white hover:bg-gray-50 text-[#041F56] border border-gray-200 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5"
                        >
                          <ArrowDownLeft className="w-3.5 h-3.5 text-amber-600" /> Safe Drop
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActionTarget({ mode: 'CLOSE', shift: active });
                            setAmountInput(String(active.expectedCash));
                            setNoteInput('');
                          }}
                          className="py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Reconcile &amp; Close
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="p-4 rounded-2xl bg-gray-50 border border-gray-100 space-y-2 text-xs">
                        <div className="flex justify-between">
                          <span className="text-gray-400">Assigned Custodian:</span>
                          <span className="italic text-gray-400">Unassigned</span>
                        </div>
                        <div className="flex justify-between font-bold">
                          <span className="text-gray-500">Current Drawer Balance:</span>
                          <span className="font-mono text-[#041F56]">{formatKES(0)}</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setOpenShiftForm((prev) => ({
                            ...prev,
                            terminalId: String(t.id),
                            registerName: t.registerName,
                          }));
                          setIsOpenShiftModal(true);
                        }}
                        className="w-full py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-sm"
                      >
                        Open Shift Float
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* REGISTER TERMINAL MODAL */}
      {isTermModalOpen && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-4">
            <div className="flex justify-between items-start pb-3 border-b border-gray-100">
              <h2 className="text-lg font-black text-[#041F56]">Register Pharmacy POS Terminal</h2>
              <button type="button" onClick={() => setIsTermModalOpen(false)} className="text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleRegisterTerminal} className="space-y-3.5">
              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1">Register / Till Name *</label>
                <input
                  required
                  type="text"
                  value={termForm.registerName}
                  onChange={(e) => setTermForm({ ...termForm, registerName: e.target.value })}
                  placeholder="e.g. Main Dispensary Till 1"
                  className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1">Terminal Code</label>
                  <input
                    type="text"
                    value={termForm.terminalCode}
                    onChange={(e) => setTermForm({ ...termForm, terminalCode: e.target.value })}
                    placeholder="PH-TERM-01"
                    className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-xs font-mono uppercase text-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1">Branch</label>
                  <select
                    value={termForm.branchId}
                    onChange={(e) => setTermForm({ ...termForm, branchId: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white"
                  >
                    {branches.map((b: any) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2.5 pt-3 border-t border-gray-100">
                <button type="button" onClick={() => setIsTermModalOpen(false)} className="px-4 py-2 bg-gray-100 rounded-xl text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="px-5 py-2 bg-[#0554F4] text-white rounded-xl text-xs font-bold">
                  {busy ? 'Saving...' : 'Save Terminal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* OPEN SHIFT FLOAT MODAL */}
      {isOpenShiftModal && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-4">
            <div className="flex justify-between items-start pb-3 border-b border-gray-100">
              <h2 className="text-lg font-black text-[#041F56]">Open New Shift Float</h2>
              <button type="button" onClick={() => setIsOpenShiftModal(false)} className="text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleOpenFloat} className="space-y-3.5">
              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1">Terminal *</label>
                <select
                  value={openShiftForm.terminalId}
                  onChange={(e) => {
                    const tid = e.target.value;
                    const found = terminals.find((t) => String(t.id) === tid);
                    setOpenShiftForm((prev) => ({
                      ...prev,
                      terminalId: tid,
                      registerName: found?.registerName || prev.registerName,
                    }));
                  }}
                  className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white"
                >
                  {terminals.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.registerName} ({t.terminalCode})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1">Custodian Staff *</label>
                <select
                  value={openShiftForm.cashierUserId}
                  onChange={(e) => setOpenShiftForm({ ...openShiftForm, cashierUserId: e.target.value })}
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
                <label className="block text-xs font-black text-[#041F56] mb-1">Starting Cash Float (KES) *</label>
                <input
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  value={openShiftForm.openingFloat}
                  onChange={(e) => setOpenShiftForm({ ...openShiftForm, openingFloat: e.target.value })}
                  className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-xs font-mono text-gray-900"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-3 border-t border-gray-100">
                <button type="button" onClick={() => setIsOpenShiftModal(false)} className="px-4 py-2 bg-gray-100 rounded-xl text-xs font-bold">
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

      {/* SAFE DROP OR RECONCILE & CLOSE MODAL */}
      {actionTarget && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-4">
            <div className="flex justify-between items-start pb-3 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-black text-[#041F56]">
                  {actionTarget.mode === 'DROP' ? 'Record Safe Drop' : 'Reconcile & Close Shift'}
                </h2>
                <p className="text-xs text-gray-500">
                  {actionTarget.shift.registerName} &bull; Shift #{actionTarget.shift.shiftNumber}
                </p>
              </div>
              <button type="button" onClick={() => setActionTarget(null)} className="text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleActionSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1">
                  {actionTarget.mode === 'DROP' ? 'Safe Drop Amount (KES) *' : 'Counted Physical Cash (KES) *'}
                </label>
                <input
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-xs font-mono font-bold text-gray-900"
                />
              </div>
              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1">Audit Note</label>
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Optional reference or variance explanation"
                  className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-xs text-gray-900"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-3 border-t border-gray-100">
                <button type="button" onClick={() => setActionTarget(null)} className="px-4 py-2 bg-gray-100 rounded-xl text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" disabled={busy} className="px-5 py-2 bg-[#0554F4] text-white rounded-xl text-xs font-bold">
                  {busy ? 'Saving...' : actionTarget.mode === 'DROP' ? 'Record Drop' : 'Close Shift'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}