'use client';

import { useState, useEffect, useCallback } from 'react';
import { apiClient } from '@/lib/apiClient';
import {
  Receipt,
  Plus,
  RefreshCw,
  Clock,
  CreditCard,
  DollarSign,
  AlertCircle,
  Search,
  CheckCircle2,
  XCircle,
  Send,
  X,
  FileText,
  ShieldCheck,
  BookOpen,
  Trash2,
} from 'lucide-react';

interface GlAccount {
  id: number;
  code: string;
  name: string;
  defaultVatRate: number;
}

interface ExpenseVoucher {
  id: number;
  voucherNumber: string;
  expenseDate: string;
  claimantUserId: number | null;
  claimantName: string;
  glAccountId: number | null;
  categoryName: string;
  glAccountCode: string;
  payeeName: string;
  description: string;
  kraEtrNumber: string | null;
  subtotal: number;
  vatRate: number;
  vatAmount: number;
  totalPayable: number;
  status: 'PENDING_REVIEW' | 'APPROVED' | 'DISBURSED' | 'DECLINED';
  reviewerName: string | null;
  reviewedAt: string | null;
  reviewNotes: string | null;
  disbursementMethod: string | null;
  clearingChannel: string | null;
  paymentReference: string | null;
  disbursedAt: string | null;
  syncedSettlementId: number | null;
  settlementClearingStatus: 'POSTED_UNRECONCILED' | 'RECONCILED' | null;
  settlementReconciledAt: string | null;
  createdAt: string;
}

interface ExpenseSummary {
  pendingReviewAmount: number;
  pendingReviewCount: number;
  approvedForPayoutAmount: number;
  approvedForPayoutCount: number;
  disbursedAmount: number;
  disbursedCount: number;
  reconciledDisbursedCount: number;
  declinedCount: number;
  declinedAmount: number;
}

interface StaffOption {
  id: number;
  name: string;
  role: string;
}

