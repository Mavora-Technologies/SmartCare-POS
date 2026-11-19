'use client';

import { useState, useEffect, useCallback } from 'react';
import { apiClient } from '@/lib/apiClient';
import {
  Search,
  Plus,
  Scale,
  TrendingDown,
  TrendingUp,
  DollarSign,
  Clock,
  CheckCircle2,
  Smartphone,
  CreditCard,
  Wallet,
  Building2,
  ShieldCheck,
  X,
  ArrowUpRight,
  ArrowDownLeft,
  FileText,
} from 'lucide-react';

interface SettlementTransaction {
  id: string | number;
  originPaymentId?: number | null;
  sourceType: 'TREASURY_DOCUMENT' | 'POS_PAYMENT';
  documentNumber: string;
  flowDirection: 'OUTBOUND_AP' | 'INBOUND_AR';
  paymentMethod: string;
  clearingChannel: string;
  referenceCode: string | null;
  amount: number;
  supplierId?: number | null;
  supplierInvoiceId?: number | null;
  counterpartyName: string | null;
  counterpartyRef: string | null;
  description: string | null;
  clearingStatus: 'POSTED_UNRECONCILED' | 'RECONCILED';
  reconciledAt: string | null;
  createdAt: string;
}

interface SettlementSummary {
  outboundApPayouts: number;
  inboundArReceipts: number;
  netCashPosition: number;
  pendingClearingCount: number;
}

interface SupplierOption {
  id: number;
  companyName?: string;
  name?: string;
  taxPin?: string;
}

interface OpenInvoiceOption {
  id: number;
  invoiceNumber: string;
  supplier: string;
  supplierId?: number;
  invoiceTotal: number;
  balanceDue?: number;
  paymentStatus: string;
}

// Standard base tender types merged with live tenant DB channels
const BASE_PAYMENT_METHODS = ['M-Pesa', 'Bank Transfer / EFT', 'Cash', 'Card / PDQ', 'Cheque', 'Insurance / SHA'];
const BASE_CLEARING_CHANNELS = [
  'M-Pesa Clearing',
  'Bank Transfer Clearing',
  'POS Cash Drawer Register',
  'Card Clearing',
  'Insurance / SHA Clearing',
];

