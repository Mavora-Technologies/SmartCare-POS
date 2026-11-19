'use client';

import { useState, useEffect, useCallback } from 'react';
import { apiClient } from '@/lib/apiClient';
import {
  Smartphone,
  Send,
  Search,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Clock,
  CheckCircle2,
  AlertCircle,
  ArrowUpRight,
  ArrowDownLeft,
  X,
  RefreshCw,
  ShieldAlert,
  FileText,
} from 'lucide-react';

interface MpesaTransaction {
  id: string | number;
  source: 'DARAJA_GATEWAY' | 'TREASURY_SETTLEMENT' | 'POS_CHECKOUT';
  direction: 'C2B_INBOUND' | 'B2B_OUTBOUND';
  channelType: string;
  mpesaReceiptNumber: string | null;
  checkoutRequestId: string | null;
  conversationId: string | null;
  phoneOrShortcode: string | null;
  accountReference: string | null;
  amount: number;
  saleId: number | null;
  supplierId: number | null;
  supplierInvoiceId: number | null;
  beneficiaryOrOrderRef: string;
  remarks: string | null;
  gatewayStatus: string;
  resultCode: string | null;
  resultDesc: string | null;
  syncedSettlementId: number | null;
  createdAt: string;
}

interface MpesaSummary {
  totalInflow: number;
  totalOutflow: number;
  netLiquidity: number;
  pendingCount: number;
}

interface GatewayStatus {
  environment: 'production' | 'sandbox' | 'unconfigured';
  stkConfigured: boolean;
  b2bConfigured: boolean;
  stkMissing: string[];
  b2bMissing: string[];
}

