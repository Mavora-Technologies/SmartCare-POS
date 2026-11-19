'use client';

import { useState, useEffect, useCallback } from 'react';
import { apiClient } from '@/lib/apiClient';
import {
  Scale,
  Printer,
  RefreshCw,
  Receipt,
  DollarSign,
  ShieldCheck,
  Smartphone,
  CreditCard,
  Building2,
  HeartPulse,
  Plus,
  CheckCircle2,
  AlertCircle,
  Clock,
  Lock,
  X,
} from 'lucide-react';

interface ZReportShift {
  id: number;
  shiftNumber: string;
  registerName: string;
  operationalDate: string;
  cashierUserId: number | null;
  cashierName: string | null;
  openingFloat: number;
  cashSalesTotal: number;
  cashRefundsTotal: number;
  expectedCash: number;
  physicalCount: number | null;
  cashVariance: number | null;
  status: 'OPEN' | 'PENDING_APPROVAL' | 'BALANCED' | 'DISCREPANCY_APPROVED';
  varianceNotes: string | null;
  openedAt: string;
  closedAt: string | null;
  supervisorName: string | null;
  supervisorSignedAt: string | null;
  varianceVoucherSettlementId: number | null;
}

interface ZReportSummary {
  grossPosSales: number;
  settledSalesCount: number;
  totalVat: number;
  expectedDrawerCash: number;
  cashSalesTotal: number;
  cashRefundsTotal: number;
  totalOpeningFloat: number;
  reconciledVaultCash: number;
  netCashDrift: number;
  totalClearedAcrossChannels: number;
  closedShiftsCount: number;
  openShiftsCount: number;
  pendingApprovalCount: number;
  totalShiftsCount: number;
}

interface ZReportChannels {
  cash: { amount: number; count: number };
  mpesa: { amount: number; count: number; verifiedCallbacks: number };
  card: { amount: number; count: number };
  insurance: { amount: number; count: number };
  bank: { amount: number; count: number };
}

function getTodayDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function ZReportReconciliationPage() {
  const [operationalDate, setOperationalDate] = useState<string>(getTodayDateString);
  const [summary, setSummary] = useState<ZReportSummary>({
    grossPosSales: 0,
    settledSalesCount: 0,
    totalVat: 0,
    expectedDrawerCash: 0,
    cashSalesTotal: 0,
    cashRefundsTotal: 0,
    totalOpeningFloat: 0,
    reconciledVaultCash: 0,
    netCashDrift: 0,
    totalClearedAcrossChannels: 0,
    closedShiftsCount: 0,
    openShiftsCount: 0,
    pendingApprovalCount: 0,
    totalShiftsCount: 0,
  });
  const [channels, setChannels] = useState<ZReportChannels>({
    cash: { amount: 0, count: 0 },
    mpesa: { amount: 0, count: 0, verifiedCallbacks: 0 },
    card: { amount: 0, count: 0 },
    insurance: { amount: 0, count: 0 },
    bank: { amount: 0, count: 0 },
  });
  const [shifts, setShifts] = useState<ZReportShift[]>([]);

  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'ALL' | 'BALANCED' | 'DISCREPANCIES' | 'PENDING'>('ALL');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Open Shift Modal State
  const [isOpenShiftModal, setIsOpenShiftModal] = useState(false);
  const [registerName, setRegisterName] = useState('Main Dispensary Till 1');
  const [openingFloat, setOpeningFloat] = useState('0');
  const [cashierName, setCashierName] = useState('');
  const [openingBusy, setOpeningBusy] = useState(false);

  // Close & Count Shift Modal State
  const [closingShift, setClosingShift] = useState<ZReportShift | null>(null);
  const [physicalCountInput, setPhysicalCountInput] = useState('');
  const [varianceNotesInput, setVarianceNotesInput] = useState('');
  const [closingBusy, setClosingBusy] = useState(false);

  // Supervisor Dual-Custody Approval Modal State
  const [approvingShift, setApprovingShift] = useState<ZReportShift | null>(null);
  const [supervisorNotes, setSupervisorNotes] = useState('');
  const [approvingBusy, setApprovingBusy] = useState(false);

  const fetchZReport = useCallback(async (targetDate: string) => {
    try {
      setLoading(true);
      const data = await apiClient(`/api/payments/z-report?date=${encodeURIComponent(targetDate)}`);
      if (data) {
        if (data.summary) setSummary(data.summary);
        if (data.channels) setChannels(data.channels);
        setShifts(Array.isArray(data.shifts) ? data.shifts : []);
      }
    } catch (error) {
      console.error('Failed to sync Z-Report data:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchZReport(operationalDate);
  }, [operationalDate, fetchZReport]);

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setOpeningBusy(true);
      setFeedback(null);
      const res = await apiClient('/api/payments/z-report/shifts/open', {
        method: 'POST',
        body: JSON.stringify({
          registerName: registerName.trim(),
          openingFloat: Number(openingFloat || 0),
          operationalDate,
          cashierName: cashierName.trim() || undefined,
        }),
      });
      setIsOpenShiftModal(false);
      setOpeningFloat('0');
      setCashierName('');
      setFeedback({ type: 'success', text: res?.message || 'Dispensary till shift opened.' });
      await fetchZReport(operationalDate);
    } catch (err: any) {
      alert(err.message || 'Failed to open cash shift.');
    } finally {
      setOpeningBusy(false);
    }
  };

  const openCloseShiftModal = (shift: ZReportShift) => {
    setClosingShift(shift);
    setPhysicalCountInput(String(shift.expectedCash ?? 0));
    setVarianceNotesInput('');
  };

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!closingShift) return;
    try {
      setClosingBusy(true);
      setFeedback(null);
      const res = await apiClient(`/api/payments/z-report/shifts/${closingShift.id}/close`, {
        method: 'POST',
        body: JSON.stringify({
          physicalCount: Number(physicalCountInput),
          varianceNotes: varianceNotesInput.trim() || null,
        }),
      });
      setClosingShift(null);
      setFeedback({
        type: 'success',
        text: res?.message || 'Shift closed and queued for supervisor sign-off.',
      });
      await fetchZReport(operationalDate);
    } catch (err: any) {
      alert(err.message || 'Failed to close till shift.');
    } finally {
      setClosingBusy(false);
    }
  };

  const handleApproveShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approvingShift) return;
    try {
      setApprovingBusy(true);
      setFeedback(null);
      const res = await apiClient(`/api/payments/z-report/shifts/${approvingShift.id}/approve`, {
        method: 'POST',
        body: JSON.stringify({
          supervisorNotes: supervisorNotes.trim() || null,
        }),
      });
      setApprovingShift(null);
      setSupervisorNotes('');
      setFeedback({
        type: 'success',
        text: res?.message || 'Shift signed off and synced with Treasury Settlements.',
      });
      await fetchZReport(operationalDate);
    } catch (err: any) {
      alert(err.message || 'Failed to approve shift.');
    } finally {
      setApprovingBusy(false);
    }
  };

  const filteredShifts = shifts.filter((s) => {
    if (activeTab === 'BALANCED') return s.status === 'BALANCED';
    if (activeTab === 'DISCREPANCIES') {
      return (
        s.status === 'DISCREPANCY_APPROVED' ||
        (s.cashVariance !== null && Math.abs(s.cashVariance) >= 0.01)
      );
    }
    if (activeTab === 'PENDING') return s.status === 'OPEN' || s.status === 'PENDING_APPROVAL';
    return true;
  });

  const formatKES = (val: number) =>
    `KES ${Number(val || 0).toLocaleString('en-KE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const formatSignedKES = (val: number) => {
    const n = Number(val || 0);
    const prefix = n > 0 ? '+' : n < 0 ? '-' : '';
    return `${prefix}KES ${Math.abs(n).toLocaleString('en-KE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const renderAuditStatusBadge = (shift: ZReportShift) => {
    if (shift.status === 'BALANCED') {
      return (
        <span className="px-2.5 py-1 inline-flex items-center gap-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
          <CheckCircle2 className="w-3 h-3" /> BALANCED
        </span>
      );
    }
    if (shift.status === 'DISCREPANCY_APPROVED') {
      return (
        <span className="px-2.5 py-1 inline-flex items-center gap-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
          <ShieldCheck className="w-3 h-3" /> VARIANCE POSTED
        </span>
      );
    }
    if (shift.status === 'PENDING_APPROVAL') {
      return (
        <span className="px-2.5 py-1 inline-flex items-center gap-1 rounded-full text-[10px] font-bold bg-blue-50 text-[#0554F4] border border-blue-200 whitespace-nowrap">
          <Lock className="w-3 h-3" /> AWAITING SIGN-OFF
        </span>
      );
    }
    return (
      <span className="px-2.5 py-1 inline-flex items-center gap-1 rounded-full text-[10px] font-bold bg-gray-100 text-gray-700 border border-gray-200 whitespace-nowrap">
        <Clock className="w-3 h-3" /> OPEN SESSION
      </span>
    );
  };

  const liveClosingVariance =
    closingShift && physicalCountInput !== ''
      ? Number((Number(physicalCountInput) - closingShift.expectedCash).toFixed(2))
      : 0;

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <p className="text-[11px] font-bold text-gray-400 tracking-wide mb-1">
            Enterprise Control <span className="mx-1">&rsaquo;</span> Cash Management{' '}
            <span className="mx-1">&rsaquo;</span>{' '}
            <span className="text-[#041F56]">Z-Report &amp; Treasury Reconciliation</span>
          </p>
          <div className="flex items-center gap-2.5">
            <Scale className="w-6 h-6 text-[#0554F4] shrink-0" />
            <h1 className="text-2xl sm:text-3xl font-black text-[#041F56] tracking-tight">
              End-of-Day Z-Report &amp; Multi-Tender Reconciliation
            </h1>
          </div>
          <p className="text-[#176E84] text-xs sm:text-sm mt-1">
            Dual-custody pharmacy audit matching dispensary till floats, live POS cash sales, M-Pesa Daraja clearing, SHA/insurance tenders, and GL variance vouchers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full xl:w-auto print:hidden">
          <input
            type="date"
            value={operationalDate}
            onChange={(e) => setOperationalDate(e.target.value)}
            className="px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-mono font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
          />

          <button
            type="button"
            onClick={() => setIsOpenShiftModal(true)}
            className="px-4 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 transition-all inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Open Till Shift
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2.5 bg-[#041F56] hover:bg-slate-900 text-white rounded-xl text-xs font-bold shadow-sm transition-all inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Printer className="w-4 h-4" /> Print Z-Report
          </button>

          <button
            type="button"
            onClick={() => fetchZReport(operationalDate)}
            title="Refresh Z-Report telemetry"
            className="p-2.5 bg-white hover:bg-gray-50 text-gray-600 border border-gray-200 rounded-xl transition-all"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-xs font-bold print:hidden ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 w-full">
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              GROSS POS SALES
            </span>
            <h2 className="text-2xl font-black text-[#041F56] tracking-tight font-mono mt-2">
              {formatKES(summary.grossPosSales)}
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">
              {summary.settledSalesCount} Settled Sales &bull; VAT {formatKES(summary.totalVat)}
            </p>
          </div>
          <div className="p-3 bg-blue-50 text-[#0554F4] rounded-2xl shrink-0">
            <Receipt className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              EXPECTED DRAWER CASH
            </span>
            <h2 className="text-2xl font-black text-[#0554F4] tracking-tight font-mono mt-2">
              {formatKES(summary.expectedDrawerCash)}
            </h2>
            <p className="text-[11px] font-bold text-emerald-600 mt-1">
              +{formatKES(summary.cashSalesTotal)} Cash Sales
              {summary.cashRefundsTotal > 0 ? ` • -${formatKES(summary.cashRefundsTotal)} Refunds` : ''}
            </p>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl shrink-0">
            <DollarSign className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              RECONCILED VAULT CASH
            </span>
            <h2 className="text-2xl font-black text-emerald-600 tracking-tight font-mono mt-2">
              {formatKES(summary.reconciledVaultCash)}
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">
              {summary.closedShiftsCount} Closed Shifts &bull; {summary.openShiftsCount} Open
              {summary.pendingApprovalCount > 0 ? ` • ${summary.pendingApprovalCount} Awaiting Sign-Off` : ''}
            </p>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl shrink-0">
            <Scale className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              NET CASH DRIFT
            </span>
            <h2
              className={`text-2xl font-black tracking-tight font-mono mt-2 ${
                Math.abs(summary.netCashDrift) < 0.01
                  ? 'text-[#041F56]'
                  : summary.netCashDrift > 0
                    ? 'text-emerald-600'
                    : 'text-rose-600'
              }`}
            >
              {formatSignedKES(summary.netCashDrift)}
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">Over / (Short) Balance</p>
          </div>
          <div className="p-3 bg-purple-50 text-purple-600 rounded-2xl shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Settlement Channel Breakdown & Clearing Audit Card */}
      <div className="bg-white p-6 sm:p-7 rounded-3xl shadow-sm border border-gray-100 space-y-5 w-full">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <h2 className="text-xs font-black text-[#041F56] uppercase tracking-wider">
              SETTLEMENT CHANNEL BREAKDOWN &amp; CLEARING AUDIT
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Audit for operational date{' '}
              <span className="font-mono font-bold text-[#041F56]">{operationalDate}</span> &bull;
              Total Cleared:{' '}
              <span className="font-mono font-bold text-emerald-600">
                {formatKES(summary.totalClearedAcrossChannels)}
              </span>
            </p>
          </div>

          <span className="px-3.5 py-1.5 bg-[#F5F8FE] border border-blue-100 rounded-xl text-[11px] font-mono font-bold text-[#0554F4] whitespace-nowrap">
            {summary.closedShiftsCount} Closed Shifts &bull; {summary.openShiftsCount} Open
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
          {/* Physical Till Cash */}
          <div className="p-4 rounded-2xl border border-gray-100 bg-gray-50/40 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#041F56]">
              <DollarSign className="w-3.5 h-3.5 text-[#0554F4]" />
              <span>Physical Till Cash</span>
            </div>
            <p className="text-lg font-black font-mono text-[#041F56]">
              {formatKES(channels.cash.amount)}
            </p>
            <p className="text-[11px] font-mono text-gray-400">
              Expected Drawer: {formatKES(summary.expectedDrawerCash)}
            </p>
          </div>

          {/* M-Pesa C2B & STK */}
          <div className="p-4 rounded-2xl border border-gray-100 bg-gray-50/40 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#041F56]">
              <Smartphone className="w-3.5 h-3.5 text-emerald-600" />
              <span>M-Pesa C2B &amp; STK</span>
            </div>
            <p className="text-lg font-black font-mono text-emerald-600">
              {formatKES(channels.mpesa.amount)}
            </p>
            <p className="text-[11px] font-mono text-gray-400">
              {channels.mpesa.verifiedCallbacks} Verified Callbacks &bull; {channels.mpesa.count} Txns
            </p>
          </div>

          {/* Card Terminal (PDQ) */}
          <div className="p-4 rounded-2xl border border-gray-100 bg-gray-50/40 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#041F56]">
              <CreditCard className="w-3.5 h-3.5 text-purple-600" />
              <span>Card Terminal (PDQ)</span>
            </div>
            <p className="text-lg font-black font-mono text-purple-700">
              {formatKES(channels.card.amount)}
            </p>
            <p className="text-[11px] font-mono text-gray-400">
              {channels.card.count} Merchant Clearing Slips
            </p>
          </div>

          {/* Insurance & SHA Claims */}
          <div className="p-4 rounded-2xl border border-gray-100 bg-gray-50/40 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#041F56]">
              <HeartPulse className="w-3.5 h-3.5 text-[#176E84]" />
              <span>Insurance &amp; SHA Claims</span>
            </div>
            <p className="text-lg font-black font-mono text-[#176E84]">
              {formatKES(channels.insurance.amount)}
            </p>
            <p className="text-[11px] font-mono text-gray-400">
              {channels.insurance.count} Payer Settlements
            </p>
          </div>

          {/* Bank Wire / Direct EFT */}
          <div className="p-4 rounded-2xl border border-gray-100 bg-gray-50/40 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#041F56]">
              <Building2 className="w-3.5 h-3.5 text-blue-600" />
              <span>Bank Wire / Direct EFT</span>
            </div>
            <p className="text-lg font-black font-mono text-[#041F56]">
              {formatKES(channels.bank.amount)}
            </p>
            <p className="text-[11px] font-mono text-gray-400">
              {channels.bank.count} Corporate Transfers
            </p>
          </div>
        </div>
      </div>

      {/* Till Shifts Audit Table Card */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div className="inline-flex flex-wrap items-center gap-1 bg-gray-100/80 p-1 rounded-xl border border-gray-200/70 print:hidden">
            {[
              { key: 'ALL', label: 'All Tills' },
              { key: 'BALANCED', label: 'Balanced' },
              { key: 'DISCREPANCIES', label: 'Discrepancies' },
              { key: 'PENDING', label: 'Pending Close' },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key as any)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                  activeTab === tab.key
                    ? 'bg-white text-[#041F56] shadow-sm'
                    : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <span className="text-xs font-mono font-bold text-gray-400 whitespace-nowrap">
            {filteredShifts.length} Drawer Records Audited
          </span>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[1180px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/70">
              <tr>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  TILL SHIFT &amp; REGISTER
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  CASHIER CUSTODIAN
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  FLOAT + SALES
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  EXPECTED DRAWER
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  PHYSICAL COUNT
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  CASH VARIANCE
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  AUDIT CLEARANCE
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  SUPERVISOR SIGN-OFF
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap print:hidden">
                  ACTION
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs font-medium">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-6 py-16 text-center text-gray-400 animate-pulse">
                    Auditing pharmacy till shifts and tender ledgers...
                  </td>
                </tr>
              ) : filteredShifts.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-6 py-16 text-center">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <Scale className="w-8 h-8 text-gray-300" />
                      <p className="text-sm font-black text-[#041F56]">
                        No Reconciliation Shifts Found
                      </p>
                      <p className="text-xs text-gray-400">
                        No drawer sessions match the selected date ({operationalDate}) and status filters.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredShifts.map((shift) => (
                  <tr key={shift.id} className="hover:bg-gray-50/60 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <p className="font-mono font-bold text-[#041F56]">{shift.shiftNumber}</p>
                      <p className="text-[11px] text-gray-500">{shift.registerName}</p>
                    </td>

                    <td className="px-6 py-4 whitespace-nowrap">
                      <p className="font-bold text-gray-800">{shift.cashierName || '—'}</p>
                      <p className="text-[10px] text-gray-400 font-mono">
                        Opened {new Date(shift.openedAt).toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </td>

                    <td className="px-6 py-4 whitespace-nowrap font-mono text-[11px]">
                      <p className="text-gray-700">Float: {formatKES(shift.openingFloat)}</p>
                      <p className="text-emerald-600">
                        Sales: +{formatKES(shift.cashSalesTotal)}
                        {shift.cashRefundsTotal > 0 ? ` / -${formatKES(shift.cashRefundsTotal)}` : ''}
                      </p>
                    </td>

                    <td className="px-6 py-4 text-right font-mono font-black text-[#041F56] whitespace-nowrap">
                      {formatKES(shift.expectedCash)}
                    </td>

                    <td className="px-6 py-4 text-right font-mono font-bold text-gray-800 whitespace-nowrap">
                      {shift.physicalCount !== null ? formatKES(shift.physicalCount) : '—'}
                    </td>

                    <td
                      className={`px-6 py-4 text-right font-mono font-black whitespace-nowrap ${
                        shift.cashVariance === null
                          ? 'text-gray-400'
                          : Math.abs(shift.cashVariance) < 0.01
                            ? 'text-emerald-600'
                            : shift.cashVariance > 0
                              ? 'text-blue-600'
                              : 'text-rose-600'
                      }`}
                    >
                      {shift.cashVariance !== null ? formatSignedKES(shift.cashVariance) : '—'}
                    </td>

                    <td className="px-6 py-4 whitespace-nowrap">
                      {renderAuditStatusBadge(shift)}
                    </td>

                    <td className="px-6 py-4 whitespace-nowrap">
                      {shift.supervisorName ? (
                        <div>
                          <p className="font-bold text-gray-800">{shift.supervisorName}</p>
                          <p className="text-[10px] text-gray-400 font-mono">
                            {shift.supervisorSignedAt
                              ? new Date(shift.supervisorSignedAt).toLocaleTimeString('en-KE', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                              : ''}
                          </p>
                        </div>
                      ) : (
                        <span className="text-gray-400 italic">Pending Custody</span>
                      )}
                    </td>

                    <td className="px-6 py-4 text-right whitespace-nowrap print:hidden">
                      {shift.status === 'OPEN' && (
                        <button
                          type="button"
                          onClick={() => openCloseShiftModal(shift)}
                          className="px-3.5 py-1.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold transition-all"
                        >
                          Count &amp; Close
                        </button>
                      )}
                      {shift.status === 'PENDING_APPROVAL' && (
                        <button
                          type="button"
                          onClick={() => {
                            setApprovingShift(shift);
                            setSupervisorNotes('');
                          }}
                          className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold transition-all"
                        >
                          Supervisor Sign-Off
                        </button>
                      )}
                      {(shift.status === 'BALANCED' || shift.status === 'DISCREPANCY_APPROVED') && (
                        <span className="text-[11px] font-bold text-emerald-700 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Cleared
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* OPEN TILL SHIFT MODAL */}
      {isOpenShiftModal && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-black text-[#041F56]">Open Dispensary Till Shift</h2>
                <p className="text-xs text-[#176E84] mt-0.5">
                  Record opening cash float for operational date {operationalDate}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpenShiftModal(false)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleOpenShift} className="space-y-4">
              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Register / Dispensary Till Name *
                </label>
                <input
                  required
                  type="text"
                  value={registerName}
                  onChange={(e) => setRegisterName(e.target.value)}
                  placeholder="e.g. Main Dispensary Till 1"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Opening Cash Float (KES) *
                </label>
                <input
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  value={openingFloat}
                  onChange={(e) => setOpeningFloat(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold font-mono text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Cashier / Dispenser Custodian (Optional)
                </label>
                <input
                  type="text"
                  value={cashierName}
                  onChange={(e) => setCashierName(e.target.value)}
                  placeholder="Defaults to currently signed-in user"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsOpenShiftModal(false)}
                  className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={openingBusy}
                  className="px-5 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md disabled:opacity-50"
                >
                  {openingBusy ? 'Opening...' : 'Start Shift Session'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* COUNT & CLOSE SHIFT MODAL */}
      {closingShift && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-black text-[#041F56]">
                  Count &amp; Close {closingShift.shiftNumber}
                </h2>
                <p className="text-xs text-[#176E84] mt-0.5">{closingShift.registerName}</p>
              </div>
              <button
                type="button"
                onClick={() => setClosingShift(null)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCloseShift} className="space-y-4">
              <div className="p-4 bg-[#F5F8FE] border border-blue-100 rounded-2xl space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-gray-600">Opening Float</span>
                  <span className="font-mono font-bold">{formatKES(closingShift.openingFloat)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">POS Cash Sales</span>
                  <span className="font-mono font-bold text-emerald-600">
                    +{formatKES(closingShift.cashSalesTotal)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Cash Refunds</span>
                  <span className="font-mono font-bold text-rose-600">
                    -{formatKES(closingShift.cashRefundsTotal)}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-blue-200 font-black text-[#041F56]">
                  <span>Expected Drawer Cash</span>
                  <span className="font-mono">{formatKES(closingShift.expectedCash)}</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Actual Physical Cash Count (KES) *
                </label>
                <input
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  value={physicalCountInput}
                  onChange={(e) => setPhysicalCountInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-bold font-mono text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              {physicalCountInput !== '' && (
                <div
                  className={`p-3 rounded-xl border text-xs font-bold flex justify-between ${
                    Math.abs(liveClosingVariance) < 0.01
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  <span>Projected Variance</span>
                  <span className="font-mono">{formatSignedKES(liveClosingVariance)}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Handover / Variance Explanation{' '}
                  {Math.abs(liveClosingVariance) >= 0.01 ? '*' : '(Optional)'}
                </label>
                <input
                  required={Math.abs(liveClosingVariance) >= 0.01}
                  minLength={Math.abs(liveClosingVariance) >= 0.01 ? 5 : undefined}
                  type="text"
                  value={varianceNotesInput}
                  onChange={(e) => setVarianceNotesInput(e.target.value)}
                  placeholder="Explain any overage, shortage, or petty cash slip"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setClosingShift(null)}
                  className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={closingBusy}
                  className="px-5 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md disabled:opacity-50"
                >
                  {closingBusy ? 'Submitting...' : 'Submit Count for Sign-Off'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SUPERVISOR DUAL-CUSTODY SIGN-OFF MODAL */}
      {approvingShift && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4 print:hidden">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-black text-[#041F56]">
                  Supervisor Dual-Custody Sign-Off
                </h2>
                <p className="text-xs text-[#176E84] mt-0.5">
                  {approvingShift.shiftNumber} &bull; {approvingShift.registerName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setApprovingShift(null)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleApproveShift} className="space-y-4">
              <div className="p-4 bg-gray-50 border border-gray-200 rounded-2xl space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-gray-500">Expected Drawer Cash</span>
                  <span className="font-mono font-bold">{formatKES(approvingShift.expectedCash)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Counted Physical Cash</span>
                  <span className="font-mono font-bold">
                    {formatKES(approvingShift.physicalCount || 0)}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-gray-200 font-black">
                  <span>Cash Variance</span>
                  <span
                    className={`font-mono ${
                      Math.abs(approvingShift.cashVariance || 0) < 0.01
                        ? 'text-emerald-600'
                        : 'text-rose-600'
                    }`}
                  >
                    {formatSignedKES(approvingShift.cashVariance || 0)}
                  </span>
                </div>
                {approvingShift.varianceNotes && (
                  <p className="text-[11px] text-gray-600 pt-1 border-t border-gray-200">
                    <strong>Cashier Note:</strong> {approvingShift.varianceNotes}
                  </p>
                )}
              </div>

              <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] text-emerald-900">
                Signing off will automatically clear this shift&apos;s cash POS sales in{' '}
                <strong>Treasury Settlements</strong>
                {Math.abs(approvingShift.cashVariance || 0) >= 0.01
                  ? ' and post a reconciled GL variance voucher.'
                  : '.'}
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Supervisor Verification Remarks
                </label>
                <input
                  type="text"
                  value={supervisorNotes}
                  onChange={(e) => setSupervisorNotes(e.target.value)}
                  placeholder="e.g. Vault deposit verified and sealed in safe bag"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setApprovingShift(null)}
                  className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={approvingBusy}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md disabled:opacity-50"
                >
                  {approvingBusy ? 'Signing Off...' : 'Approve & Sync to Treasury'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}