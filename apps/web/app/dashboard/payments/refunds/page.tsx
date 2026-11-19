'use client';

import { useState, useEffect, useCallback } from 'react';
import { apiClient } from '@/lib/apiClient';
import {
  Search,
  Plus,
  TrendingDown,
  TrendingUp,
  Scale,
  ArrowDownLeft,
  ArrowUpRight,
  X,
  FileText,
  ShieldAlert,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

interface RefundRecord {
  id: string | number;
  source: 'TREASURY_REFUND' | 'SUPPLIER_RETURN';
  refundNumber: string;
  refundFlow: 'AR_CUSTOMER_REFUND' | 'AP_VENDOR_CREDIT';
  disbursementMethod: string;
  clearingChannel: string;
  reasonCode: string;
  amount: number;
  saleId: number | null;
  supplierId: number | null;
  supplierInvoiceId: number | null;
  counterpartyName: string | null;
  counterpartyRef: string | null;
  referenceCode: string | null;
  stockDisposition: string;
  dispositionVerifiedAt: string | null;
  auditNotes: string | null;
  syncedSettlementId: number | null;
  createdAt: string;
}

interface RefundSummary {
  customerRefundsTotal: number;
  vendorCreditsTotal: number;
  netRefundOutflow: number;
  totalRecords: number;
}

interface RefundableSaleOption {
  id: number;
  saleRef: string;
  totalAmount: number;
  alreadyRefunded: number;
  remainingRefundable: number;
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

const DISBURSEMENT_METHODS = [
  'M-Pesa Mobile Money Reversal',
  'POS Cash Drawer Refund',
  'Bank Wire / EFT Reversal',
  'Card / PDQ Chargeback Reversal',
  'Supplier Invoice Credit Note Offset',
];

const BASE_CLEARING_CHANNELS = [
  'M-Pesa Clearing',
  'POS Cash Drawer Register',
  'Bank Transfer Clearing',
  'Card Clearing',
  'AP Invoice Credit Offset (Non-Cash)',
];

const AR_REASON_CODES = [
  { value: 'PRESCRIPTION_CHANGED', label: 'Prescription Amended / Cancelled' },
  { value: 'DEFECTIVE_OR_DAMAGED_PACK', label: 'Defective or Damaged Packaging' },
  { value: 'BILLING_OR_PRICING_ERROR', label: 'Billing / Overcharge Correction' },
  { value: 'INSURANCE_CO_PAY_ADJUSTMENT', label: 'Insurance / SHA Co-Pay Adjustment' },
  { value: 'CUSTOMER_CANCELLATION', label: 'Customer Order Cancellation' },
  { value: 'PRODUCT_RECALL', label: 'PPB / Manufacturer Batch Recall' },
];

const AP_REASON_CODES = [
  { value: 'DAMAGED_IN_TRANSIT', label: 'Damaged Stock / Broken Cold Chain' },
  { value: 'SHORT_DELIVERY_VARIANCE', label: 'Short Delivery / GRN Quantity Variance' },
  { value: 'EXPIRED_OR_SHORT_DATED', label: 'Expired or Short-Dated Batch Return' },
  { value: 'SUPPLIER_OVERBILLING', label: 'Supplier Invoice Price Overcharge' },
  { value: 'MANUFACTURER_RECALL_CREDIT', label: 'Manufacturer Recall Credit Note' },
];

export default function RefundsAndCreditMemosPage() {
  const [refunds, setRefunds] = useState<RefundRecord[]>([]);
  const [summary, setSummary] = useState<RefundSummary>({
    customerRefundsTotal: 0,
    vendorCreditsTotal: 0,
    netRefundOutflow: 0,
    totalRecords: 0,
  });
  const [clearingChannels, setClearingChannels] = useState<string[]>(BASE_CLEARING_CHANNELS);
  const [refundableSales, setRefundableSales] = useState<RefundableSaleOption[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
  const [openInvoices, setOpenInvoices] = useState<OpenInvoiceOption[]>([]);

  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState<'ALL' | 'AR' | 'AP'>('ALL');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Inspect & Disposition Modal State
  const [inspectedDoc, setInspectedDoc] = useState<RefundRecord | null>(null);
  const [nextDisposition, setNextDisposition] = useState('');
  const [dispositionNotes, setDispositionNotes] = useState('');
  const [updatingDisposition, setUpdatingDisposition] = useState(false);

  // Issue Refund / Credit Memo Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [customChannelMode, setCustomChannelMode] = useState(false);

  const [formData, setFormData] = useState({
    refundFlow: 'AR_CUSTOMER_REFUND' as 'AR_CUSTOMER_REFUND' | 'AP_VENDOR_CREDIT',
    disbursementMethod: DISBURSEMENT_METHODS[0],
    clearingChannel: BASE_CLEARING_CHANNELS[0],
    saleId: '',
    supplierId: '',
    supplierInvoiceId: '',
    amount: '',
    reasonCode: AR_REASON_CODES[0].value,
    stockDisposition: 'QUARANTINE_INSPECTION',
    referenceCode: '',
    auditNotes: '',
  });

  const fetchRefundsData = useCallback(async () => {
    try {
      setLoading(true);
      const [refundRes, supRes, invRes] = await Promise.allSettled([
        apiClient('/api/payments/refunds'),
        apiClient('/api/inventory/procurement/suppliers'),
        apiClient('/api/supplier-invoices'),
      ]);

      if (refundRes.status === 'fulfilled' && refundRes.value) {
        const data = refundRes.value;
        setRefunds(Array.isArray(data.refunds) ? data.refunds : []);
        if (data.summary) setSummary(data.summary);
        if (Array.isArray(data.refundableSales)) setRefundableSales(data.refundableSales);
        if (Array.isArray(data.clearingChannels)) {
          setClearingChannels(
            Array.from(new Set([...data.clearingChannels, ...BASE_CLEARING_CHANNELS]))
          );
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
      console.error('Failed to sync refunds ledger:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRefundsData();
  }, [fetchRefundsData]);

  const openIssueModal = () => {
    setFormError(null);
    setCustomChannelMode(false);
    setFormData({
      refundFlow: 'AR_CUSTOMER_REFUND',
      disbursementMethod: DISBURSEMENT_METHODS[0],
      clearingChannel: clearingChannels[0] || BASE_CLEARING_CHANNELS[0],
      saleId: '',
      supplierId: '',
      supplierInvoiceId: '',
      amount: '',
      reasonCode: AR_REASON_CODES[0].value,
      stockDisposition: 'QUARANTINE_INSPECTION',
      referenceCode: '',
      auditNotes: '',
    });
    setIsModalOpen(true);
  };

  const handleFlowSwitch = (nextFlow: 'AR_CUSTOMER_REFUND' | 'AP_VENDOR_CREDIT') => {
    setFormData((prev) => ({
      ...prev,
      refundFlow: nextFlow,
      saleId: '',
      supplierId: '',
      supplierInvoiceId: '',
      amount: '',
      reasonCode:
        nextFlow === 'AR_CUSTOMER_REFUND'
          ? AR_REASON_CODES[0].value
          : AP_REASON_CODES[0].value,
      stockDisposition:
        nextFlow === 'AR_CUSTOMER_REFUND' ? 'QUARANTINE_INSPECTION' : 'RETURNED_TO_SUPPLIER',
    }));
  };

  const handleSelectSale = (saleIdStr: string) => {
    const matched = refundableSales.find((s) => String(s.id) === saleIdStr);
    if (!matched) {
      setFormData((prev) => ({ ...prev, saleId: '' }));
      return;
    }
    setFormData((prev) => ({
      ...prev,
      saleId: saleIdStr,
      amount: matched.remainingRefundable > 0 ? String(matched.remainingRefundable) : prev.amount,
    }));
  };

  const handleSelectInvoice = (invIdStr: string) => {
    if (!invIdStr) {
      setFormData((prev) => ({ ...prev, supplierInvoiceId: '' }));
      return;
    }
    const matchedInv = openInvoices.find((i) => String(i.id) === invIdStr);
    if (!matchedInv) return;

    const matchedSup = suppliers.find(
      (s) =>
        (matchedInv.supplierId && s.id === matchedInv.supplierId) ||
        (s.companyName || s.name || '').toLowerCase() === (matchedInv.supplier || '').toLowerCase()
    );
    const dueAmt = Number(matchedInv.balanceDue ?? matchedInv.invoiceTotal ?? 0);

    setFormData((prev) => ({
      ...prev,
      supplierInvoiceId: invIdStr,
      supplierId: matchedSup ? String(matchedSup.id) : prev.supplierId,
      amount: dueAmt > 0 ? String(dueAmt) : prev.amount,
    }));
  };

  const handleCommitRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    try {
      setSubmitting(true);
      const res = await apiClient('/api/payments/refunds', {
        method: 'POST',
        body: JSON.stringify({
          refundFlow: formData.refundFlow,
          disbursementMethod: formData.disbursementMethod,
          clearingChannel: formData.clearingChannel.trim(),
          reasonCode: formData.reasonCode,
          amount: Number(formData.amount),
          saleId:
            formData.refundFlow === 'AR_CUSTOMER_REFUND' && formData.saleId
              ? Number(formData.saleId)
              : null,
          supplierId:
            formData.refundFlow === 'AP_VENDOR_CREDIT' && formData.supplierId
              ? Number(formData.supplierId)
              : null,
          supplierInvoiceId:
            formData.refundFlow === 'AP_VENDOR_CREDIT' && formData.supplierInvoiceId
              ? Number(formData.supplierInvoiceId)
              : null,
          stockDisposition: formData.stockDisposition,
          referenceCode: formData.referenceCode.trim() || null,
          auditNotes: formData.auditNotes.trim(),
        }),
      });

      setIsModalOpen(false);
      setFeedback({
        type: 'success',
        text: `Committed ${res?.refund?.refund_number || 'document'} and synced with Treasury Settlements${
          res?.syncedInvoiceStatus ? ` (Supplier Invoice updated to ${res.syncedInvoiceStatus})` : ''
        }.`,
      });
      await fetchRefundsData();
    } catch (err: any) {
      setFormError(err.message || 'Failed to commit refund / credit memo.');
    } finally {
      setSubmitting(false);
    }
  };

  const openInspectModal = (doc: RefundRecord) => {
    setInspectedDoc(doc);
    setNextDisposition(doc.stockDisposition || 'QUARANTINE_INSPECTION');
    setDispositionNotes('');
  };

  const handleUpdateDisposition = async () => {
    if (!inspectedDoc || inspectedDoc.source !== 'TREASURY_REFUND') return;
    try {
      setUpdatingDisposition(true);
      await apiClient(`/api/payments/refunds/${inspectedDoc.id}/disposition`, {
        method: 'PATCH',
        body: JSON.stringify({
          stockDisposition: nextDisposition,
          verificationNotes: dispositionNotes.trim() || null,
        }),
      });
      setInspectedDoc(null);
      setFeedback({
        type: 'success',
        text: `Updated medicine stock disposition for ${inspectedDoc.refundNumber} to ${nextDisposition.replace(/_/g, ' ')}.`,
      });
      await fetchRefundsData();
    } catch (err: any) {
      alert(err.message || 'Failed to update stock disposition.');
    } finally {
      setUpdatingDisposition(false);
    }
  };

  const filteredRefunds = refunds.filter((r) => {
    if (!r) return false;
    if (activeTab === 'AR' && r.refundFlow !== 'AR_CUSTOMER_REFUND') return false;
    if (activeTab === 'AP' && r.refundFlow !== 'AP_VENDOR_CREDIT') return false;

    const query = searchTerm.trim().toLowerCase();
    if (!query) return true;

    return (
      (r.refundNumber || '').toLowerCase().includes(query) ||
      (r.reasonCode || '').toLowerCase().includes(query) ||
      (r.referenceCode || '').toLowerCase().includes(query) ||
      (r.counterpartyName || '').toLowerCase().includes(query) ||
      (r.counterpartyRef || '').toLowerCase().includes(query) ||
      (r.clearingChannel || '').toLowerCase().includes(query)
    );
  });

  const formatKES = (val: number) =>
    `KES ${Number(val || 0).toLocaleString('en-KE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const formatDispositionLabel = (code: string) => {
    switch (code) {
      case 'QUARANTINE_INSPECTION':
        return 'Quarantine (Pending Inspection)';
      case 'DISPOSAL_WRITE_OFF':
        return 'Disposal / Write-Off (Unsafe)';
      case 'ELIGIBLE_UNOPENED_RESTOCK':
        return 'Verified Unopened Restock';
      case 'NO_PHYSICAL_RETURN':
        return 'Billing Adjustment Only';
      case 'RETURNED_TO_SUPPLIER':
        return 'Returned to Supplier';
      default:
        return (code || 'QUARANTINE_INSPECTION').replace(/_/g, ' ');
    }
  };

  const activeReasonOptions =
    formData.refundFlow === 'AR_CUSTOMER_REFUND' ? AR_REASON_CODES : AP_REASON_CODES;

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <p className="text-[11px] font-bold text-gray-400 tracking-wide mb-1">
            Finance &amp; Treasury <span className="mx-1">&rsaquo;</span>{' '}
            <span className="text-[#041F56]">Refunds &amp; Credit Memos</span>
          </p>
          <h1 className="text-2xl sm:text-3xl font-black text-[#041F56] tracking-tight">
            Refunds &amp; Returns Management
          </h1>
          <p className="text-[#176E84] text-xs sm:text-sm mt-1">
            Audit patient sale refunds (AR), pharmaceutical supplier credit memos (AP), and controlled medicine quarantine dispositions.
          </p>
        </div>

        <button
          type="button"
          onClick={openIssueModal}
          className="w-full lg:w-auto bg-[#0554F4] hover:bg-blue-700 text-white px-6 py-3.5 rounded-2xl text-xs font-bold shadow-md shadow-blue-500/20 transition-all flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" /> Issue Refund / Credit Memo
        </button>
      </div>

      {/* Feedback Banner */}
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

      {/* 3 Live KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5 w-full">
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              CUSTOMER REFUNDS (AR)
            </span>
            <h2 className="text-2xl font-black text-rose-600 tracking-tight font-mono mt-2">
              {formatKES(summary.customerRefundsTotal)}
            </h2>
            <p className="text-[11px] font-bold text-rose-500/80 mt-1">Returned POS sales</p>
          </div>
          <div className="p-3 bg-rose-50 text-rose-600 rounded-2xl">
            <TrendingDown className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              VENDOR CREDIT MEMOS (AP)
            </span>
            <h2 className="text-2xl font-black text-emerald-600 tracking-tight font-mono mt-2">
              {formatKES(summary.vendorCreditsTotal)}
            </h2>
            <p className="text-[11px] font-bold text-emerald-600/80 mt-1">
              Recovered / offset from suppliers
            </p>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              NET REFUND OUTFLOW
            </span>
            <h2
              className={`text-2xl font-black tracking-tight font-mono mt-2 ${
                summary.netRefundOutflow > 0 ? 'text-rose-600' : 'text-emerald-600'
              }`}
            >
              {formatKES(summary.netRefundOutflow)}
            </h2>
            <p className="text-[11px] font-bold text-[#176E84] mt-1">Treasury impact delta</p>
          </div>
          <div className="p-3 bg-blue-50 text-[#0554F4] rounded-2xl">
            <Scale className="w-5 h-5" />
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
            placeholder="Search refund #, reason code, transaction reference, or supplier..."
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-xs font-medium text-gray-900 focus:ring-2 focus:ring-[#0554F4] outline-none bg-gray-50/50"
          />
        </div>

        <div className="flex items-center gap-1.5 w-full lg:w-auto justify-start lg:justify-end">
          {[
            { key: 'ALL', label: 'All Refunds' },
            { key: 'AR', label: 'Customer Refunds (AR)' },
            { key: 'AP', label: 'Vendor Credit Memos (AP)' },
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

      {/* Refunds & Credit Memos Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[1120px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/80">
              <tr>
                <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider whitespace-nowrap">
                  REFUND DOCUMENT # &amp; DATE
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider whitespace-nowrap">
                  DIRECTION &amp; TYPE
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider whitespace-nowrap">
                  REASON CLASSIFICATION
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider whitespace-nowrap">
                  CLEARING CHANNEL
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider whitespace-nowrap">
                  COUNTERPARTY / REF
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider text-right whitespace-nowrap">
                  AMOUNT (KES)
                </th>
                <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider text-right whitespace-nowrap">
                  ACTION
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs font-medium">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-16 text-center text-gray-400 animate-pulse">
                    Syncing pharmacy refunds &amp; credit memos...
                  </td>
                </tr>
              ) : filteredRefunds.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-16 text-center text-gray-500">
                    No refund documents or supplier credit memos recorded for this pharmacy tenant yet.
                  </td>
                </tr>
              ) : (
                filteredRefunds.map((item) => {
                  const isCustomerRefund = item.refundFlow === 'AR_CUSTOMER_REFUND';
                  return (
                    <tr key={item.id} className="hover:bg-gray-50/60 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <p className="font-mono font-bold text-[#041F56]">{item.refundNumber}</p>
                        <p className="text-[10px] text-gray-400 font-mono mt-0.5">
                          {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : '—'}
                        </p>
                      </td>

                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className={`px-2.5 py-1 inline-flex items-center gap-1 rounded-md text-[10px] font-black whitespace-nowrap ${
                            isCustomerRefund
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}
                        >
                          {isCustomerRefund ? (
                            <ArrowDownLeft className="w-3 h-3" />
                          ) : (
                            <ArrowUpRight className="w-3 h-3" />
                          )}
                          {isCustomerRefund ? 'AR Customer Refund' : 'AP Vendor Credit'}
                        </span>
                      </td>

                      <td className="px-6 py-4">
                        <p className="font-mono font-bold text-[#041F56] text-[11px]">
                          {item.reasonCode}
                        </p>
                        <p className="text-[10px] text-gray-500 mt-0.5">
                          {formatDispositionLabel(item.stockDisposition)}
                        </p>
                      </td>

                      <td className="px-6 py-4 text-gray-700 font-semibold whitespace-nowrap">
                        {item.clearingChannel}
                      </td>

                      <td className="px-6 py-4">
                        <p className="font-bold text-[#0554F4] whitespace-nowrap">
                          {item.counterpartyRef || '—'}
                        </p>
                        {item.counterpartyName && (
                          <p className="text-[11px] text-gray-500 italic">
                            {item.counterpartyName}
                          </p>
                        )}
                      </td>

                      <td
                        className={`px-6 py-4 text-right font-mono font-black whitespace-nowrap ${
                          isCustomerRefund ? 'text-rose-600' : 'text-emerald-600'
                        }`}
                      >
                        {isCustomerRefund ? '-' : '+'}
                        {formatKES(item.amount)}
                      </td>

                      <td className="px-6 py-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openInspectModal(item)}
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

      {/* POST REFUND / CREDIT MEMO DOCUMENT MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 max-h-[92vh] overflow-y-auto animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-xl font-black text-[#041F56]">
                  Post Refund / Credit Memo Document
                </h2>
                <p className="text-xs text-[#176E84] mt-0.5">
                  Issue verified patient sale refund or log pharmaceutical supplier credit memo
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

            {formError && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs font-semibold text-rose-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleCommitRefund} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Refund Flow *
                  </label>
                  <select
                    required
                    value={formData.refundFlow}
                    onChange={(e) =>
                      handleFlowSwitch(
                        e.target.value as 'AR_CUSTOMER_REFUND' | 'AP_VENDOR_CREDIT'
                      )
                    }
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    <option value="AR_CUSTOMER_REFUND">AR Customer Refund (-)</option>
                    <option value="AP_VENDOR_CREDIT">AP Vendor Credit Memo (+)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Disbursement / Recovery Method *
                  </label>
                  <select
                    required
                    value={formData.disbursementMethod}
                    onChange={(e) =>
                      setFormData({ ...formData, disbursementMethod: e.target.value })
                    }
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    {DISBURSEMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Original Transaction / Supplier Linkage */}
              {formData.refundFlow === 'AR_CUSTOMER_REFUND' ? (
                <div className="p-4 bg-[#F5F8FE] border border-blue-100 rounded-2xl space-y-2">
                  <label className="block text-xs font-black text-[#041F56]">
                    Link Original Pharmacy POS Sale * (Mandatory Audit Trace)
                  </label>
                  <select
                    required
                    value={formData.saleId}
                    onChange={(e) => handleSelectSale(e.target.value)}
                    className="w-full px-3 py-2.5 border border-blue-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    <option value="">-- Select Original POS Sale --</option>
                    {refundableSales
                      .filter((s) => s.remainingRefundable > 0)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.saleRef} — Refundable: {formatKES(s.remainingRefundable)}
                          {s.customerName ? ` (${s.customerName})` : ''}
                        </option>
                      ))}
                  </select>
                </div>
              ) : (
                <div className="p-4 bg-[#F5F8FE] border border-blue-100 rounded-2xl space-y-3">
                  <div>
                    <label className="block text-xs font-black text-[#041F56] mb-1.5">
                      Apply to Open Supplier Invoice (Optional — Auto-Syncs Invoice Status)
                    </label>
                    <select
                      value={formData.supplierInvoiceId}
                      onChange={(e) => handleSelectInvoice(e.target.value)}
                      className="w-full px-3 py-2.5 border border-blue-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                    >
                      <option value="">Standalone supplier credit / cash refund</option>
                      {openInvoices.map((inv) => (
                        <option key={inv.id} value={inv.id}>
                          {inv.invoiceNumber} — {inv.supplier} (Due:{' '}
                          {formatKES(Number(inv.balanceDue ?? inv.invoiceTotal ?? 0))})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-black text-[#041F56] mb-1.5">
                      Approved Pharmaceutical Supplier *
                    </label>
                    <select
                      required
                      value={formData.supplierId}
                      onChange={(e) => setFormData({ ...formData, supplierId: e.target.value })}
                      className="w-full px-3 py-2.5 border border-blue-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                    >
                      <option value="">-- Select Approved Supplier --</option>
                      {suppliers.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.companyName || s.name} {s.taxPin ? `(PIN: ${s.taxPin})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <label className="block text-xs font-black text-[#041F56]">
                    Treasury Clearing Account *
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomChannelMode((prev) => !prev);
                      setFormData((prev) => ({
                        ...prev,
                        clearingChannel: !customChannelMode
                          ? ''
                          : clearingChannels[0] || BASE_CLEARING_CHANNELS[0],
                      }));
                    }}
                    className="text-[11px] font-bold text-[#0554F4] hover:underline"
                  >
                    {customChannelMode ? 'Choose existing' : '+ Custom Account'}
                  </button>
                </div>

                {customChannelMode ? (
                  <input
                    required
                    type="text"
                    value={formData.clearingChannel}
                    onChange={(e) =>
                      setFormData({ ...formData, clearingChannel: e.target.value })
                    }
                    placeholder="Enter clearing account or paybill name"
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  />
                ) : (
                  <select
                    required
                    value={formData.clearingChannel}
                    onChange={(e) =>
                      setFormData({ ...formData, clearingChannel: e.target.value })
                    }
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    {clearingChannels.map((ch) => (
                      <option key={ch} value={ch}>
                        {ch}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Refund / Credit Amount (KES) *
                  </label>
                  <input
                    required
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                    placeholder="e.g. 1500.00"
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none font-mono focus:ring-2 focus:ring-[#0554F4]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Reason Code *
                  </label>
                  <select
                    required
                    value={formData.reasonCode}
                    onChange={(e) => setFormData({ ...formData, reasonCode: e.target.value })}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    {activeReasonOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Pharmacy-Compliant Medicine Stock Disposition (No blind automatic restock) */}
              {formData.refundFlow === 'AR_CUSTOMER_REFUND' && (
                <div className="p-4 bg-amber-50/80 border border-amber-200 rounded-2xl space-y-2.5">
                  <div className="flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <label className="block text-xs font-black text-amber-950">
                        Returned Medicine Stock Disposition *
                      </label>
                      <p className="text-[11px] text-amber-800">
                        Returned medicines are not automatically restored to saleable stock. Route to quarantine for pharmacist inspection unless no physical item left the counter.
                      </p>
                    </div>
                  </div>
                  <select
                    required
                    value={formData.stockDisposition}
                    onChange={(e) =>
                      setFormData({ ...formData, stockDisposition: e.target.value })
                    }
                    className="w-full px-3 py-2.5 border border-amber-300 rounded-xl text-xs font-bold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-amber-500"
                  >
                    <option value="QUARANTINE_INSPECTION">
                      Quarantine Pending Pharmacist Inspection (Recommended)
                    </option>
                    <option value="DISPOSAL_WRITE_OFF">
                      Disposal / Write-Off (Opened, Damaged, Cold-Chain Breached, or Expired)
                    </option>
                    <option value="NO_PHYSICAL_RETURN">
                      No Physical Medicine Returned (Billing / Overcharge Correction)
                    </option>
                    <option value="ELIGIBLE_UNOPENED_RESTOCK">
                      Pharmacist Verified: Unopened Intact Seal &amp; Valid Expiry
                    </option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Bank / M-Pesa Wire Reference #
                </label>
                <input
                  type="text"
                  value={formData.referenceCode}
                  onChange={(e) => setFormData({ ...formData, referenceCode: e.target.value })}
                  placeholder="e.g. QK8912KL99 or Credit Note Ref"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none font-mono uppercase focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Audit Justification Notes *
                </label>
                <input
                  required
                  minLength={5}
                  type="text"
                  value={formData.auditNotes}
                  onChange={(e) => setFormData({ ...formData, auditNotes: e.target.value })}
                  placeholder="e.g. Prescription dosage updated by prescriber; unopened blister pack routed to quarantine"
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
                  {submitting ? 'Committing...' : 'Commit Credit Memo'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* INSPECT AUDIT & DISPOSITION MODAL */}
      {inspectedDoc && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 max-h-[92vh] overflow-y-auto animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-blue-50 text-[#0554F4] rounded-2xl">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-black text-[#041F56] font-mono">
                    {inspectedDoc.refundNumber}
                  </h2>
                  <p className="text-xs text-gray-500">Refund &amp; Credit Memo Audit Trail</p>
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
                <span className="text-gray-500 font-semibold">Flow Type</span>
                <span className="font-bold text-gray-900">
                  {inspectedDoc.refundFlow === 'AR_CUSTOMER_REFUND'
                    ? 'AR Customer Refund'
                    : 'AP Vendor Credit Memo'}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500 font-semibold">Amount</span>
                <span
                  className={`font-mono font-black ${
                    inspectedDoc.refundFlow === 'AR_CUSTOMER_REFUND'
                      ? 'text-rose-600'
                      : 'text-emerald-600'
                  }`}
                >
                  {formatKES(inspectedDoc.amount)}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500 font-semibold">Reason Classification</span>
                <span className="font-mono font-bold text-[#041F56]">{inspectedDoc.reasonCode}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500 font-semibold">Method &amp; Channel</span>
                <span className="font-bold text-gray-900 text-right">
                  {inspectedDoc.disbursementMethod} • {inspectedDoc.clearingChannel}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500 font-semibold">Linked Reference</span>
                <span className="font-bold text-[#0554F4]">
                  {inspectedDoc.counterpartyRef || '—'}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500 font-semibold">Counterparty</span>
                <span className="font-bold text-gray-900">
                  {inspectedDoc.counterpartyName || '—'}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500 font-semibold">Wire / M-Pesa Ref</span>
                <span className="font-mono font-bold text-gray-900">
                  {inspectedDoc.referenceCode || '—'}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-50">
                <span className="text-gray-500 font-semibold">Stock Disposition</span>
                <span className="font-bold text-amber-800">
                  {formatDispositionLabel(inspectedDoc.stockDisposition)}
                </span>
              </div>
              {inspectedDoc.auditNotes && (
                <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
                  <p className="text-[10px] font-black uppercase text-gray-400 mb-1">
                    Audit Justification
                  </p>
                  <p className="text-gray-700 whitespace-pre-line">{inspectedDoc.auditNotes}</p>
                </div>
              )}

              {/* Pharmacist Quarantine Disposition Review Panel */}
              {inspectedDoc.source === 'TREASURY_REFUND' &&
                inspectedDoc.refundFlow === 'AR_CUSTOMER_REFUND' &&
                inspectedDoc.stockDisposition === 'QUARANTINE_INSPECTION' && (
                  <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-2xl space-y-3 mt-2">
                    <p className="text-xs font-black text-amber-950">
                      Complete Pharmacist Quarantine Review
                    </p>
                    <select
                      value={nextDisposition}
                      onChange={(e) => setNextDisposition(e.target.value)}
                      className="w-full px-3 py-2 border border-amber-300 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none"
                    >
                      <option value="QUARANTINE_INSPECTION">Keep in Quarantine</option>
                      <option value="DISPOSAL_WRITE_OFF">Approve Disposal / Write-Off</option>
                      <option value="ELIGIBLE_UNOPENED_RESTOCK">
                        Approve Restock (Unopened Seal &amp; Expiry Verified)
                      </option>
                    </select>
                    <input
                      type="text"
                      value={dispositionNotes}
                      onChange={(e) => setDispositionNotes(e.target.value)}
                      placeholder="Pharmacist inspection remark..."
                      className="w-full px-3 py-2 border border-amber-300 rounded-xl text-xs bg-white text-gray-900 outline-none"
                    />
                    <button
                      type="button"
                      disabled={
                        updatingDisposition || nextDisposition === 'QUARANTINE_INSPECTION'
                      }
                      onClick={handleUpdateDisposition}
                      className="w-full py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition-all disabled:opacity-50"
                    >
                      {updatingDisposition ? 'Recording Review...' : 'Save Disposition Decision'}
                    </button>
                  </div>
                )}
            </div>

            <div className="flex justify-end pt-4 border-t border-gray-100">
              <button
                type="button"
                onClick={() => setInspectedDoc(null)}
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