interface ActiveSaleOption {
  id: number;
  saleRef: string;
  totalAmount: number;
  customerName: string | null;
  createdAt: string;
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

export default function MpesaGatewayPage() {
  const [transactions, setTransactions] = useState<MpesaTransaction[]>([]);
  const [summary, setSummary] = useState<MpesaSummary>({
    totalInflow: 0,
    totalOutflow: 0,
    netLiquidity: 0,
    pendingCount: 0,
  });
  const [gateway, setGateway] = useState<GatewayStatus>({
    environment: 'unconfigured',
    stkConfigured: false,
    b2bConfigured: false,
    stkMissing: [],
    b2bMissing: [],
  });
  const [activeSales, setActiveSales] = useState<ActiveSaleOption[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
  const [openInvoices, setOpenInvoices] = useState<OpenInvoiceOption[]>([]);

  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState<'ALL' | 'C2B' | 'B2B'>('ALL');
  const [inspectedTx, setInspectedTx] = useState<MpesaTransaction | null>(null);
  const [queryingId, setQueryingId] = useState<string | number | null>(null);

  // STK Push Modal State
  const [isStkModalOpen, setIsStkModalOpen] = useState(false);
  const [stkSourceMode, setStkSourceMode] = useState<'POS_SALE' | 'DIRECT_REF'>('DIRECT_REF');
  const [stkSubmitting, setStkSubmitting] = useState(false);
  const [stkError, setStkError] = useState<string | null>(null);
  const [stkForm, setStkForm] = useState({
    saleId: '',
    phoneNumber: '',
    amount: '',
    accountReference: '',
    remarks: '',
  });

  // B2B Payout Modal State
  const [isB2bModalOpen, setIsB2bModalOpen] = useState(false);
  const [b2bSubmitting, setB2bSubmitting] = useState(false);
  const [b2bError, setB2bError] = useState<string | null>(null);
  const [b2bForm, setB2bForm] = useState({
    receiverAccountType: 'Business Paybill',
    shortcode: '',
    supplierInvoiceId: '',
    amount: '',
    accountReference: '',
    supplierId: '',
    remarks: '',
  });

  const fetchMpesaData = useCallback(async () => {
    try {
      setLoading(true);
      const [consoleRes, supRes, invRes] = await Promise.allSettled([
        apiClient('/api/payments/mpesa'),
        apiClient('/api/inventory/procurement/suppliers'),
        apiClient('/api/supplier-invoices'),
      ]);

      if (consoleRes.status === 'fulfilled' && consoleRes.value) {
        const data = consoleRes.value;
        setTransactions(Array.isArray(data.transactions) ? data.transactions : []);
        if (data.summary) setSummary(data.summary);
        if (data.gateway) setGateway(data.gateway);
        if (Array.isArray(data.activeSales)) setActiveSales(data.activeSales);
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
      console.error('Failed to sync M-Pesa gateway console:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMpesaData();
  }, [fetchMpesaData]);

  const openStkModal = () => {
    setStkError(null);
    const defaultRef = `PHR-${String(Date.now()).slice(-6)}`;
    setStkSourceMode('DIRECT_REF');
    setStkForm({
      saleId: '',
      phoneNumber: '',
      amount: '',
      accountReference: defaultRef,
      remarks: '',
    });
    setIsStkModalOpen(true);
  };

  const openB2bModal = () => {
    setB2bError(null);
    setB2bForm({
      receiverAccountType: 'Business Paybill',
      shortcode: '',
      supplierInvoiceId: '',
      amount: '',
      accountReference: '',
      supplierId: '',
      remarks: '',
    });
    setIsB2bModalOpen(true);
  };

  const handleSelectActiveSale = (saleIdStr: string) => {
    const matched = activeSales.find((s) => String(s.id) === saleIdStr);
    if (!matched) {
      setStkForm((prev) => ({ ...prev, saleId: '' }));
      return;
    }
    setStkForm((prev) => ({
      ...prev,
      saleId: saleIdStr,
      amount: matched.totalAmount > 0 ? String(matched.totalAmount) : prev.amount,
      accountReference: matched.saleRef,
      remarks: prev.remarks || `POS Sale #${matched.id} settlement`,
    }));
  };

  const handleSelectB2bInvoice = (invoiceIdStr: string) => {
    if (!invoiceIdStr) {
      setB2bForm((prev) => ({ ...prev, supplierInvoiceId: '' }));
      return;
    }
    const matchedInv = openInvoices.find((inv) => String(inv.id) === invoiceIdStr);
    if (!matchedInv) return;

    const matchedSup = suppliers.find(
      (s) =>
        (matchedInv.supplierId && s.id === matchedInv.supplierId) ||
        (s.companyName || s.name || '').toLowerCase() === (matchedInv.supplier || '').toLowerCase()
    );
    const dueAmt = Number(matchedInv.balanceDue ?? matchedInv.invoiceTotal ?? 0);

    setB2bForm((prev) => ({
      ...prev,
      supplierInvoiceId: invoiceIdStr,
      supplierId: matchedSup ? String(matchedSup.id) : prev.supplierId,
      accountReference: matchedInv.invoiceNumber,
      amount: dueAmt > 0 ? String(dueAmt) : prev.amount,
      remarks: prev.remarks || `Settlement for ${matchedInv.supplier} (${matchedInv.invoiceNumber})`,
    }));
  };

  const handleDispatchStk = async (e: React.FormEvent) => {
    e.preventDefault();
    setStkError(null);
    try {
      setStkSubmitting(true);
      await apiClient('/api/payments/mpesa/stk-push', {
        method: 'POST',
        body: JSON.stringify({
          phoneNumber: stkForm.phoneNumber,
          amount: Number(stkForm.amount),
          accountReference: stkForm.accountReference.trim(),
          saleId: stkSourceMode === 'POS_SALE' && stkForm.saleId ? Number(stkForm.saleId) : null,
          remarks: stkForm.remarks.trim() || null,
        }),
      });
      setIsStkModalOpen(false);
      await fetchMpesaData();
    } catch (err: any) {
      setStkError(err.message || 'Failed to dispatch M-Pesa STK Push.');
    } finally {
      setStkSubmitting(false);
    }
  };

  const handleAuthorizeB2b = async (e: React.FormEvent) => {
    e.preventDefault();
    setB2bError(null);
    try {
      setB2bSubmitting(true);
      await apiClient('/api/payments/mpesa/b2b', {
        method: 'POST',
        body: JSON.stringify({
          receiverAccountType: b2bForm.receiverAccountType,
          shortcode: b2bForm.shortcode.trim(),
          amount: Number(b2bForm.amount),
          accountReference: b2bForm.accountReference.trim(),
          supplierId: b2bForm.supplierId ? Number(b2bForm.supplierId) : null,
          supplierInvoiceId: b2bForm.supplierInvoiceId ? Number(b2bForm.supplierInvoiceId) : null,
          remarks: b2bForm.remarks.trim() || null,
        }),
      });
      setIsB2bModalOpen(false);
      await fetchMpesaData();
    } catch (err: any) {
      setB2bError(err.message || 'Failed to authorize B2B supplier payout.');
    } finally {
      setB2bSubmitting(false);
    }
  };

  const handleQueryStkStatus = async (tx: MpesaTransaction) => {
    if (tx.source !== 'DARAJA_GATEWAY' || !tx.checkoutRequestId) return;
    try {
      setQueryingId(tx.id);
      await apiClient(`/api/payments/mpesa/${tx.id}/query`, { method: 'POST' });
      await fetchMpesaData();
      setInspectedTx(null);
    } catch (err: any) {
      alert(err.message || 'Failed to query Safaricom Daraja status.');
    } finally {
      setQueryingId(null);
    }
  };

  const filteredTransactions = transactions.filter((tx) => {
    if (!tx) return false;
    if (activeTab === 'C2B' && tx.direction !== 'C2B_INBOUND') return false;
    if (activeTab === 'B2B' && tx.direction !== 'B2B_OUTBOUND') return false;

    const query = searchTerm.trim().toLowerCase();
    if (!query) return true;

    return (
      (tx.mpesaReceiptNumber || '').toLowerCase().includes(query) ||
      (tx.phoneOrShortcode || '').toLowerCase().includes(query) ||
      (tx.accountReference || '').toLowerCase().includes(query) ||
      (tx.beneficiaryOrOrderRef || '').toLowerCase().includes(query) ||
      (tx.gatewayStatus || '').toLowerCase().includes(query)
    );
  });

  const formatKES = (val: number) =>
    `KES ${Number(val || 0).toLocaleString('en-KE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const formatTimestamp = (iso: string) => {
    if (!iso) return '—';
    const d = new Date(iso);
    return d.toLocaleString('en-KE', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const renderStatusBadge = (status: string) => {
    const s = (status || '').toUpperCase();
    if (s === 'COMPLETED') {
      return (
        <span className="px-3 py-1 inline-flex items-center gap-1.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
          <CheckCircle2 className="w-3 h-3 shrink-0" /> COMPLETED
        </span>
      );
    }
    if (s === 'POSTED_UNRECONCILED') {
      return (
        <span className="px-3 py-1 inline-flex items-center gap-1.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 whitespace-nowrap">
          <Clock className="w-3 h-3 shrink-0" /> POSTED UNRECONCILED
        </span>
      );
    }
    if (s === 'AWAITING_PIN' || s === 'QUEUED' || s === 'PENDING') {
      return (
        <span className="px-3 py-1 inline-flex items-center gap-1.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 whitespace-nowrap">
          <Clock className="w-3 h-3 shrink-0" /> {s.replace('_', ' ')}
        </span>
      );
    }
    return (
      <span className="px-3 py-1 inline-flex items-center gap-1.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
        <AlertCircle className="w-3 h-3 shrink-0" /> {s === 'TIMEOUT' ? 'FAILED / TIMEOUT' : s}
      </span>
    );
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <p className="text-[11px] font-bold text-gray-400 tracking-wide mb-1">
            Payments Journal <span className="mx-1">&rsaquo;</span>{' '}
            <span className="text-gray-700">M-Pesa Treasury Gateway</span>
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-black text-[#041F56] tracking-tight">
              M-Pesa B2B / C2B Settlement Gateway
            </h1>
            <span
              className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                gateway.stkConfigured
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {gateway.stkConfigured
                ? `Daraja ${gateway.environment}`
                : 'Daraja Credentials Pending'}
            </span>
          </div>
          <p className="text-gray-500 text-xs sm:text-sm mt-1">
            Real-time Daraja API transaction telemetry: patient STK push prompts, pharmaceutical supplier paybill disbursements, and automated treasury clearing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
          <button
            type="button"
            onClick={openStkModal}
            className="flex-1 sm:flex-none bg-[#00A859] hover:bg-emerald-700 text-white px-5 py-3 rounded-2xl text-xs font-bold shadow-md shadow-emerald-500/20 transition-all flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Smartphone className="w-4 h-4" /> Request STK Push (AR)
          </button>

          <button
            type="button"
            onClick={openB2bModal}
            className="flex-1 sm:flex-none bg-[#0554F4] hover:bg-blue-700 text-white px-5 py-3 rounded-2xl text-xs font-bold shadow-md shadow-blue-500/20 transition-all flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Send className="w-4 h-4" /> Pay Supplier Paybill (AP)
          </button>
        </div>
      </div>

      {/* Honest Daraja Environment Status Notice when credentials are not yet set */}
      {!loading && !gateway.stkConfigured && (
        <div className="bg-amber-50/90 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-900 space-y-1">
            <p className="font-black">Live Safaricom Daraja API Keys Not Configured Yet</p>
            <p className="text-amber-800">
              Historical POS and Treasury M-Pesa records are synced live below. To dispatch real STK Push prompts or B2B supplier payouts, configure{' '}
              <span className="font-mono font-bold">{gateway.stkMissing.join(', ')}</span> in your Vercel backend environment variables.
            </p>
          </div>
        </div>
      )}

      {/* 4 Live KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 w-full">
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              M-PESA INFLOW (C2B / STK)
            </span>
            <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-2xl">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <h2 className="text-2xl font-black text-emerald-600 tracking-tight font-mono">
              {formatKES(summary.totalInflow)}
            </h2>
            <p className="text-[11px] font-bold text-emerald-600/80 mt-1">
              Patient &amp; counter collections
            </p>
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              M-PESA OUTFLOW (B2B AP)
            </span>
            <div className="p-2.5 bg-rose-50 text-rose-600 rounded-2xl">
              <TrendingDown className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <h2 className="text-2xl font-black text-rose-600 tracking-tight font-mono">
              {formatKES(summary.totalOutflow)}
            </h2>
            <p className="text-[11px] font-bold text-rose-500/80 mt-1">
              Supplier paybill payouts
            </p>
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              NET LIQUIDITY POSITION
            </span>
            <div className="p-2.5 bg-blue-50 text-[#0554F4] rounded-2xl">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <h2
              className={`text-2xl font-black tracking-tight font-mono ${
                summary.netLiquidity >= 0 ? 'text-emerald-600' : 'text-rose-600'
              }`}
            >
              {formatKES(summary.netLiquidity)}
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">
              Paybill float net balance
            </p>
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col justify-between">
          <div className="flex justify-between items-start">
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              PENDING PUSH PROMPTS
            </span>
            <div className="p-2.5 bg-amber-50 text-amber-600 rounded-2xl">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-4">
            <h2 className="text-2xl font-black text-amber-600 tracking-tight">
              {summary.pendingCount} Trans
            </h2>
            <p className="text-[11px] font-bold text-amber-600/80 mt-1">
              Awaiting customer PIN / callback
            </p>
          </div>
        </div>
      </div>

      {/* Search & Filter Tabs */}
      <div className="flex flex-col lg:flex-row justify-between items-center gap-4 bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 w-full">
        <div className="relative w-full lg:w-[460px]">
          <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
            <Search className="w-4 h-4" />
          </span>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search M-Pesa receipt # (e.g. QK8912KL99), phone, or shortcode..."
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-xs font-medium text-gray-900 focus:ring-2 focus:ring-[#0554F4] outline-none bg-gray-50/50"
          />
        </div>

        <div className="flex items-center gap-1.5 w-full lg:w-auto justify-start lg:justify-end">
          {[
            { key: 'ALL', label: 'All Transactions' },
            { key: 'C2B', label: 'C2B / STK Inflow' },
            { key: 'B2B', label: 'B2B Outflow' },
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

      {/* M-Pesa Gateway Telemetry Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[1200px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/80">
              <tr>
                <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider whitespace-nowrap">
                  RECEIPT # / TIMESTAMP
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider whitespace-nowrap">
                  DIRECTION &amp; FLOW
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider whitespace-nowrap">
                  PHONE / SHORTCODE
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider whitespace-nowrap">
                  ACCOUNT REFERENCE
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider whitespace-nowrap">
                  BENEFICIARY / ORDER REF
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider text-right whitespace-nowrap">
                  AMOUNT (KES)
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider whitespace-nowrap">
                  GATEWAY STATUS
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider text-right whitespace-nowrap">
                  ACTIONS
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs font-medium">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-16 text-center text-gray-400 animate-pulse">
                    Syncing M-Pesa Daraja gateway telemetry...
                  </td>
                </tr>
              ) : filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-16 text-center text-gray-500">
                    No M-Pesa transactions recorded for this pharmacy tenant yet. Complete an M-Pesa POS checkout, post an M-Pesa settlement, or dispatch an STK Push to populate this ledger.
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((tx) => {
                  const isInbound = tx.direction === 'C2B_INBOUND';
                  const receiptDisplay =
                    tx.mpesaReceiptNumber ||
                    (tx.gatewayStatus === 'AWAITING_PIN' || tx.gatewayStatus === 'QUEUED'
                      ? 'PENDING-CALLBACK'
                      : '—');

                  return (
                    <tr key={tx.id} className="hover:bg-gray-50/60 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <p className="font-mono font-bold text-[#041F56]">{receiptDisplay}</p>
                        <p className="text-[10px] text-gray-400 mt-0.5">
                          {formatTimestamp(tx.createdAt)}
                        </p>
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
                          {isInbound ? 'C2B Inbound' : 'B2B Outbound'}
                        </span>
                        <p className="text-[9px] font-bold text-gray-400 uppercase tracking-wider mt-1">
                          {tx.channelType.replace(/_/g, ' ')}
                        </p>
                      </td>

                      <td className="px-6 py-4 font-mono font-bold text-[#041F56] whitespace-nowrap">
                        {tx.phoneOrShortcode || '—'}
                      </td>

                      <td className="px-6 py-4 font-mono font-bold text-[#176E84] whitespace-nowrap">
                        {tx.accountReference || '—'}
                      </td>

                      <td className="px-6 py-4 text-gray-600 italic">
                        {tx.beneficiaryOrOrderRef}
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
                        {renderStatusBadge(tx.gatewayStatus)}
                      </td>

                      <td className="px-6 py-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setInspectedTx(tx)}
                          className="text-[#0554F4] hover:text-blue-800 font-bold text-xs whitespace-nowrap"
                        >
                          Inspect &rarr;
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* REQUEST STK PUSH (AR) MODAL */}
      {isStkModalOpen && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-xl font-black text-[#041F56]">Dispatch M-Pesa STK Push Prompt</h2>
                <p className="text-xs text-[#176E84] mt-0.5">
                  Pushes real-time USSD PIN prompt to patient or customer handset
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsStkModalOpen(false)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {stkError && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{stkError}</span>
              </div>
            )}

            <form onSubmit={handleDispatchStk} className="space-y-4">
              {/* Account Reference Source Toggle */}
              <div className="p-4 bg-gray-50/80 border border-gray-200 rounded-2xl space-y-3">
                <label className="block text-xs font-black text-[#041F56]">
                  Account Reference Source *
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setStkSourceMode('POS_SALE')}
                    className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all ${
                      stkSourceMode === 'POS_SALE'
                        ? 'bg-blue-50 text-[#0554F4] border-[#0554F4] shadow-sm'
                        : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                    }`}
                  >
                    Active POS Sale
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStkSourceMode('DIRECT_REF');
                      setStkForm((prev) => ({ ...prev, saleId: '' }));
                    }}
                    className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all ${
                      stkSourceMode === 'DIRECT_REF'
                        ? 'bg-blue-50 text-[#0554F4] border-[#0554F4] shadow-sm'
                        : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
                    }`}
                  >
                    Direct Register Ref
                  </button>
                </div>

                {stkSourceMode === 'POS_SALE' && (
                  <select
                    required
                    value={stkForm.saleId}
                    onChange={(e) => handleSelectActiveSale(e.target.value)}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    <option value="">-- Select Pharmacy POS Sale --</option>
                    {activeSales.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.saleRef} — {formatKES(s.totalAmount)} {s.customerName ? `(${s.customerName})` : ''}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Customer Phone Number *
                </label>
                <input
                  required
                  type="tel"
                  value={stkForm.phoneNumber}
                  onChange={(e) => setStkForm({ ...stkForm, phoneNumber: e.target.value })}
                  placeholder="0712345678 or 254712345678"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none font-mono focus:ring-2 focus:ring-[#00A859]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Amount (KES) *
                  </label>
                  <input
                    required
                    type="number"
                    min="1"
                    step="1"
                    value={stkForm.amount}
                    onChange={(e) => setStkForm({ ...stkForm, amount: e.target.value })}
                    placeholder="e.g. 1500"
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none font-mono focus:ring-2 focus:ring-[#00A859]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Resolved Account Ref *
                  </label>
                  <input
                    required
                    type="text"
                    maxLength={12}
                    value={stkForm.accountReference}
                    onChange={(e) => setStkForm({ ...stkForm, accountReference: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] outline-none font-mono bg-gray-50/70 focus:ring-2 focus:ring-[#00A859]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Transaction Remarks
                </label>
                <input
                  type="text"
                  value={stkForm.remarks}
                  onChange={(e) => setStkForm({ ...stkForm, remarks: e.target.value })}
                  placeholder="e.g. Prescription & counter checkout settlement"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#00A859]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsStkModalOpen(false)}
                  className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={stkSubmitting}
                  className="px-6 py-2.5 bg-[#00A859] hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-emerald-500/20 flex items-center gap-2 disabled:opacity-50"
                >
                  <Smartphone className="w-4 h-4" />
                  {stkSubmitting ? 'Sending Prompt...' : 'Send STK Prompt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DISBURSE M-PESA B2B WORKING CAPITAL MODAL */}
      {isB2bModalOpen && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 max-h-[92vh] overflow-y-auto animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-xl font-black text-[#041F56]">Disburse M-Pesa B2B Working Capital</h2>
                <p className="text-xs text-[#176E84] mt-0.5">
                  Direct settlement to pharmaceutical supplier Paybill or Buy Goods till
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsB2bModalOpen(false)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {b2bError && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{b2bError}</span>
              </div>
            )}

            <form onSubmit={handleAuthorizeB2b} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Receiver Account Type *
                  </label>
                  <select
                    required
                    value={b2bForm.receiverAccountType}
                    onChange={(e) =>
                      setB2bForm({ ...b2bForm, receiverAccountType: e.target.value })
                    }
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    <option value="Business Paybill">Business Paybill</option>
                    <option value="Buy Goods Till">Buy Goods Till</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Paybill / Till Number *
                  </label>
                  <input
                    required
                    type="text"
                    value={b2bForm.shortcode}
                    onChange={(e) => setB2bForm({ ...b2bForm, shortcode: e.target.value })}
                    placeholder="e.g. 522522 or 991200"
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none font-mono focus:ring-2 focus:ring-[#0554F4]"
                  />
                </div>
              </div>

              {/* Open Supplier Invoice Linkage */}
              <div className="p-4 bg-[#F5F8FE] border border-blue-100 rounded-2xl space-y-2">
                <label className="block text-xs font-black text-[#041F56]">
                  Link to Open Supplier Invoice (Auto-fills Account &amp; Amount)
                </label>
                <select
                  value={b2bForm.supplierInvoiceId}
                  onChange={(e) => handleSelectB2bInvoice(e.target.value)}
                  className="w-full px-3 py-2.5 border border-blue-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                >
                  <option value="">Unassigned supplier disbursement</option>
                  {openInvoices.map((inv) => (
                    <option key={inv.id} value={inv.id}>
                      {inv.invoiceNumber} — {inv.supplier} (Due:{' '}
                      {formatKES(Number(inv.balanceDue ?? inv.invoiceTotal ?? 0))})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Disbursement Amount (KES) *
                  </label>
                  <input
                    required
                    type="number"
                    min="10"
                    step="0.01"
                    value={b2bForm.amount}
                    onChange={(e) => setB2bForm({ ...b2bForm, amount: e.target.value })}
                    placeholder="e.g. 28500.00"
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none font-mono focus:ring-2 focus:ring-[#0554F4]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Account Reference / Acc No *
                  </label>
                  <input
                    required={b2bForm.receiverAccountType === 'Business Paybill'}
                    type="text"
                    value={b2bForm.accountReference}
                    onChange={(e) => setB2bForm({ ...b2bForm, accountReference: e.target.value })}
                    placeholder="e.g. INV-8812 or Vendor Acc #"
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none font-mono focus:ring-2 focus:ring-[#0554F4]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Beneficiary Pharmaceutical Supplier
                </label>
                <select
                  value={b2bForm.supplierId}
                  onChange={(e) => setB2bForm({ ...b2bForm, supplierId: e.target.value })}
                  className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                >
                  <option value="">Select approved supplier...</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.companyName || s.name} {s.taxPin ? `(PIN: ${s.taxPin})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Disbursement Notes
                </label>
                <input
                  type="text"
                  value={b2bForm.remarks}
                  onChange={(e) => setB2bForm({ ...b2bForm, remarks: e.target.value })}
                  placeholder="e.g. Pharmaceutical wholesale batch delivery settlement"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsB2bModalOpen(false)}
                  className="px-5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold transition-all"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={b2bSubmitting}
                  className="px-6 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-blue-500/20 flex items-center gap-2 disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  {b2bSubmitting ? 'Authorizing...' : 'Authorize B2B Payout'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* INSPECT TRANSACTION AUDIT MODAL */}
      {inspectedTx && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-blue-50 text-[#0554F4] rounded-2xl">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-black text-[#041F56] font-mono">
                    {inspectedTx.mpesaReceiptNumber || 'PENDING-CALLBACK'}
                  </h2>
                  <p className="text-xs text-gray-500">Daraja M-Pesa Telemetry Record</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectedTx(null)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500 font-semibold">Direction &amp; Channel</span>
                <span className="font-bold text-gray-900">
                  {inspectedTx.direction === 'C2B_INBOUND' ? 'C2B Inbound' : 'B2B Outbound'} (
                  {inspectedTx.channelType.replace(/_/g, ' ')})
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500 font-semibold">Amount</span>
                <span
                  className={`font-mono font-black ${
                    inspectedTx.direction === 'C2B_INBOUND' ? 'text-emerald-600' : 'text-rose-600'
                  }`}
                >
                  {formatKES(inspectedTx.amount)}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500 font-semibold">Phone / Shortcode</span>
                <span className="font-mono font-bold text-gray-900">
                  {inspectedTx.phoneOrShortcode || '—'}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500 font-semibold">Account Reference</span>
                <span className="font-mono font-bold text-[#176E84]">
                  {inspectedTx.accountReference || '—'}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500 font-semibold">Beneficiary / Order Ref</span>
                <span className="font-bold text-gray-900">{inspectedTx.beneficiaryOrOrderRef}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500 font-semibold">Gateway Status</span>
                {renderStatusBadge(inspectedTx.gatewayStatus)}
              </div>
              {inspectedTx.checkoutRequestId && (
                <div className="flex justify-between py-2 border-b border-gray-50">
                  <span className="text-gray-500 font-semibold">CheckoutRequestID</span>
                  <span className="font-mono text-[11px] text-gray-700">
                    {inspectedTx.checkoutRequestId}
                  </span>
                </div>
              )}
              {inspectedTx.resultDesc && (
                <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
                  <p className="text-[10px] font-black uppercase text-gray-400 mb-1">
                    Daraja Gateway Response
                  </p>
                  <p className="text-gray-700">{inspectedTx.resultDesc}</p>
                </div>
              )}
              {inspectedTx.remarks && (
                <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
                  <p className="text-[10px] font-black uppercase text-gray-400 mb-1">Remarks</p>
                  <p className="text-gray-700">{inspectedTx.remarks}</p>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
              {inspectedTx.source === 'DARAJA_GATEWAY' &&
                inspectedTx.checkoutRequestId &&
                inspectedTx.gatewayStatus === 'AWAITING_PIN' && (
                  <button
                    type="button"
                    disabled={queryingId === inspectedTx.id}
                    onClick={() => handleQueryStkStatus(inspectedTx)}
                    className="px-4 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${queryingId === inspectedTx.id ? 'animate-spin' : ''}`}
                    />
                    {queryingId === inspectedTx.id ? 'Querying Daraja...' : 'Verify Live Status'}
                  </button>
                )}
              <button
                type="button"
                onClick={() => setInspectedTx(null)}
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