function getTodayDateString() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function CorporateExpensesPage() {
  const [expenses, setExpenses] = useState<ExpenseVoucher[]>([]);
  const [glAccounts, setGlAccounts] = useState<GlAccount[]>([]);
  const [clearingChannels, setClearingChannels] = useState<string[]>([]);
  const [disbursementMethods, setDisbursementMethods] = useState<string[]>([]);
  const [staffList, setStaffList] = useState<StaffOption[]>([]);
  const [summary, setSummary] = useState<ExpenseSummary>({
    pendingReviewAmount: 0,
    pendingReviewCount: 0,
    approvedForPayoutAmount: 0,
    approvedForPayoutCount: 0,
    disbursedAmount: 0,
    disbursedCount: 0,
    reconciledDisbursedCount: 0,
    declinedCount: 0,
    declinedAmount: 0,
  });

  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'ALL' | 'PENDING_REVIEW' | 'APPROVED' | 'DISBURSED' | 'DECLINED'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Manage Tenant GL Accounts Modal State
  const [isGlModalOpen, setIsGlModalOpen] = useState(false);
  const [glCodeInput, setGlCodeInput] = useState('');
  const [glNameInput, setGlNameInput] = useState('');
  const [glVatInput, setGlVatInput] = useState('');
  const [savingGl, setSavingGl] = useState(false);

  // Create Voucher Modal State
  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [creatingNewGlInline, setCreatingNewGlInline] = useState(false);
  const [submittingNew, setSubmittingNew] = useState(false);
  const [newForm, setNewForm] = useState({
    expenseDate: getTodayDateString(),
    claimantUserId: '',
    claimantName: '',
    glAccountId: '',
    newGlCode: '',
    newCategoryName: '',
    payeeName: '',
    description: '',
    kraEtrNumber: '',
    subtotal: '',
    vatRate: '',
  });

  // Review (Approve / Decline) Modal State
  const [reviewingVoucher, setReviewingVoucher] = useState<ExpenseVoucher | null>(null);
  const [reviewNotes, setReviewNotes] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);

  // Disburse Modal State
  const [disbursingVoucher, setDisbursingVoucher] = useState<ExpenseVoucher | null>(null);
  const [disburseMethod, setDisburseMethod] = useState('');
  const [disburseChannel, setDisburseChannel] = useState('');
  const [disburseRef, setDisburseRef] = useState('');
  const [disburseBusy, setDisburseBusy] = useState(false);

  // Inspect Audit Modal State
  const [inspectedVoucher, setInspectedVoucher] = useState<ExpenseVoucher | null>(null);

  const fetchExpensesData = useCallback(async () => {
    try {
      setLoading(true);
      const data = await apiClient('/api/payments/expenses');
      if (data) {
        setExpenses(Array.isArray(data.expenses) ? data.expenses : []);
        setGlAccounts(Array.isArray(data.glAccounts) ? data.glAccounts : []);
        setClearingChannels(Array.isArray(data.clearingChannels) ? data.clearingChannels : []);
        setDisbursementMethods(Array.isArray(data.disbursementMethods) ? data.disbursementMethods : []);
        setStaffList(Array.isArray(data.staffList) ? data.staffList : []);
        if (data.summary) setSummary(data.summary);
      }
    } catch (error) {
      console.error('Failed to sync expenses ledger:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchExpensesData();
  }, [fetchExpensesData]);

  const handleSaveGlAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingGl(true);
      await apiClient('/api/payments/expenses/gl-accounts', {
        method: 'POST',
        body: JSON.stringify({
          code: glCodeInput.trim(),
          name: glNameInput.trim(),
          defaultVatRate: glVatInput === '' ? 0 : Number(glVatInput),
        }),
      });
      setGlCodeInput('');
      setGlNameInput('');
      setGlVatInput('');
      await fetchExpensesData();
    } catch (err: any) {
      alert(err.message || 'Failed to save GL account.');
    } finally {
      setSavingGl(false);
    }
  };

  const handleArchiveGlAccount = async (id: number) => {
    try {
      await apiClient(`/api/payments/expenses/gl-accounts/${id}`, {
        method: 'DELETE',
      });
      await fetchExpensesData();
    } catch (err: any) {
      alert(err.message || 'Failed to archive GL account.');
    }
  };

  const openNewVoucherModal = () => {
    const hasGl = glAccounts.length > 0;
    const firstGl = hasGl ? glAccounts[0] : null;
    setCreatingNewGlInline(!hasGl);
    setNewForm({
      expenseDate: getTodayDateString(),
      claimantUserId: '',
      claimantName: '',
      glAccountId: firstGl ? String(firstGl.id) : '',
      newGlCode: '',
      newCategoryName: '',
      payeeName: '',
      description: '',
      kraEtrNumber: '',
      subtotal: '',
      vatRate: firstGl ? String(firstGl.defaultVatRate) : '',
    });
    setIsNewModalOpen(true);
  };

  const handleSelectGlAccount = (glIdStr: string) => {
    const matched = glAccounts.find((g) => String(g.id) === glIdStr);
    setNewForm((prev) => ({
      ...prev,
      glAccountId: glIdStr,
      vatRate: matched ? String(matched.defaultVatRate) : prev.vatRate,
    }));
  };

  const handleCreateVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    const matchedStaff = staffList.find((s) => String(s.id) === newForm.claimantUserId);

    try {
      setSubmittingNew(true);
      setFeedback(null);
      const res = await apiClient('/api/payments/expenses', {
        method: 'POST',
        body: JSON.stringify({
          expenseDate: newForm.expenseDate,
          claimantUserId: matchedStaff ? matchedStaff.id : undefined,
          claimantName: matchedStaff ? matchedStaff.name : newForm.claimantName.trim() || undefined,
          glAccountId: !creatingNewGlInline && newForm.glAccountId ? Number(newForm.glAccountId) : undefined,
          glAccountCode: creatingNewGlInline ? newForm.newGlCode.trim() : undefined,
          categoryName: creatingNewGlInline ? newForm.newCategoryName.trim() : undefined,
          payeeName: newForm.payeeName.trim(),
          description: newForm.description.trim(),
          kraEtrNumber: newForm.kraEtrNumber.trim() || null,
          subtotal: Number(newForm.subtotal),
          vatRate: newForm.vatRate === '' ? 0 : Number(newForm.vatRate),
        }),
      });
      setIsNewModalOpen(false);
      setFeedback({ type: 'success', text: res?.message || 'Expense voucher submitted.' });
      await fetchExpensesData();
    } catch (err: any) {
      alert(err.message || 'Failed to submit expense voucher.');
    } finally {
      setSubmittingNew(false);
    }
  };

  const handleReviewDecision = async (decision: 'APPROVED' | 'DECLINED') => {
    if (!reviewingVoucher) return;
    if (decision === 'DECLINED' && reviewNotes.trim().length < 5) {
      alert('Please enter a policy rejection reason (minimum 5 characters).');
      return;
    }

    try {
      setReviewBusy(true);
      setFeedback(null);
      const res = await apiClient(`/api/payments/expenses/${reviewingVoucher.id}/review`, {
        method: 'PATCH',
        body: JSON.stringify({
          decision,
          reviewNotes: reviewNotes.trim() || null,
        }),
      });
      setReviewingVoucher(null);
      setReviewNotes('');
      setFeedback({ type: 'success', text: res?.message || `Voucher ${decision.toLowerCase()}.` });
      await fetchExpensesData();
    } catch (err: any) {
      alert(err.message || 'Failed to process voucher review.');
    } finally {
      setReviewBusy(false);
    }
  };

  const openDisburseModal = (voucher: ExpenseVoucher) => {
    setDisbursingVoucher(voucher);
    setDisburseMethod(disbursementMethods[0] || '');
    setDisburseChannel(clearingChannels[0] || '');
    setDisburseRef('');
  };

  const handleDisburseVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disbursingVoucher) return;

    try {
      setDisburseBusy(true);
      setFeedback(null);
      const res = await apiClient(`/api/payments/expenses/${disbursingVoucher.id}/disburse`, {
        method: 'POST',
        body: JSON.stringify({
          disbursementMethod: disburseMethod.trim(),
          clearingChannel: disburseChannel.trim(),
          paymentReference: disburseRef.trim() || null,
        }),
      });
      setDisbursingVoucher(null);
      setFeedback({
        type: 'success',
        text: res?.message || 'Voucher disbursed and synced to Treasury Settlements.',
      });
      await fetchExpensesData();
    } catch (err: any) {
      alert(err.message || 'Failed to disburse voucher.');
    } finally {
      setDisburseBusy(false);
    }
  };

  const filteredExpenses = expenses.filter((item) => {
    if (!item) return false;
    if (activeTab !== 'ALL' && item.status !== activeTab) return false;

    const query = searchTerm.trim().toLowerCase();
    if (!query) return true;

    return (
      (item.voucherNumber || '').toLowerCase().includes(query) ||
      (item.payeeName || '').toLowerCase().includes(query) ||
      (item.description || '').toLowerCase().includes(query) ||
      (item.claimantName || '').toLowerCase().includes(query) ||
      (item.categoryName || '').toLowerCase().includes(query) ||
      (item.glAccountCode || '').toLowerCase().includes(query) ||
      (item.kraEtrNumber || '').toLowerCase().includes(query)
    );
  });

  const formatKES = (val: number) =>
    `KES ${Number(val || 0).toLocaleString('en-KE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const computedPreviewSubtotal = Number(newForm.subtotal || 0);
  const computedPreviewVatRate = Number(newForm.vatRate || 0);
  const computedPreviewVat = Number(
    ((computedPreviewSubtotal * computedPreviewVatRate) / 100).toFixed(2)
  );
  const computedPreviewTotal = Number((computedPreviewSubtotal + computedPreviewVat).toFixed(2));

  const renderStatusBadge = (item: ExpenseVoucher) => {
    if (item.status === 'PENDING_REVIEW') {
      return (
        <span className="px-2.5 py-1 inline-flex items-center gap-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">
          <Clock className="w-3 h-3" /> PENDING REVIEW
        </span>
      );
    }
    if (item.status === 'APPROVED') {
      return (
        <span className="px-2.5 py-1 inline-flex items-center gap-1 rounded-full text-[10px] font-bold bg-blue-50 text-[#0554F4] border border-blue-200 whitespace-nowrap">
          <CreditCard className="w-3 h-3" /> APPROVED FOR PAYOUT
        </span>
      );
    }
    if (item.status === 'DISBURSED') {
      const isReconciled = item.settlementClearingStatus === 'RECONCILED';
      return (
        <div className="inline-flex flex-col items-start gap-1">
          <span className="px-2.5 py-1 inline-flex items-center gap-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
            <CheckCircle2 className="w-3 h-3" /> DISBURSED
          </span>
          <span className="text-[9px] font-mono font-bold text-gray-400">
            {isReconciled ? 'GL / Bank Reconciled' : 'Posted to Treasury'}
          </span>
        </div>
      );
    }
    return (
      <span className="px-2.5 py-1 inline-flex items-center gap-1 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
        <XCircle className="w-3 h-3" /> DECLINED
      </span>
    );
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <p className="text-[11px] font-bold text-gray-400 tracking-wide mb-1">
            Enterprise Control <span className="mx-1">&rsaquo;</span>{' '}
            <span className="text-[#041F56]">Financial Accounting &amp; Disbursements</span>
          </p>
          <div className="flex items-center gap-2.5">
            <Receipt className="w-6 h-6 text-[#0554F4] shrink-0" />
            <h1 className="text-2xl sm:text-3xl font-black text-[#041F56] tracking-tight">
              Corporate Expense Management &amp; Employee Claims
            </h1>
          </div>
          <p className="text-[#176E84] text-xs sm:text-sm mt-1">
            Multi-tier pharmacy expense review, tenant-managed GL accounts, KRA eTIMS / ETR receipt tracking, and treasury-synced disbursements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          <button
            type="button"
            onClick={() => setIsGlModalOpen(true)}
            className="px-4 py-3 bg-white hover:bg-gray-50 text-[#041F56] border border-gray-200 rounded-2xl text-xs font-bold transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4 text-[#0554F4]" /> GL Accounts ({glAccounts.length})
          </button>

          <button
            type="button"
            onClick={openNewVoucherModal}
            className="flex-1 lg:flex-none bg-[#0554F4] hover:bg-blue-700 text-white px-5 py-3 rounded-2xl text-xs font-bold shadow-md shadow-blue-500/20 transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> New Expense Voucher
          </button>

          <button
            type="button"
            onClick={fetchExpensesData}
            title="Refresh expense vouchers"
            className="p-3 bg-white hover:bg-gray-50 text-gray-600 border border-gray-200 rounded-2xl transition-all"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Action Feedback Banner */}
      {feedback && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-xs font-bold ${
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
              PENDING REVIEW
            </span>
            <h2 className="text-2xl font-black text-amber-600 tracking-tight font-mono mt-2">
              {formatKES(summary.pendingReviewAmount)}
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">
              {summary.pendingReviewCount} Claims in Approval Queue
            </p>
          </div>
          <div className="p-3 bg-amber-50 text-amber-600 rounded-2xl shrink-0">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              APPROVED FOR PAYOUT
            </span>
            <h2 className="text-2xl font-black text-[#0554F4] tracking-tight font-mono mt-2">
              {formatKES(summary.approvedForPayoutAmount)}
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">
              {summary.approvedForPayoutCount} Ready for Cashier / B2C Pay
            </p>
          </div>
          <div className="p-3 bg-blue-50 text-[#0554F4] rounded-2xl shrink-0">
            <CreditCard className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              DISBURSED (SETTLED)
            </span>
            <h2 className="text-2xl font-black text-emerald-600 tracking-tight font-mono mt-2">
              {formatKES(summary.disbursedAmount)}
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">
              {summary.reconciledDisbursedCount} of {summary.disbursedCount} Reconciled in GL
            </p>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl shrink-0">
            <DollarSign className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              REJECTED CLAIMS
            </span>
            <h2 className="text-2xl font-black text-rose-600 tracking-tight mt-2">
              {summary.declinedCount} Claims
            </h2>
            <p className="text-[11px] font-bold text-rose-500/80 mt-1">
              Failed Policy Verification
            </p>
          </div>
          <div className="p-3 bg-rose-50 text-rose-600 rounded-2xl shrink-0">
            <AlertCircle className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Main Ledger Card */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        {/* Tabs & Search Bar */}
        <div className="p-4 sm:p-5 border-b border-gray-100 flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-4">
          <div className="inline-flex flex-wrap items-center gap-1 bg-gray-100/80 p-1 rounded-xl border border-gray-200/70">
            {[
              { key: 'ALL', label: 'All Claims' },
              { key: 'PENDING_REVIEW', label: 'Pending Review' },
              { key: 'APPROVED', label: 'Approved' },
              { key: 'DISBURSED', label: 'Disbursed' },
              { key: 'DECLINED', label: 'Declined' },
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

          <div className="relative w-full lg:w-[340px]">
            <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
              <Search className="w-4 h-4" />
            </span>
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search voucher, payee, GL code, or description..."
              className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-xl text-xs font-medium text-gray-900 focus:ring-2 focus:ring-[#0554F4] outline-none bg-gray-50/50"
            />
          </div>
        </div>

        {/* Table */}
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[1220px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/70">
              <tr>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  VOUCHER #
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  DATE
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  CLAIMANT / STAFF
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  CATEGORY &amp; GL ACCOUNT
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  DESCRIPTION &amp; PAYEE
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  SUBTOTAL
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  TAX (VAT)
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  TOTAL PAYABLE
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  LIFECYCLE STATUS
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  ACTIONS
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs font-medium">
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-6 py-16 text-center text-gray-400 animate-pulse">
                    Syncing pharmacy corporate expense ledger...
                  </td>
                </tr>
              ) : filteredExpenses.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-6 py-20 text-center">
                    <div className="flex flex-col items-center justify-center space-y-2">
                      <Receipt className="w-8 h-8 text-gray-300" />
                      <p className="text-sm font-black text-[#041F56]">No Expense Claims Recorded</p>
                      <p className="text-xs text-gray-400 max-w-md">
                        New tenants start with zero synthetic entries. Click{' '}
                        <strong className="text-gray-600">New Expense Voucher</strong> to submit an operational disbursement.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredExpenses.map((item) => (
                  <tr key={item.id} className="hover:bg-gray-50/60 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <p className="font-mono font-bold text-[#041F56]">{item.voucherNumber}</p>
                      {item.kraEtrNumber && (
                        <p className="text-[10px] font-mono text-[#176E84] mt-0.5">
                          ETR: {item.kraEtrNumber}
                        </p>
                      )}
                    </td>

                    <td className="px-6 py-4 font-mono text-gray-600 whitespace-nowrap">
                      {item.expenseDate ? new Date(item.expenseDate).toLocaleDateString() : '—'}
                    </td>

                    <td className="px-6 py-4 font-bold text-gray-800 whitespace-nowrap">
                      {item.claimantName}
                    </td>

                    <td className="px-6 py-4">
                      <span className="px-2 py-0.5 rounded bg-[#F5F8FE] border border-blue-100 text-[10px] font-mono font-black text-[#0554F4]">
                        GL-{item.glAccountCode}
                      </span>
                      <p className="text-[11px] font-semibold text-gray-700 mt-1">
                        {item.categoryName}
                      </p>
                    </td>

                    <td className="px-6 py-4 max-w-[260px]">
                      <p className="font-bold text-[#041F56] truncate">{item.payeeName}</p>
                      <p className="text-[11px] text-gray-500 truncate">{item.description}</p>
                    </td>

                    <td className="px-6 py-4 text-right font-mono text-gray-700 whitespace-nowrap">
                      {formatKES(item.subtotal)}
                    </td>

                    <td className="px-6 py-4 text-right font-mono text-gray-500 whitespace-nowrap">
                      {formatKES(item.vatAmount)}
                    </td>

                    <td className="px-6 py-4 text-right font-mono font-black text-[#041F56] whitespace-nowrap">
                      {formatKES(item.totalPayable)}
                    </td>

                    <td className="px-6 py-4 whitespace-nowrap">{renderStatusBadge(item)}</td>

                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {item.status === 'PENDING_REVIEW' && (
                          <button
                            type="button"
                            onClick={() => {
                              setReviewingVoucher(item);
                              setReviewNotes('');
                            }}
                            className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-[11px] font-bold transition-all"
                          >
                            Review
                          </button>
                        )}
                        {item.status === 'APPROVED' && (
                          <button
                            type="button"
                            onClick={() => openDisburseModal(item)}
                            className="px-3 py-1.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold transition-all inline-flex items-center gap-1"
                          >
                            <Send className="w-3 h-3" /> Disburse
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setInspectedVoucher(item)}
                          className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-[11px] font-bold transition-all"
                        >
                          Inspect
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* TENANT GL CHART OF ACCOUNTS MODAL */}
      {isGlModalOpen && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 max-h-[92vh] overflow-y-auto animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-black text-[#041F56]">Tenant Expense GL Accounts</h2>
                <p className="text-xs text-[#176E84] mt-0.5">
                  Configure your pharmacy&apos;s General Ledger expense categories in PostgreSQL
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsGlModalOpen(false)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveGlAccount} className="space-y-3 p-4 bg-[#F5F8FE] border border-blue-100 rounded-2xl">
              <p className="text-[11px] font-black text-[#041F56] uppercase tracking-wider">
                Add / Update GL Account
              </p>
              <div className="grid grid-cols-12 gap-2.5">
                <input
                  required
                  type="text"
                  value={glCodeInput}
                  onChange={(e) => setGlCodeInput(e.target.value)}
                  placeholder="GL Code"
                  className="col-span-4 px-3 py-2 border border-blue-200 rounded-xl text-xs font-mono font-bold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
                <input
                  required
                  type="text"
                  value={glNameInput}
                  onChange={(e) => setGlNameInput(e.target.value)}
                  placeholder="Category Name"
                  className="col-span-5 px-3 py-2 border border-blue-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={glVatInput}
                  onChange={(e) => setGlVatInput(e.target.value)}
                  placeholder="VAT %"
                  className="col-span-3 px-3 py-2 border border-blue-200 rounded-xl text-xs font-mono font-bold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={savingGl}
                  className="px-4 py-2 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold disabled:opacity-50"
                >
                  {savingGl ? 'Saving...' : '+ Save GL Account'}
                </button>
              </div>
            </form>

            <div className="space-y-2 max-h-64 overflow-y-auto">
              {glAccounts.length === 0 ? (
                <p className="text-xs text-gray-400 text-center py-6">
                  No GL accounts configured for this tenant yet. Add your first expense GL account above.
                </p>
              ) : (
                glAccounts.map((acc) => (
                  <div
                    key={acc.id}
                    className="flex justify-between items-center p-3 rounded-xl border border-gray-100 bg-gray-50/70 text-xs"
                  >
                    <div>
                      <span className="font-mono font-black text-[#0554F4] mr-2">
                        GL-{acc.code}
                      </span>
                      <span className="font-bold text-[#041F56]">{acc.name}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-[11px] font-mono text-gray-500">
                        VAT: {acc.defaultVatRate}%
                      </span>
                      <button
                        type="button"
                        onClick={() => handleArchiveGlAccount(acc.id)}
                        title="Archive GL account"
                        className="text-gray-400 hover:text-rose-600 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end pt-2 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setIsGlModalOpen(false)}
                className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* NEW EXPENSE VOUCHER MODAL */}
      {isNewModalOpen && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 max-h-[92vh] overflow-y-auto animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-xl font-black text-[#041F56]">Submit New Expense Voucher</h2>
                <p className="text-xs text-[#176E84] mt-0.5">
                  Log operational disbursement or staff claim with tenant GL coding and tax receipt tracking
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsNewModalOpen(false)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateVoucher} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Expense Date *
                  </label>
                  <input
                    required
                    type="date"
                    value={newForm.expenseDate}
                    onChange={(e) => setNewForm({ ...newForm, expenseDate: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-mono font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Claimant / Staff Member
                  </label>
                  {staffList.length > 0 ? (
                    <select
                      value={newForm.claimantUserId}
                      onChange={(e) => setNewForm({ ...newForm, claimantUserId: e.target.value })}
                      className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                    >
                      <option value="">Current Signed-In User</option>
                      {staffList.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} {s.role ? `(${s.role})` : ''}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type="text"
                      value={newForm.claimantName}
                      onChange={(e) => setNewForm({ ...newForm, claimantName: e.target.value })}
                      placeholder="Leave blank for signed-in user"
                      className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                    />
                  )}
                </div>
              </div>

              {/* Tenant Database-Driven GL Account Selector / Inline Creator */}
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <label className="block text-xs font-black text-[#041F56]">
                    Expense Category &amp; GL Account *
                  </label>
                  {glAccounts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setCreatingNewGlInline((prev) => !prev)}
                      className="text-[11px] font-bold text-[#0554F4] hover:underline"
                    >
                      {creatingNewGlInline ? 'Select saved GL account' : '+ Add new GL account'}
                    </button>
                  )}
                </div>

                {creatingNewGlInline || glAccounts.length === 0 ? (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      required
                      type="text"
                      value={newForm.newGlCode}
                      onChange={(e) => setNewForm({ ...newForm, newGlCode: e.target.value })}
                      placeholder="GL account code"
                      className="px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-mono font-bold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                    />
                    <input
                      required
                      type="text"
                      value={newForm.newCategoryName}
                      onChange={(e) => setNewForm({ ...newForm, newCategoryName: e.target.value })}
                      placeholder="Category name (saved to tenant GL)"
                      className="sm:col-span-2 px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                    />
                  </div>
                ) : (
                  <select
                    required
                    value={newForm.glAccountId}
                    onChange={(e) => handleSelectGlAccount(e.target.value)}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    <option value="">-- Select GL Account --</option>
                    {glAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        GL-{acc.code} — {acc.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Payee / Vendor Name *
                  </label>
                  <input
                    required
                    type="text"
                    value={newForm.payeeName}
                    onChange={(e) => setNewForm({ ...newForm, payeeName: e.target.value })}
                    placeholder="Vendor or recipient name"
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    KRA eTIMS / ETR Receipt #
                  </label>
                  <input
                    type="text"
                    value={newForm.kraEtrNumber}
                    onChange={(e) => setNewForm({ ...newForm, kraEtrNumber: e.target.value })}
                    placeholder="Tax invoice / receipt reference"
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-mono font-semibold text-gray-900 outline-none uppercase focus:ring-2 focus:ring-[#0554F4]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Expense Description / Justification *
                </label>
                <input
                  required
                  type="text"
                  value={newForm.description}
                  onChange={(e) => setNewForm({ ...newForm, description: e.target.value })}
                  placeholder="Describe the business purpose of this expense"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Subtotal Before VAT (KES) *
                  </label>
                  <input
                    required
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={newForm.subtotal}
                    onChange={(e) => setNewForm({ ...newForm, subtotal: e.target.value })}
                    placeholder="0.00"
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-mono font-bold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    VAT Rate (%) *
                  </label>
                  <input
                    required
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={newForm.vatRate}
                    onChange={(e) => setNewForm({ ...newForm, vatRate: e.target.value })}
                    placeholder="Enter applicable tax %"
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-mono font-bold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  />
                </div>
              </div>

              {/* Live Calculation Preview */}
              <div className="p-4 bg-[#F5F8FE] border border-blue-100 rounded-2xl space-y-1.5 text-xs">
                <div className="flex justify-between text-gray-600">
                  <span>Subtotal</span>
                  <span className="font-mono font-bold">{formatKES(computedPreviewSubtotal)}</span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>VAT ({computedPreviewVatRate}%)</span>
                  <span className="font-mono font-bold">{formatKES(computedPreviewVat)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-blue-200 font-black text-[#041F56]">
                  <span>Total Payable</span>
                  <span className="font-mono">{formatKES(computedPreviewTotal)}</span>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsNewModalOpen(false)}
                  className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingNew}
                  className="px-6 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 disabled:opacity-50"
                >
                  {submittingNew ? 'Submitting...' : 'Submit for Review'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REVIEW (APPROVE / DECLINE) MODAL */}
      {reviewingVoucher && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-black text-[#041F56]">
                  Review Voucher {reviewingVoucher.voucherNumber}
                </h2>
                <p className="text-xs text-[#176E84] mt-0.5">
                  Policy verification &amp; approval authorization
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReviewingVoucher(null)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 bg-gray-50 border border-gray-200 rounded-2xl space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-gray-500">Payee</span>
                <span className="font-bold text-[#041F56]">{reviewingVoucher.payeeName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Claimant</span>
                <span className="font-bold text-gray-800">{reviewingVoucher.claimantName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">GL Account</span>
                <span className="font-mono font-bold text-[#0554F4]">
                  GL-{reviewingVoucher.glAccountCode} ({reviewingVoucher.categoryName})
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-gray-200 font-black text-[#041F56]">
                <span>Total Payable</span>
                <span className="font-mono">{formatKES(reviewingVoucher.totalPayable)}</span>
              </div>
              <p className="text-[11px] text-gray-600 pt-1 border-t border-gray-200">
                {reviewingVoucher.description}
              </p>
            </div>

            <div>
              <label className="block text-xs font-black text-[#041F56] mb-1.5">
                Reviewer Audit Notes (Required if Declining)
              </label>
              <input
                type="text"
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
                placeholder="Enter policy verification note"
                className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-4 border-t border-gray-100">
              <button
                type="button"
                disabled={reviewBusy}
                onClick={() => handleReviewDecision('DECLINED')}
                className="px-4 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-bold disabled:opacity-50"
              >
                Decline Claim
              </button>
              <button
                type="button"
                disabled={reviewBusy}
                onClick={() => handleReviewDecision('APPROVED')}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <ShieldCheck className="w-4 h-4" /> Approve for Payout
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DISBURSE VOUCHER MODAL */}
      {disbursingVoucher && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-black text-[#041F56]">
                  Disburse {disbursingVoucher.voucherNumber}
                </h2>
                <p className="text-xs text-[#176E84] mt-0.5">
                  Posts outbound payout directly to Treasury Settlements &amp; Bank Reconciliation
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDisbursingVoucher(null)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleDisburseVoucher} className="space-y-4">
              <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-2xl flex justify-between items-center text-xs">
                <div>
                  <p className="font-bold text-emerald-950">{disbursingVoucher.payeeName}</p>
                  <p className="text-[11px] text-emerald-800">
                    GL-{disbursingVoucher.glAccountCode} &bull; {disbursingVoucher.categoryName}
                  </p>
                </div>
                <span className="font-mono font-black text-emerald-700 text-sm">
                  {formatKES(disbursingVoucher.totalPayable)}
                </span>
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Disbursement Method *
                </label>
                <input
                  required
                  type="text"
                  list="tenant-disbursement-methods"
                  value={disburseMethod}
                  onChange={(e) => setDisburseMethod(e.target.value)}
                  placeholder="Select from tenant history or enter method"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
                <datalist id="tenant-disbursement-methods">
                  {disbursementMethods.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Treasury Clearing Account *
                </label>
                <input
                  required
                  type="text"
                  list="tenant-clearing-channels"
                  value={disburseChannel}
                  onChange={(e) => setDisburseChannel(e.target.value)}
                  placeholder="Select from tenant accounts or enter account"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
                <datalist id="tenant-clearing-channels">
                  {clearingChannels.map((ch) => (
                    <option key={ch} value={ch} />
                  ))}
                </datalist>
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Payment Reference #
                </label>
                <input
                  type="text"
                  value={disburseRef}
                  onChange={(e) => setDisburseRef(e.target.value)}
                  placeholder="Transaction or voucher reference"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-mono font-semibold text-gray-900 outline-none uppercase focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setDisbursingVoucher(null)}
                  className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={disburseBusy}
                  className="px-5 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md disabled:opacity-50"
                >
                  {disburseBusy ? 'Disbursing...' : 'Confirm Disbursement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* INSPECT VOUCHER AUDIT MODAL */}
      {inspectedVoucher && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 max-h-[92vh] overflow-y-auto animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-blue-50 text-[#0554F4] rounded-2xl">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-black text-[#041F56] font-mono">
                    {inspectedVoucher.voucherNumber}
                  </h2>
                  <p className="text-xs text-gray-500">Expense Voucher &amp; GL Audit Trail</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectedVoucher(null)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500 font-semibold">Lifecycle Status</span>
                {renderStatusBadge(inspectedVoucher)}
              </div>
              <div className="flex justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500 font-semibold">Payee</span>
                <span className="font-bold text-[#041F56]">{inspectedVoucher.payeeName}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500 font-semibold">Claimant / Staff</span>
                <span className="font-bold text-gray-900">{inspectedVoucher.claimantName}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500 font-semibold">GL Account</span>
                <span className="font-mono font-bold text-[#0554F4]">
                  GL-{inspectedVoucher.glAccountCode} &bull; {inspectedVoucher.categoryName}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500 font-semibold">KRA eTIMS / ETR #</span>
                <span className="font-mono font-bold text-gray-800">
                  {inspectedVoucher.kraEtrNumber || '—'}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500 font-semibold">
                  Subtotal / VAT ({inspectedVoucher.vatRate}%)
                </span>
                <span className="font-mono font-bold text-gray-800">
                  {formatKES(inspectedVoucher.subtotal)} + {formatKES(inspectedVoucher.vatAmount)}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500 font-semibold">Total Payable</span>
                <span className="font-mono font-black text-[#041F56]">
                  {formatKES(inspectedVoucher.totalPayable)}
                </span>
              </div>
              {inspectedVoucher.reviewerName && (
                <div className="flex justify-between py-2 border-b border-gray-50">
                  <span className="text-gray-500 font-semibold">Reviewed By</span>
                  <span className="font-bold text-gray-800">{inspectedVoucher.reviewerName}</span>
                </div>
              )}
              {inspectedVoucher.clearingChannel && (
                <div className="flex justify-between py-2 border-b border-gray-50">
                  <span className="text-gray-500 font-semibold">Disbursement Channel</span>
                  <span className="font-bold text-gray-800">
                    {inspectedVoucher.disbursementMethod} &bull; {inspectedVoucher.clearingChannel}
                  </span>
                </div>
              )}
              {inspectedVoucher.paymentReference && (
                <div className="flex justify-between py-2 border-b border-gray-50">
                  <span className="text-gray-500 font-semibold">Payment Ref #</span>
                  <span className="font-mono font-bold text-gray-800">
                    {inspectedVoucher.paymentReference}
                  </span>
                </div>
              )}
              <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
                <p className="text-[10px] font-black uppercase text-gray-400 mb-1">Description</p>
                <p className="text-gray-700">{inspectedVoucher.description}</p>
              </div>
              {inspectedVoucher.reviewNotes && (
                <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-100">
                  <p className="text-[10px] font-black uppercase text-amber-700 mb-1">
                    Reviewer Remarks
                  </p>
                  <p className="text-amber-900">{inspectedVoucher.reviewNotes}</p>
                </div>
              )}
            </div>

            <div className="flex justify-end pt-4 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setInspectedVoucher(null)}
                className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}