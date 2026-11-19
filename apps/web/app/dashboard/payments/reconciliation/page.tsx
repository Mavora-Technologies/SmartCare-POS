'use client';

import { useState, useEffect, useCallback } from 'react';
import { apiClient } from '@/lib/apiClient';
import {
  FileText,
  Landmark,
  CheckCircle2,
  Zap,
  Upload,
  Sparkles,
  Plus,
  Trash2,
  X,
  AlertCircle,
  Scale,
  ArrowUpRight,
  ArrowDownLeft,
  Receipt,
} from 'lucide-react';

interface BookPaymentItem {
  id: string;
  numericId: number | null;
  sourceType: 'TREASURY_DOCUMENT' | 'POS_PAYMENT';
  originPaymentId: number | null;
  documentNumber: string;
  flowDirection: 'OUTBOUND_AP' | 'INBOUND_AR';
  paymentMethod: string;
  clearingChannel: string;
  referenceCode: string | null;
  counterpartyName: string | null;
  counterpartyRef: string | null;
  description: string | null;
  amount: number;
  signedAmount: number;
  createdAt: string;
}

interface BankStatementLine {
  id: number;
  importId: number;
  statementRef: string;
  clearingChannel: string;
  transactionDate: string | null;
  referenceCode: string | null;
  description: string | null;
  amount: number;
  matchStatus: string;
  matchedSettlementId: number | null;
  matchedAt: string | null;
  createdAt: string;
}

interface ClearedHistoryItem {
  id: number;
  documentNumber: string;
  flowDirection: 'OUTBOUND_AP' | 'INBOUND_AR';
  paymentMethod: string;
  clearingChannel: string;
  referenceCode: string | null;
  counterpartyName: string | null;
  counterpartyRef: string | null;
  description: string | null;
  amount: number;
  signedAmount: number;
  reconciledAt: string;
  statementLine: {
    id: number;
    statementRef: string;
    referenceCode: string | null;
    description: string | null;
    amount: number;
    transactionDate: string | null;
    matchStatus: string;
  } | null;
}

interface ReconSummary {
  unreconciledBookCount: number;
  unreconciledBookTotal: number;
  unmatchedBankCount: number;
  unmatchedBankTotal: number;
  reconciliationVariance: number;
  clearedCount: number;
}

interface DraftStatementLine {
  transactionDate: string;
  referenceCode: string;
  description: string;
  amount: string;
}

const BASE_CHANNELS = [
  'M-Pesa Clearing',
  'Bank Transfer Clearing',
  'Card Clearing',
  'POS Cash Drawer Register',
  'Insurance / SHA Clearing',
];