export default function TenderSettlementPage() {
  const [transactions, setTransactions] = useState<SettlementTransaction[]>([]);
  const [summary, setSummary] = useState<SettlementSummary>({
    outboundApPayouts: 0,
    inboundArReceipts: 0,
    netCashPosition: 0,
    pendingClearingCount: 0,
  });
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
  const [openInvoices, setOpenInvoices] = useState<OpenInvoiceOption[]>([]);
  const [paymentMethodOptions, setPaymentMethodOptions] = useState<string[]>(BASE_PAYMENT_METHODS);
  const [clearingChannelOptions, setClearingChannelOptions] = useState<string[]>(BASE_CLEARING_CHANNELS);

  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState<'ALL' | 'AP' | 'AR'>('ALL');
  const [workbenchMode, setWorkbenchMode] = useState(false);
  const [clearingId, setClearingId] = useState<string | number | null>(null);

  // Inspect Audit Modal State
  const [inspectedDoc, setInspectedDoc] = useState<SettlementTransaction | null>(null);

  // Post Payment Document Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [customChannelMode, setCustomChannelMode] = useState(false);
  const [formData, setFormData] = useState({
    flowDirection: 'OUTBOUND_AP' as 'OUTBOUND_AP' | 'INBOUND_AR',
    paymentMethod: BASE_PAYMENT_METHODS[0],
    clearingChannel: BASE_CLEARING_CHANNELS[0],
    supplierInvoiceId: '',
    supplierId: '',
    counterpartyName: '',
    amount: '',
    referenceCode: '',
    description: '',
  });

  const fetchSettlementData = useCallback(async () => {
    try {
      setLoading(true);
      const [ledgerRes, supRes, invRes] = await Promise.allSettled([
        apiClient('/api/payments/settlement'),
        apiClient('/api/inventory/procurement/suppliers'),
        apiClient('/api/supplier-invoices'),
      ]);

      if (ledgerRes.status === 'fulfilled' && ledgerRes.value) {
        const data = ledgerRes.value;
        setTransactions(Array.isArray(data.transactions) ? data.transactions : []);
        if (data.summary) {
          setSummary(data.summary);
        }
        if (data.options) {
          const mergedMethods = Array.from(
            new Set([...(data.options.paymentMethods || []), ...BASE_PAYMENT_METHODS])
          );
          const mergedChannels = Array.from(
            new Set([...(data.options.clearingChannels || []), ...BASE_CLEARING_CHANNELS])
          );
          setPaymentMethodOptions(mergedMethods);
          setClearingChannelOptions(mergedChannels);
        }
      }

      if (supRes.status === 'fulfilled' && supRes.value) {
        const supList = Array.isArray(supRes.value)
          ? supRes.value
          : supRes.value.suppliers || supRes.value.data || [];
        setSuppliers(supList);
      }

      if (invRes.status === 'fulfilled' && invRes.value) {
        const invList = Array.isArray(invRes.value)
          ? invRes.value
          : invRes.value.invoices || invRes.value.data || [];
        const unpaid = invList.filter(
          (inv: any) => (inv.paymentStatus || '').toUpperCase() !== 'PAID'
        );
        setOpenInvoices(unpaid);
      }
    } catch (error) {
      console.error('Failed to sync settlement data:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchSettlementData();
  }, [fetchSettlementData]);

  // Auto-populate supplier and amount when allocating to an open supplier invoice
  const handleInvoiceSelect = (invoiceId: string) => {
    if (!invoiceId) {
      setFormData((prev) => ({ ...prev, supplierInvoiceId: '' }));
      return;
    }

    const matchedInvoice = openInvoices.find((inv) => String(inv.id) === invoiceId);
    if (!matchedInvoice) return;

    const matchedSupplier = suppliers.find(
      (s) =>
        (matchedInvoice.supplierId && s.id === matchedInvoice.supplierId) ||
        (s.companyName || s.name || '').toLowerCase() === (matchedInvoice.supplier || '').toLowerCase()
    );

    const amountToPay = Number(matchedInvoice.balanceDue ?? matchedInvoice.invoiceTotal ?? 0);

    setFormData((prev) => ({
      ...prev,
      supplierInvoiceId: invoiceId,
      supplierId: matchedSupplier ? String(matchedSupplier.id) : prev.supplierId,
      amount: amountToPay > 0 ? String(amountToPay) : prev.amount,
      description: prev.description || `Settlement for Invoice ${matchedInvoice.invoiceNumber}`,
    }));
  };

  const handleCommitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.amount || Number(formData.amount) <= 0) {
      alert('Please enter a valid settlement amount greater than 0.');
      return;
    }

    if (!formData.clearingChannel.trim()) {
      alert('Please specify a treasury clearing account.');
      return;
    }

    try {
      setSubmitting(true);
      await apiClient('/api/payments/settlement', {
        method: 'POST',
        body: JSON.stringify({
          flowDirection: formData.flowDirection,
          paymentMethod: formData.paymentMethod,
          clearingChannel: formData.clearingChannel.trim(),
          supplierInvoiceId:
            formData.flowDirection === 'OUTBOUND_AP' && formData.supplierInvoiceId
              ? Number(formData.supplierInvoiceId)
              : null,
          supplierId:
            formData.flowDirection === 'OUTBOUND_AP' && formData.supplierId
              ? Number(formData.supplierId)
              : null,
          counterpartyName:
            formData.flowDirection === 'INBOUND_AR'
              ? formData.counterpartyName.trim()
              : null,
          amount: Number(formData.amount),
          referenceCode: formData.referenceCode.trim() || null,
          description: formData.description.trim() || null,
        }),
      });

      setIsModalOpen(false);
      setCustomChannelMode(false);
      setFormData({
        flowDirection: 'OUTBOUND_AP',
        paymentMethod: paymentMethodOptions[0] || BASE_PAYMENT_METHODS[0],
        clearingChannel: clearingChannelOptions[0] || BASE_CLEARING_CHANNELS[0],
        supplierInvoiceId: '',
        supplierId: '',
        counterpartyName: '',
        amount: '',
        referenceCode: '',
        description: '',
      });
      await fetchSettlementData();
    } catch (err: any) {
      alert(err.message || 'Failed to commit treasury payment document.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClearTransaction = async (tx: SettlementTransaction) => {
    try {
      setClearingId(tx.id);
      await apiClient(`/api/payments/settlement/${tx.id}/clear`, {
        method: 'PATCH',
        body: JSON.stringify({
          sourceType: tx.sourceType,
          originPaymentId: tx.originPaymentId,
        }),
      });
      if (inspectedDoc && inspectedDoc.id === tx.id) {
        setInspectedDoc({
          ...inspectedDoc,
          clearingStatus: 'RECONCILED',
          reconciledAt: new Date().toISOString(),
        });
      }
      await fetchSettlementData();
    } catch (err: any) {
      alert(err.message || 'Failed to clear transaction.');
    } finally {
      setClearingId(null);
    }
  };

  const renderChannelIcon = (channel: string) => {
    const c = (channel || '').toLowerCase();
    if (c.includes('mpesa') || c.includes('m-pesa')) return <Smartphone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />;
    if (c.includes('card') || c.includes('pdq')) return <CreditCard className="w-3.5 h-3.5 text-indigo-600 shrink-0" />;
    if (c.includes('bank') || c.includes('eft')) return <Building2 className="w-3.5 h-3.5 text-blue-600 shrink-0" />;
    if (c.includes('insurance') || c.includes('sha')) return <ShieldCheck className="w-3.5 h-3.5 text-teal-600 shrink-0" />;
    return <Wallet className="w-3.5 h-3.5 text-amber-600 shrink-0" />;
  };

  const filteredTransactions = transactions.filter((t) => {
    if (!t) return false;
    if (workbenchMode && t.clearingStatus === 'RECONCILED') return false;
    if (activeTab === 'AP' && t.flowDirection !== 'OUTBOUND_AP') return false;
    if (activeTab === 'AR' && t.flowDirection !== 'INBOUND_AR') return false;

    const query = searchTerm.trim().toLowerCase();
    if (!query) return true;

    return (
      (t.documentNumber || '').toLowerCase().includes(query) ||
      (t.referenceCode || '').toLowerCase().includes(query) ||
      (t.counterpartyName || '').toLowerCase().includes(query) ||
      (t.counterpartyRef || '').toLowerCase().includes(query) ||
      (t.clearingChannel || '').toLowerCase().includes(query)
    );
  });

  const formatKES = (val: number) =>
    `KES ${Number(val || 0).toLocaleString('en-KE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <p className="text-[11px] font-bold text-gray-400 tracking-wide mb-1">
            Finance &amp; Treasury <span className="mx-1">&rsaquo;</span>{' '}
            <span className="text-gray-700">Tender Settlement Cockpit</span>
          </p>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">
            Payments &amp; Treasury Operations
          </h1>
          <p className="text-gray-500 text-xs sm:text-sm mt-1">
            Audit outbound pharmaceutical supplier payouts (AP), POS &amp; insurance collections (AR), M-Pesa channels, and cash drawer reconciliations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
          <button
            type="button"
            onClick={() => setWorkbenchMode((prev) => !prev)}
            className={`px-5 py-3 rounded-2xl text-xs font-bold border transition-all flex items-center justify-center gap-2 whitespace-nowrap ${
              workbenchMode
                ? 'bg-amber-50 text-amber-800 border-amber-300 shadow-sm'
                : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
            }`}
          >
            <Scale className="w-4 h-4 text-[#0554F4]" />
            {workbenchMode ? 'Exit Reconciliation Workbench' : 'Reconciliation Workbench'}
          </button>

          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="bg-[#0554F4] hover:bg-blue-700 text-white px-6 py-3 rounded-2xl text-xs font-bold shadow-md shadow-blue-500/20 transition-all flex items-center justify-center gap-2 flex-shrink-0 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Post Payment Document
          </button>
        </div>
      </div>

      {/* 4 Live KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 w-full">
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              OUTBOUND AP PAYOUTS
            </span>
            <div className="p-2.5 bg-rose-50 text-rose-600 rounded-2xl">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <h2 className="text-2xl font-black text-rose-600 tracking-tight font-mono">
              {formatKES(summary.outboundApPayouts)}
            </h2>
            <p className="text-[11px] font-bold text-rose-500/80 mt-1">Disbursed to suppliers</p>
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              INBOUND RECEIPTS (AR)
            </span>
            <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-2xl">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <h2 className="text-2xl font-black text-emerald-600 tracking-tight font-mono">
              {formatKES(summary.inboundArReceipts)}
            </h2>
            <p className="text-[11px] font-bold text-emerald-600/80 mt-1">POS &amp; insurance collections</p>
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              NET CASH POSITION
            </span>
            <div className="p-2.5 bg-blue-50 text-[#0554F4] rounded-2xl">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <h2
              className={`text-2xl font-black tracking-tight font-mono ${
                summary.netCashPosition >= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {formatKES(summary.netCashPosition)}
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">Treasury liquidity delta</p>
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              PENDING BANK CLEARING
            </span>
            <div className="p-2.5 bg-amber-50 text-amber-600 rounded-2xl">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <h2 className="text-2xl font-black text-amber-600 tracking-tight">
              {summary.pendingClearingCount} Documents
            </h2>
            <p className="text-[11px] font-bold text-amber-600/80 mt-1">Awaiting statement reconciliation</p>
          </div>
        </div>
      </div>

      {/* Workbench Banner when Active */}
      {workbenchMode && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div className="flex items-center gap-3">
            <Scale className="w-5 h-5 text-amber-700 flex-shrink-0" />
            <div>
              <p className="text-xs font-black text-amber-900">Reconciliation Workbench Active</p>
              <p className="text-[11px] text-amber-800">
                Showing only unreconciled documents awaiting bank statement, M-Pesa statement, or cash drawer verification.
              </p>
            </div>
          </div>
          <span className="px-3 py-1 bg-white rounded-full text-[11px] font-black text-amber-800 border border-amber-200 whitespace-nowrap">
            {filteredTransactions.length} Unreconciled
          </span>
        </div>
      )}

      {/* Search & Flow Filter Bar */}
      <div className="flex flex-col lg:flex-row justify-between items-center gap-4 bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 w-full">
        <div className="relative w-full lg:w-[460px]">
          <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
            <Search className="w-4 h-4" />
          </span>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search document #, bank ref, M-Pesa code, invoice, or supplier..."
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-xs font-medium text-gray-900 focus:ring-2 focus:ring-[#0554F4] outline-none bg-gray-50/50"
          />
        </div>

        <div className="flex items-center gap-1.5 w-full lg:w-auto justify-start lg:justify-end">
          {[
            { key: 'ALL', label: 'All Payments' },
            { key: 'AP', label: 'Supplier Outflow (AP)' },
            { key: 'AR', label: 'Collections (AR)' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key as any)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                activeTab === tab.key
                  ? 'bg-gray-900 text-white shadow-sm'
                  : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Settlement Ledger Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[1220px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/80">
              <tr>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider whitespace-nowrap">
                  DOCUMENT # &amp; DATE
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider whitespace-nowrap">
                  FLOW &amp; DIRECTION
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider whitespace-nowrap">
                  TREASURY CLEARING CHANNEL
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider whitespace-nowrap">
                  TRANSACTION / RECEIPT REF
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider whitespace-nowrap">
                  COUNTERPARTY / INVOICE REF
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider text-right whitespace-nowrap">
                  AMOUNT (KES)
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider whitespace-nowrap">
                  CLEARING STATUS
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#1a56db] uppercase tracking-wider text-right whitespace-nowrap">
                  ACTIONS
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs font-medium">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-16 text-center text-gray-400 animate-pulse">
                    Syncing pharmacy treasury settlement ledger...
                  </td>
                </tr>
              ) : filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-16 text-center text-gray-500">
                    No settlement transactions match your current filter. Post a payment document or complete a POS sale to populate the ledger.
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((tx) => {
                  const isInbound = tx.flowDirection === 'INBOUND_AR';
                  const isCleared = tx.clearingStatus === 'RECONCILED';

                  return (
                    <tr key={tx.id} className="hover:bg-gray-50/60 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <p className="font-mono font-bold text-gray-900">{tx.documentNumber}</p>
                        <p className="text-[10px] text-gray-400 font-mono mt-0.5">
                          {tx.createdAt ? new Date(tx.createdAt).toLocaleDateString() : '—'}
                        </p>
                      </td>

                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className={`px-2.5 py-1 inline-flex items-center gap-1 rounded-md text-[10px] font-black whitespace-nowrap ${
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

                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-2 text-gray-800 font-semibold">
                          {renderChannelIcon(tx.clearingChannel)}
                          <span>{tx.clearingChannel}</span>
                        </div>
                      </td>

                      <td className="px-6 py-4 font-mono font-semibold text-gray-700 whitespace-nowrap">
                        {tx.referenceCode || '—'}
                      </td>

                      <td className="px-6 py-4">
                        <p className="font-bold text-[#0554F4] whitespace-nowrap">
                          {tx.counterpartyRef || '—'}
                        </p>
                        {tx.counterpartyName && (
                          <p className="text-[11px] text-gray-500">{tx.counterpartyName}</p>
                        )}
                      </td>

                      <td
                        className={`px-6 py-4 text-right font-mono font-black whitespace-nowrap ${
                          isInbound ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {isInbound ? '+' : '-'}
                        {formatKES(tx.amount)}
                      </td>

                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className={`px-3 py-1 inline-flex items-center gap-1.5 rounded-full text-[10px] font-bold whitespace-nowrap ${
                            isCleared
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : 'bg-blue-50 text-blue-700 border border-blue-200'
                          }`}
                        >
                          {isCleared ? (
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                          ) : (
                            <Clock className="w-3 h-3 shrink-0" />
                          )}
                          {isCleared ? 'RECONCILED' : 'POSTED UNRECONCILED'}
                        </span>
                      </td>

                      <td className="px-6 py-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {!isCleared && (
                            <button
                              type="button"
                              disabled={clearingId === tx.id}
                              onClick={() => handleClearTransaction(tx)}
                              className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-[11px] font-bold transition-all inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              {clearingId === tx.id ? 'Clearing...' : 'Clear'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setInspectedDoc(tx)}
                            className="px-3 py-1.5 bg-blue-50/70 hover:bg-blue-100/70 text-[#0554F4] rounded-lg text-[11px] font-bold transition-all whitespace-nowrap"
                          >
                            Inspect &rarr;
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* POST TREASURY PAYMENT DOCUMENT MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 max-h-[92vh] overflow-y-auto animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-xl font-black text-gray-900">Post Treasury Payment Document</h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Record pharmaceutical supplier disbursements (AP) or cash/insurance receipts (AR)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCommitPayment} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-black uppercase text-gray-600 mb-1.5">
                    Payment Flow *
                  </label>
                  <select
                    required
                    value={formData.flowDirection}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        flowDirection: e.target.value as 'OUTBOUND_AP' | 'INBOUND_AR',
                        supplierInvoiceId: '',
                        supplierId: '',
                      })
                    }
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    <option value="OUTBOUND_AP">OUTBOUND AP: Supplier Payout</option>
                    <option value="INBOUND_AR">INBOUND AR: Customer / Insurance Receipt</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-black uppercase text-gray-600 mb-1.5">
                    Disbursement / Receipt Method *
                  </label>
                  <select
                    required
                    value={formData.paymentMethod}
                    onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value })}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    {paymentMethodOptions.map((method) => (
                      <option key={method} value={method}>
                        {method}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label className="block text-[11px] font-black uppercase text-gray-600">
                    Treasury Clearing Account *
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomChannelMode((prev) => !prev);
                      setFormData((prev) => ({
                        ...prev,
                        clearingChannel: !customChannelMode ? '' : clearingChannelOptions[0] || '',
                      }));
                    }}
                    className="text-[11px] font-bold text-[#0554F4] hover:underline"
                  >
                    {customChannelMode ? 'Select from list' : '+ Custom Account / Paybill'}
                  </button>
                </div>

                {customChannelMode ? (
                  <input
                    required
                    type="text"
                    value={formData.clearingChannel}
                    onChange={(e) => setFormData({ ...formData, clearingChannel: e.target.value })}
                    placeholder="Enter your Paybill, Till, or Bank Account name"
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  />
                ) : (
                  <select
                    required
                    value={formData.clearingChannel}
                    onChange={(e) => setFormData({ ...formData, clearingChannel: e.target.value })}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    {clearingChannelOptions.map((acc) => (
                      <option key={acc} value={acc}>
                        {acc}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Conditional AP Invoice Allocation Box */}
              {formData.flowDirection === 'OUTBOUND_AP' && (
                <div className="p-4 bg-blue-50/60 border border-blue-100 rounded-2xl space-y-2">
                  <label className="block text-[11px] font-black text-[#1a56db]">
                    Allocate to Open Supplier Invoice (Auto-Syncs Invoice Status)
                  </label>
                  <select
                    value={formData.supplierInvoiceId}
                    onChange={(e) => handleInvoiceSelect(e.target.value)}
                    className="w-full px-3 py-2.5 border border-blue-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    <option value="">Unallocated supplier prepayment / on-account</option>
                    {openInvoices.map((inv) => (
                      <option key={inv.id} value={inv.id}>
                        {inv.invoiceNumber} — {inv.supplier} (Due: {formatKES(Number(inv.balanceDue ?? inv.invoiceTotal ?? 0))})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[11px] font-black uppercase text-gray-600 mb-1.5">
                    {formData.flowDirection === 'OUTBOUND_AP' ? 'Disbursement' : 'Receipt'} Amount (KES) *
                  </label>
                  <input
                    required
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                    placeholder="0.00"
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none font-mono focus:ring-2 focus:ring-[#0554F4]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-black uppercase text-gray-600 mb-1.5">
                    M-Pesa / Bank Wire Ref #
                  </label>
                  <input
                    type="text"
                    value={formData.referenceCode}
                    onChange={(e) => setFormData({ ...formData, referenceCode: e.target.value })}
                    placeholder="Transaction reference code"
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none font-mono uppercase focus:ring-2 focus:ring-[#0554F4]"
                  />
                </div>
              </div>

              {formData.flowDirection === 'OUTBOUND_AP' ? (
                <div>
                  <label className="block text-[11px] font-black uppercase text-gray-600 mb-1.5">
                    Beneficiary Pharmaceutical Supplier *
                  </label>
                  <select
                    required
                    value={formData.supplierId}
                    onChange={(e) => setFormData({ ...formData, supplierId: e.target.value })}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    <option value="">-- Select Approved Supplier --</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.companyName || s.name} {s.taxPin ? `(PIN: ${s.taxPin})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-black uppercase text-gray-600 mb-1.5">
                    Payer / Insurance Scheme / Customer Name *
                  </label>
                  <input
                    required
                    type="text"
                    value={formData.counterpartyName}
                    onChange={(e) => setFormData({ ...formData, counterpartyName: e.target.value })}
                    placeholder="Enter payer or insurer name"
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-black uppercase text-gray-600 mb-1.5">
                  Payment Purpose / Audit Notes
                </label>
                <input
                  type="text"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Optional payment narration"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-500/20 disabled:opacity-50"
                >
                  {submitting ? 'Committing...' : 'Commit Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* INSPECT AUDIT MODAL */}
      {inspectedDoc && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-blue-50 text-[#0554F4] rounded-2xl">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-black text-gray-900 font-mono">{inspectedDoc.documentNumber}</h2>
                  <p className="text-xs text-gray-500">Treasury Audit &amp; Clearing Record</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectedDoc(null)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500 font-semibold">Flow Direction</span>
                <span className="font-bold text-gray-900">
                  {inspectedDoc.flowDirection === 'INBOUND_AR' ? 'Inbound Collection (AR)' : 'Outbound Supplier Payout (AP)'}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500 font-semibold">Amount</span>
                <span
                  className={`font-mono font-black ${
                    inspectedDoc.flowDirection === 'INBOUND_AR' ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {formatKES(inspectedDoc.amount)}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500 font-semibold">Clearing Channel</span>
                <span className="font-bold text-gray-900">{inspectedDoc.clearingChannel}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500 font-semibold">Reference Code</span>
                <span className="font-mono font-bold text-gray-900">{inspectedDoc.referenceCode || '—'}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500 font-semibold">Counterparty</span>
                <span className="font-bold text-gray-900">{inspectedDoc.counterpartyName || '—'}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500 font-semibold">Linked Reference</span>
                <span className="font-bold text-[#0554F4]">{inspectedDoc.counterpartyRef || '—'}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500 font-semibold">Clearing Status</span>
                <span className="font-bold text-gray-900">{inspectedDoc.clearingStatus}</span>
              </div>
              {inspectedDoc.reconciledAt && (
                <div className="flex justify-between py-2 border-b border-gray-50">
                  <span className="text-gray-500 font-semibold">Reconciled Timestamp</span>
                  <span className="font-mono text-gray-700">
                    {new Date(inspectedDoc.reconciledAt).toLocaleString()}
                  </span>
                </div>
              )}
              {inspectedDoc.description && (
                <div className="p-3 bg-gray-50 rounded-xl border border-gray-100 mt-2">
                  <p className="text-[10px] font-black uppercase text-gray-400 mb-1">Audit Notes</p>
                  <p className="text-gray-700">{inspectedDoc.description}</p>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
              {inspectedDoc.clearingStatus !== 'RECONCILED' && (
                <button
                  type="button"
                  disabled={clearingId === inspectedDoc.id}
                  onClick={() => handleClearTransaction(inspectedDoc)}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all"
                >
                  {clearingId === inspectedDoc.id ? 'Clearing...' : 'Mark as Reconciled'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setInspectedDoc(null)}
                className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold transition-all"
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