export default function BankReconciliationPage() {
  const [summary, setSummary] = useState<ReconSummary>({
    unreconciledBookCount: 0,
    unreconciledBookTotal: 0,
    unmatchedBankCount: 0,
    unmatchedBankTotal: 0,
    reconciliationVariance: 0,
    clearedCount: 0,
  });
  const [channels, setChannels] = useState<string[]>(BASE_CHANNELS);
  const [unreconciledBook, setUnreconciledBook] = useState<BookPaymentItem[]>([]);
  const [unmatchedBankLines, setUnmatchedBankLines] = useState<BankStatementLine[]>([]);
  const [clearedHistory, setClearedHistory] = useState<ClearedHistoryItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [selectedChannel, setSelectedChannel] = useState('ALL');
  const [activeTab, setActiveTab] = useState<'MATCHING' | 'HISTORY'>('MATCHING');

  // Two-sided selection state
  const [selectedBook, setSelectedBook] = useState<BookPaymentItem | null>(null);
  const [selectedBankLine, setSelectedBankLine] = useState<BankStatementLine | null>(null);
  const [recordVarianceAsFee, setRecordVarianceAsFee] = useState(false);

  // Action busy states & toast banner
  const [matchingBusy, setMatchingBusy] = useState(false);
  const [autoMatchingBusy, setAutoMatchingBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Import Statement Feed Modal State
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importChannel, setImportChannel] = useState(BASE_CHANNELS[0]);
  const [customImportChannel, setCustomImportChannel] = useState(false);
  const [statementRef, setStatementRef] = useState('');
  const [openingBalance, setOpeningBalance] = useState('0.00');
  const [closingBalance, setClosingBalance] = useState('0.00');
  const [statementDate, setStatementDate] = useState('');
  const [csvRawText, setCsvRawText] = useState('');
  const [draftLines, setDraftLines] = useState<DraftStatementLine[]>([]);
  const [importingBusy, setImportingBusy] = useState(false);

  // Write-off / Unrecorded Entry Modal State
  const [adjustmentLine, setAdjustmentLine] = useState<BankStatementLine | null>(null);
  const [adjustmentCategory, setAdjustmentCategory] = useState('');
  const [adjustmentNotes, setAdjustmentNotes] = useState('');
  const [adjustmentBusy, setAdjustmentBusy] = useState(false);

  const fetchWorkbench = useCallback(async () => {
    try {
      setLoading(true);
      const data = await apiClient('/api/payments/reconciliation');
      if (data) {
        if (data.summary) setSummary(data.summary);
        setUnreconciledBook(Array.isArray(data.unreconciledBook) ? data.unreconciledBook : []);
        setUnmatchedBankLines(Array.isArray(data.unmatchedBankLines) ? data.unmatchedBankLines : []);
        setClearedHistory(Array.isArray(data.clearedHistory) ? data.clearedHistory : []);

        const mergedChannels = Array.from(
          new Set([...(Array.isArray(data.channels) ? data.channels : []), ...BASE_CHANNELS])
        );
        setChannels(mergedChannels);
      }
    } catch (error) {
      console.error('Failed to sync bank reconciliation workbench:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWorkbench();
  }, [fetchWorkbench]);

  // Reset variance checkbox whenever pair selection changes
  useEffect(() => {
    setRecordVarianceAsFee(false);
  }, [selectedBook?.id, selectedBankLine?.id]);

  // Filter items by selected Clearing Channel
  const visibleBookItems =
    selectedChannel === 'ALL'
      ? unreconciledBook
      : unreconciledBook.filter((b) => b.clearingChannel === selectedChannel);

  const visibleBankLines =
    selectedChannel === 'ALL'
      ? unmatchedBankLines
      : unmatchedBankLines.filter((l) => l.clearingChannel === selectedChannel);

  const visibleHistory =
    selectedChannel === 'ALL'
      ? clearedHistory
      : clearedHistory.filter((h) => h.clearingChannel === selectedChannel);

  // Recalculate KPI figures dynamically for active channel filter
  const activeBookTotal = visibleBookItems.reduce((sum, b) => sum + Number(b.signedAmount || 0), 0);
  const activeBankTotal = visibleBankLines.reduce((sum, l) => sum + Number(l.amount || 0), 0);
  const activeVariance = activeBookTotal - activeBankTotal;

  const pairVariance =
    selectedBook && selectedBankLine
      ? Number((selectedBankLine.amount - selectedBook.signedAmount).toFixed(2))
      : 0;

  const canConfirmMatch =
    Boolean(selectedBook && selectedBankLine) &&
    (Math.abs(pairVariance) < 0.01 || recordVarianceAsFee);

  const openImportModal = () => {
    const today = new Date().toISOString().slice(0, 10);
    const defaultRef = `BST-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`;
    setStatementRef(defaultRef);
    setStatementDate(today);
    setOpeningBalance('0.00');
    setClosingBalance('0.00');
    setCsvRawText('');
    setDraftLines([]);
    setCustomImportChannel(false);
    setImportChannel(selectedChannel !== 'ALL' ? selectedChannel : channels[0] || BASE_CHANNELS[0]);
    setIsImportOpen(true);
  };

  // Parse CSV lines (Date, Ref, Description, Amount)
  const parseCsvContent = (text: string) => {
    const rawRows = text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    const parsed: DraftStatementLine[] = [];

    for (const row of rawRows) {
      // Split CSV safely respecting quoted commas
      const cols = row
        .split(/,(?=(?:(?:[^"]*"){2})*[^"]*$)/)
        .map((c) => c.trim().replace(/^"|"$/g, ''));

      if (cols.length < 2) continue;

      // Skip header row if detected
      const firstLower = cols[0].toLowerCase();
      if (firstLower === 'date' || firstLower.includes('trans') && cols[cols.length - 1].toLowerCase().includes('amount')) {
        continue;
      }

      const rawDate = cols[0] || statementDate || new Date().toISOString().slice(0, 10);
      const rawRef = cols.length >= 4 ? cols[1] : cols.length === 3 ? cols[1] : '';
      const rawDesc = cols.length >= 4 ? cols[2] : cols.length === 3 ? '' : cols[0];
      const rawAmtStr = cols[cols.length - 1]
        .replace(/kes/gi, '')
        .replace(/,/g, '')
        .replace(/\s+/g, '');

      const parsedAmt = Number(rawAmtStr);
      if (isNaN(parsedAmt) || parsedAmt === 0) continue;

      parsed.push({
        transactionDate: /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
          ? rawDate
          : statementDate || new Date().toISOString().slice(0, 10),
        referenceCode: rawRef,
        description: rawDesc,
        amount: String(parsedAmt),
      });
    }

    if (parsed.length === 0) {
      alert('No valid rows detected. Format each line as: YYYY-MM-DD, RefCode, Description, Amount (negative for outflows).');
      return;
    }

    setDraftLines((prev) => [...prev, ...parsed]);
    setCsvRawText('');
  };

  const handleCsvFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result || '');
      parseCsvContent(content);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleAddManualLine = () => {
    setDraftLines((prev) => [
      ...prev,
      {
        transactionDate: statementDate || new Date().toISOString().slice(0, 10),
        referenceCode: '',
        description: '',
        amount: '',
      },
    ]);
  };

  const handleCommitStatementFeed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (draftLines.length === 0) {
      alert('Parse a CSV feed or add at least one statement line before committing.');
      return;
    }

    try {
      setImportingBusy(true);
      setFeedback(null);
      const res = await apiClient('/api/payments/reconciliation/import', {
        method: 'POST',
        body: JSON.stringify({
          clearingChannel: importChannel.trim(),
          statementRef: statementRef.trim(),
          openingBalance: Number(openingBalance || 0),
          closingBalance: Number(closingBalance || 0),
          statementDate,
          lines: draftLines.map((l) => ({
            transactionDate: l.transactionDate,
            referenceCode: l.referenceCode,
            description: l.description,
            amount: Number(l.amount),
          })),
        }),
      });

      setIsImportOpen(false);
      setFeedback({
        type: 'success',
        text: res?.message || 'Bank statement feed imported successfully.',
      });
      await fetchWorkbench();
    } catch (err: any) {
      alert(err.message || 'Failed to import bank statement feed.');
    } finally {
      setImportingBusy(false);
    }
  };

  const handleConfirmMatch = async () => {
    if (!selectedBook || !selectedBankLine) return;
    try {
      setMatchingBusy(true);
      setFeedback(null);
      const res = await apiClient('/api/payments/reconciliation/match', {
        method: 'POST',
        body: JSON.stringify({
          bookId: selectedBook.id,
          bookSourceType: selectedBook.sourceType,
          originPaymentId: selectedBook.originPaymentId,
          statementLineId: selectedBankLine.id,
          recordVarianceAsFee,
        }),
      });

      setSelectedBook(null);
      setSelectedBankLine(null);
      setRecordVarianceAsFee(false);
      setFeedback({
        type: 'success',
        text: res?.message || 'Transactions matched and cleared to Treasury Settlements.',
      });
      await fetchWorkbench();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to pair transactions.' });
    } finally {
      setMatchingBusy(false);
    }
  };

  const handleAutoMatch = async () => {
    try {
      setAutoMatchingBusy(true);
      setFeedback(null);
      const res = await apiClient('/api/payments/reconciliation/auto-match', {
        method: 'POST',
        body: JSON.stringify({
          clearingChannel: selectedChannel !== 'ALL' ? selectedChannel : null,
        }),
      });
      setSelectedBook(null);
      setSelectedBankLine(null);
      setFeedback({
        type: 'success',
        text: res?.message || 'Auto-match completed.',
      });
      await fetchWorkbench();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Auto-match failed.' });
    } finally {
      setAutoMatchingBusy(false);
    }
  };

  const openAdjustmentModal = (line: BankStatementLine) => {
    setAdjustmentLine(line);
    setAdjustmentCategory(
      line.amount < 0 ? 'Bank / M-Pesa Transaction Fee' : 'Direct Bank Credit / Insurance Remittance'
    );
    setAdjustmentNotes(line.description || '');
  };

  const handleCommitAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustmentLine) return;
    try {
      setAdjustmentBusy(true);
      setFeedback(null);
      const res = await apiClient(`/api/payments/reconciliation/lines/${adjustmentLine.id}/record-adjustment`, {
        method: 'POST',
        body: JSON.stringify({
          category: adjustmentCategory,
          notes: adjustmentNotes,
        }),
      });
      setAdjustmentLine(null);
      if (selectedBankLine?.id === adjustmentLine.id) setSelectedBankLine(null);
      setFeedback({
        type: 'success',
        text: res?.message || 'Statement line posted to Treasury Settlements and cleared.',
      });
      await fetchWorkbench();
    } catch (err: any) {
      alert(err.message || 'Failed to post adjustment.');
    } finally {
      setAdjustmentBusy(false);
    }
  };

  const formatKES = (val: number) =>
    `KES ${Math.abs(Number(val || 0)).toLocaleString('en-KE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const formatSignedKES = (val: number) => {
    const n = Number(val || 0);
    const sign = n < 0 ? '-' : '';
    return `${sign}KES ${Math.abs(n).toLocaleString('en-KE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <p className="text-[11px] font-bold text-gray-400 tracking-wide mb-1">
            Payments Journal <span className="mx-1">&rsaquo;</span>{' '}
            <span className="text-[#041F56]">Bank Reconciliation Workbench</span>
          </p>
          <h1 className="text-2xl sm:text-3xl font-black text-[#041F56] tracking-tight">
            Two-Sided Bank Statement Reconciliation
          </h1>
          <p className="text-[#176E84] text-xs sm:text-sm mt-1">
            Pair SmartCare pharmacy book payments against M-Pesa, bank, card, and insurance statements, resolve tariff discrepancies, and clear unrecorded debits.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
          <button
            type="button"
            disabled={autoMatchingBusy || visibleBookItems.length === 0 || visibleBankLines.length === 0}
            onClick={handleAutoMatch}
            className="flex-1 sm:flex-none px-5 py-3 rounded-2xl text-xs font-bold border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-700 transition-all flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50"
          >
            <Zap className="w-4 h-4" />
            {autoMatchingBusy ? 'Auto-Matching...' : '1-Click Auto Match'}
          </button>

          <button
            type="button"
            onClick={openImportModal}
            className="flex-1 sm:flex-none bg-[#0554F4] hover:bg-blue-700 text-white px-6 py-3 rounded-2xl text-xs font-bold shadow-md shadow-blue-500/20 transition-all flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Upload className="w-4 h-4" /> Import Statement Feed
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
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="opacity-70 hover:opacity-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 3 KPI Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 w-full">
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              UNRECONCILED BOOK LEDGER
            </span>
            <h2 className="text-2xl font-black text-[#041F56] tracking-tight mt-2">
              {visibleBookItems.length} Payments
            </h2>
            <p className="text-xs font-mono font-bold text-[#0554F4] mt-1">
              {formatSignedKES(activeBookTotal)}
            </p>
          </div>
          <div className="p-3 bg-blue-50 text-[#0554F4] rounded-2xl">
            <FileText className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              UNMATCHED BANK STATEMENT FEED
            </span>
            <h2 className="text-2xl font-black text-amber-600 tracking-tight mt-2">
              {visibleBankLines.length} Lines
            </h2>
            <p className="text-xs font-mono font-bold text-amber-600 mt-1">
              {formatSignedKES(activeBankTotal)}
            </p>
          </div>
          <div className="p-3 bg-amber-50 text-amber-600 rounded-2xl">
            <Landmark className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              RECONCILIATION VARIANCE
            </span>
            <h2
              className={`text-2xl font-black tracking-tight font-mono mt-2 ${
                Math.abs(activeVariance) < 0.01 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {formatSignedKES(activeVariance)}
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">
              {Math.abs(activeVariance) < 0.01
                ? 'Book and bank feed in balance'
                : 'Net unallocated discrepancy'}
            </p>
          </div>
          <div
            className={`p-3 rounded-2xl ${
              Math.abs(activeVariance) < 0.01
                ? 'bg-emerald-50 text-emerald-600'
                : 'bg-rose-50 text-rose-600'
            }`}
          >
            {Math.abs(activeVariance) < 0.01 ? (
              <CheckCircle2 className="w-5 h-5" />
            ) : (
              <Scale className="w-5 h-5" />
            )}
          </div>
        </div>
      </div>

      {/* Control Bar: Channel Filter + View Tabs + Confirm Match Button */}
      <div className="flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-4 bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 w-full">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-black text-[#041F56] whitespace-nowrap">
              Clearing Channel:
            </span>
            <select
              value={selectedChannel}
              onChange={(e) => {
                setSelectedChannel(e.target.value);
                setSelectedBook(null);
                setSelectedBankLine(null);
              }}
              className="px-3.5 py-2 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
            >
              <option value="ALL">All Treasury Channels</option>
              {channels.map((ch) => (
                <option key={ch} value={ch}>
                  {ch}
                </option>
              ))}
            </select>
          </div>

          <div className="inline-flex items-center bg-gray-100/80 p-1 rounded-xl border border-gray-200/70">
            <button
              type="button"
              onClick={() => setActiveTab('MATCHING')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                activeTab === 'MATCHING'
                  ? 'bg-white text-[#041F56] shadow-sm'
                  : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              Two-Sided Matching
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('HISTORY')}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${
                activeTab === 'HISTORY'
                  ? 'bg-white text-[#041F56] shadow-sm'
                  : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              Cleared History ({visibleHistory.length})
            </button>
          </div>
        </div>

        {activeTab === 'MATCHING' && (
          <button
            type="button"
            disabled={!canConfirmMatch || matchingBusy}
            onClick={handleConfirmMatch}
            className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 whitespace-nowrap ${
              canConfirmMatch
                ? 'bg-[#00A859] hover:bg-emerald-700 text-white shadow-md shadow-emerald-500/20'
                : 'bg-emerald-500/40 text-white cursor-not-allowed'
            }`}
          >
            <Sparkles className="w-4 h-4" />
            {matchingBusy ? 'Clearing Pair...' : 'Confirm Match & Clear'}
          </button>
        )}
      </div>

      {/* Selected Pair Inspection Bar (Appears when both sides are selected) */}
      {activeTab === 'MATCHING' && selectedBook && selectedBankLine && (
        <div
          className={`p-4 sm:p-5 rounded-2xl border flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 ${
            Math.abs(pairVariance) < 0.01
              ? 'bg-emerald-50/70 border-emerald-200'
              : 'bg-amber-50/80 border-amber-200'
          }`}
        >
          <div className="space-y-1 text-xs">
            <p className="font-black text-[#041F56]">
              Pairing {selectedBook.documentNumber} ({formatSignedKES(selectedBook.signedAmount)})
              {' '}with Statement Line #{selectedBankLine.id} ({formatSignedKES(selectedBankLine.amount)})
            </p>
            {Math.abs(pairVariance) < 0.01 ? (
              <p className="text-emerald-700 font-semibold">
                Exact amount match confirmed. Click &ldquo;Confirm Match &amp; Clear&rdquo; to reconcile both ledgers.
              </p>
            ) : (
              <p className="text-amber-800 font-semibold">
                Discrepancy of <span className="font-mono font-black">{formatSignedKES(pairVariance)}</span> detected between bank actual and book ledger.
              </p>
            )}
          </div>

          {Math.abs(pairVariance) >= 0.01 && (
            <label className="inline-flex items-center gap-2 bg-white px-3.5 py-2 rounded-xl border border-amber-300 text-xs font-bold text-amber-900 cursor-pointer">
              <input
                type="checkbox"
                checked={recordVarianceAsFee}
                onChange={(e) => setRecordVarianceAsFee(e.target.checked)}
                className="rounded text-[#0554F4] focus:ring-[#0554F4]"
              />
              Post {formatKES(pairVariance)} variance as Bank / M-Pesa Fee Adjustment
            </label>
          )}
        </div>
      )}

      {/* MAIN CONTENT: TWO-SIDED WORKBENCH OR CLEARED HISTORY */}
      {activeTab === 'MATCHING' ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 w-full">
          {/* LEFT PANE: ERP LEDGER PAYMENTS (BOOK) */}
          <div className="bg-white rounded-3xl shadow-sm border border-gray-100 flex flex-col overflow-hidden min-h-[480px]">
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50/40">
              <div>
                <h2 className="text-sm font-black text-[#041F56]">ERP Ledger Payments (Book)</h2>
                <p className="text-[11px] text-gray-500">Unreconciled internal POS &amp; treasury postings</p>
              </div>
              <span className="text-xs font-mono font-black text-[#0554F4] bg-blue-50 px-3 py-1 rounded-full">
                {visibleBookItems.length} Pending
              </span>
            </div>

            <div className="divide-y divide-gray-100 overflow-y-auto max-h-[580px]">
              {loading ? (
                <div className="py-20 text-center text-xs font-bold text-gray-400 animate-pulse">
                  Loading unreconciled pharmacy book ledger...
                </div>
              ) : visibleBookItems.length === 0 ? (
                <div className="py-20 text-center text-xs font-medium text-gray-400 px-6">
                  All book payments for this clearing channel have been reconciled.
                </div>
              ) : (
                visibleBookItems.map((item) => {
                  const isSelected = selectedBook?.id === item.id;
                  const isInbound = item.flowDirection === 'INBOUND_AR';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedBook(isSelected ? null : item)}
                      className={`w-full text-left px-6 py-4 transition-all flex justify-between items-start gap-4 ${
                        isSelected
                          ? 'bg-blue-50/80 ring-2 ring-inset ring-[#0554F4]'
                          : 'hover:bg-gray-50/80'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-black text-xs text-[#041F56]">
                            {item.documentNumber}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-600 text-[10px] font-mono font-bold uppercase">
                            {item.paymentMethod}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                              isInbound
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {isInbound ? 'AR Inflow' : 'AP Outflow'}
                          </span>
                        </div>
                        <p className="text-[11px] text-gray-600 truncate">
                          {item.counterpartyName || item.clearingChannel}
                          {item.counterpartyRef ? ` • ${item.counterpartyRef}` : ''}
                        </p>
                        {item.referenceCode && (
                          <p className="text-[11px] font-mono font-bold text-[#0554F4]">
                            Ref: {item.referenceCode}
                          </p>
                        )}
                      </div>

                      <div className="text-right shrink-0">
                        <p
                          className={`font-mono font-black text-xs whitespace-nowrap ${
                            isInbound ? 'text-[#041F56]' : 'text-rose-600'
                          }`}
                        >
                          {formatSignedKES(item.signedAmount)}
                        </p>
                        <p className="text-[10px] font-mono text-gray-400 mt-1 whitespace-nowrap">
                          {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '—'}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* RIGHT PANE: BANK STATEMENT FEED (ACTUAL) */}
          <div className="bg-white rounded-3xl shadow-sm border border-gray-100 flex flex-col overflow-hidden min-h-[480px]">
            <div className="px-6 py-4 border-b border-gray-100 flex justify-between items-center bg-gray-50/40">
              <div>
                <h2 className="text-sm font-black text-[#041F56]">Bank Statement Feed (Actual)</h2>
                <p className="text-[11px] text-gray-500">
                  Click a line to pair with book ledger, or record unrecorded bank charges
                </p>
              </div>
              <span className="text-xs font-mono font-black text-amber-700 bg-amber-50 px-3 py-1 rounded-full">
                {visibleBankLines.length} Pending
              </span>
            </div>

            <div className="divide-y divide-gray-100 overflow-y-auto max-h-[580px] flex-1">
              {loading ? (
                <div className="py-20 text-center text-xs font-bold text-gray-400 animate-pulse">
                  Loading imported statement feed...
                </div>
              ) : visibleBankLines.length === 0 ? (
                <div className="h-full min-h-[360px] flex flex-col items-center justify-center text-center px-6 py-12 space-y-3">
                  <p className="text-xs font-medium text-gray-400">
                    No bank lines pending. Import a statement feed to match.
                  </p>
                  <button
                    type="button"
                    onClick={openImportModal}
                    className="px-4 py-2 bg-blue-50 hover:bg-blue-100 text-[#0554F4] rounded-xl text-xs font-bold transition-all inline-flex items-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5" /> Import Statement CSV / Manual Lines
                  </button>
                </div>
              ) : (
                visibleBankLines.map((line) => {
                  const isSelected = selectedBankLine?.id === line.id;
                  const isCredit = line.amount >= 0;
                  return (
                    <div
                      key={line.id}
                      onClick={() => setSelectedBankLine(isSelected ? null : line)}
                      className={`w-full text-left px-6 py-4 transition-all cursor-pointer flex justify-between items-start gap-4 ${
                        isSelected
                          ? 'bg-amber-50/80 ring-2 ring-inset ring-amber-500'
                          : 'hover:bg-gray-50/80'
                      }`}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-black text-xs text-[#041F56]">
                            {line.referenceCode || `LINE-${line.id}`}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 text-[10px] font-mono font-bold">
                            {line.statementRef}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-600 text-[10px] font-semibold">
                            {line.clearingChannel}
                          </span>
                        </div>
                        <p className="text-[11px] text-gray-600 truncate">
                          {line.description || 'Statement transaction entry'}
                        </p>
                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openAdjustmentModal(line);
                            }}
                            className="text-[10px] font-bold text-[#176E84] hover:text-[#0554F4] inline-flex items-center gap-1"
                          >
                            <Receipt className="w-3 h-3" />
                            {isCredit ? 'Post as Direct Bank Credit' : 'Write Off Bank / M-Pesa Fee'}
                          </button>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p
                          className={`font-mono font-black text-xs whitespace-nowrap ${
                            isCredit ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {isCredit ? '+' : ''}
                          {formatSignedKES(line.amount)}
                        </p>
                        <p className="text-[10px] font-mono text-gray-400 mt-1 whitespace-nowrap">
                          {line.transactionDate
                            ? new Date(line.transactionDate).toLocaleDateString()
                            : new Date(line.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      ) : (
        /* CLEARED HISTORY TABLE */
        <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[1050px] divide-y divide-gray-100 text-left">
              <thead className="bg-gray-50/80">
                <tr>
                  <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider whitespace-nowrap">
                    BOOK DOCUMENT #
                  </th>
                  <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider whitespace-nowrap">
                    FLOW
                  </th>
                  <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider whitespace-nowrap">
                    CLEARING CHANNEL
                  </th>
                  <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider whitespace-nowrap">
                    MATCHED STATEMENT REF
                  </th>
                  <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider whitespace-nowrap">
                    COUNTERPARTY
                  </th>
                  <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider text-right whitespace-nowrap">
                    CLEARED AMOUNT
                  </th>
                  <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider whitespace-nowrap">
                    RECONCILED AT
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-xs font-medium">
                {visibleHistory.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-16 text-center text-gray-400">
                      No reconciled transactions recorded yet for this channel.
                    </td>
                  </tr>
                ) : (
                  visibleHistory.map((item) => {
                    const isInbound = item.flowDirection === 'INBOUND_AR';
                    return (
                      <tr key={item.id} className="hover:bg-gray-50/60 transition-colors">
                        <td className="px-6 py-4 font-mono font-bold text-[#041F56] whitespace-nowrap">
                          {item.documentNumber}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span
                            className={`px-2.5 py-0.5 inline-flex items-center gap-1 rounded-md text-[10px] font-black ${
                              isInbound
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border border-rose-200'
                            }`}
                          >
                            {isInbound ? (
                              <ArrowUpRight className="w-3 h-3" />
                            ) : (
                              <ArrowDownLeft className="w-3 h-3" />
                            )}
                            {isInbound ? 'Inbound AR' : 'Outbound AP'}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-gray-700 font-semibold whitespace-nowrap">
                          {item.clearingChannel}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          {item.statementLine ? (
                            <div>
                              <span className="font-mono font-bold text-[#0554F4]">
                                {item.statementLine.referenceCode || item.statementLine.statementRef}
                              </span>
                              <p className="text-[10px] text-gray-400">
                                {item.statementLine.statementRef}
                              </p>
                            </div>
                          ) : (
                            <span className="text-gray-400 font-mono">
                              {item.referenceCode || 'Direct Cockpit Clear'}
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-gray-700">
                          {item.counterpartyName || item.counterpartyRef || '—'}
                        </td>
                        <td
                          className={`px-6 py-4 text-right font-mono font-black whitespace-nowrap ${
                            isInbound ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {isInbound ? '+' : ''}
                          {formatSignedKES(item.signedAmount)}
                        </td>
                        <td className="px-6 py-4 font-mono text-gray-500 whitespace-nowrap">
                          {item.reconciledAt
                            ? new Date(item.reconciledAt).toLocaleString('en-KE', {
                                month: 'short',
                                day: 'numeric',
                                year: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : '—'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* IMPORT BANK STATEMENT FEED MODAL */}
      {isImportOpen && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 max-h-[92vh] overflow-y-auto animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-xl font-black text-[#041F56]">Import Bank Statement Feed</h2>
                <p className="text-xs text-[#176E84] mt-0.5">
                  Upload CSV bank/M-Pesa feed, paste statement rows, or enter actual statement lines manually
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsImportOpen(false)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCommitStatementFeed} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex justify-between items-center mb-1.5">
                    <label className="block text-xs font-black text-[#041F56]">
                      Target Clearing Channel *
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setCustomImportChannel((prev) => !prev);
                        setImportChannel(!customImportChannel ? '' : channels[0] || BASE_CHANNELS[0]);
                      }}
                      className="text-[11px] font-bold text-[#0554F4] hover:underline"
                    >
                      {customImportChannel ? 'Choose existing' : '+ Custom Account'}
                    </button>
                  </div>
                  {customImportChannel ? (
                    <input
                      required
                      type="text"
                      value={importChannel}
                      onChange={(e) => setImportChannel(e.target.value)}
                      placeholder="e.g. Pharmacy Corporate Paybill / Bank Account"
                      className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                    />
                  ) : (
                    <select
                      required
                      value={importChannel}
                      onChange={(e) => setImportChannel(e.target.value)}
                      className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                    >
                      {channels.map((ch) => (
                        <option key={ch} value={ch}>
                          {ch}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Statement Reference # *
                  </label>
                  <input
                    required
                    type="text"
                    value={statementRef}
                    onChange={(e) => setStatementRef(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] outline-none font-mono focus:ring-2 focus:ring-[#0554F4]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Opening Balance (KES)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={openingBalance}
                    onChange={(e) => setOpeningBalance(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none font-mono focus:ring-2 focus:ring-[#0554F4]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Closing Balance (KES)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={closingBalance}
                    onChange={(e) => setClosingBalance(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none font-mono focus:ring-2 focus:ring-[#0554F4]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Statement Date
                  </label>
                  <input
                    type="date"
                    value={statementDate}
                    onChange={(e) => setStatementDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none font-mono focus:ring-2 focus:ring-[#0554F4]"
                  />
                </div>
              </div>

              {/* Quick CSV Parser + File Upload */}
              <div className="p-4 bg-gray-50/80 border border-gray-200 rounded-2xl space-y-2.5">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <span className="text-[11px] font-black text-[#041F56] uppercase tracking-wider">
                    QUICK CSV FEED PARSER (DATE, REF, DESCRIPTION, AMOUNT)
                  </span>
                  <div className="flex items-center gap-3">
                    <label className="text-xs font-bold text-[#176E84] hover:text-[#0554F4] cursor-pointer inline-flex items-center gap-1">
                      <Upload className="w-3.5 h-3.5" /> Upload .CSV
                      <input
                        type="file"
                        accept=".csv,.txt"
                        onChange={handleCsvFileUpload}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => parseCsvContent(csvRawText)}
                      className="text-xs font-bold text-[#0554F4] hover:underline inline-flex items-center gap-1"
                    >
                      <Sparkles className="w-3.5 h-3.5" /> Parse Lines
                    </button>
                  </div>
                </div>
                <textarea
                  rows={3}
                  value={csvRawText}
                  onChange={(e) => setCsvRawText(e.target.value)}
                  placeholder="2026-11-19, QK8912KL99, Pharmaceutical Supplier Payout, -28500&#10;2026-11-19, QK8912KL98, POS Counter M-Pesa Collection, 1200"
                  className="w-full p-3 border border-gray-200 rounded-xl text-xs font-mono text-gray-800 bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              {/* Statement Transaction Lines Editor */}
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <label className="text-xs font-black text-[#041F56]">
                    Statement Transaction Lines ({draftLines.length})
                  </label>
                  <button
                    type="button"
                    onClick={handleAddManualLine}
                    className="text-xs font-bold text-[#0554F4] hover:underline inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Line Manually
                  </button>
                </div>

                {draftLines.length === 0 ? (
                  <div className="p-6 border border-dashed border-gray-300 rounded-2xl text-center text-xs text-gray-400">
                    No statement lines added yet. Upload a CSV, paste rows above, or click &ldquo;Add Line Manually&rdquo;.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {draftLines.map((line, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-12 gap-2 items-center bg-gray-50 p-2 rounded-xl border border-gray-200"
                      >
                        <input
                          type="date"
                          value={line.transactionDate}
                          onChange={(e) => {
                            const next = [...draftLines];
                            next[idx].transactionDate = e.target.value;
                            setDraftLines(next);
                          }}
                          className="col-span-3 px-2 py-1.5 border border-gray-200 rounded-lg text-[11px] font-mono bg-white"
                        />
                        <input
                          type="text"
                          placeholder="Ref #"
                          value={line.referenceCode}
                          onChange={(e) => {
                            const next = [...draftLines];
                            next[idx].referenceCode = e.target.value;
                            setDraftLines(next);
                          }}
                          className="col-span-2 px-2 py-1.5 border border-gray-200 rounded-lg text-[11px] font-mono bg-white"
                        />
                        <input
                          type="text"
                          placeholder="Description"
                          value={line.description}
                          onChange={(e) => {
                            const next = [...draftLines];
                            next[idx].description = e.target.value;
                            setDraftLines(next);
                          }}
                          className="col-span-4 px-2 py-1.5 border border-gray-200 rounded-lg text-[11px] bg-white"
                        />
                        <input
                          required
                          type="number"
                          step="0.01"
                          placeholder="+/- Amt"
                          value={line.amount}
                          onChange={(e) => {
                            const next = [...draftLines];
                            next[idx].amount = e.target.value;
                            setDraftLines(next);
                          }}
                          className="col-span-2 px-2 py-1.5 border border-gray-200 rounded-lg text-[11px] font-mono bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => setDraftLines(draftLines.filter((_, i) => i !== idx))}
                          className="col-span-1 flex justify-center text-gray-400 hover:text-rose-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsImportOpen(false)}
                  className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={importingBusy || draftLines.length === 0}
                  className="px-6 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-500/20 disabled:opacity-50"
                >
                  {importingBusy ? 'Importing...' : 'Commit Statement Feed'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* UNRECORDED BANK DEBIT / FEE WRITE-OFF MODAL */}
      {adjustmentLine && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-black text-[#041F56]">
                  {adjustmentLine.amount < 0
                    ? 'Write Off Unrecorded Bank / M-Pesa Fee'
                    : 'Record Direct Bank Credit'}
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Creates a reconciled treasury document and clears statement line #{adjustmentLine.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdjustmentLine(null)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCommitAdjustment} className="space-y-4">
              <div className="p-3.5 bg-gray-50 rounded-2xl border border-gray-200 flex justify-between items-center text-xs">
                <span className="font-semibold text-gray-600">Statement Amount</span>
                <span
                  className={`font-mono font-black ${
                    adjustmentLine.amount >= 0 ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {formatSignedKES(adjustmentLine.amount)}
                </span>
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Ledger Category / Counterparty *
                </label>
                <input
                  required
                  type="text"
                  value={adjustmentCategory}
                  onChange={(e) => setAdjustmentCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Audit Narration
                </label>
                <input
                  type="text"
                  value={adjustmentNotes}
                  onChange={(e) => setAdjustmentNotes(e.target.value)}
                  placeholder="Optional reconciliation justification"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setAdjustmentLine(null)}
                  className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={adjustmentBusy}
                  className="px-5 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md disabled:opacity-50"
                >
                  {adjustmentBusy ? 'Posting...' : 'Post & Clear Line'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}