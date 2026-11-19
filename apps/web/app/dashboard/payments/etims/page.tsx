'use client';

import { useState, useEffect, useCallback } from 'react';
import { apiClient } from '@/lib/apiClient';
import {
  Landmark,
  Download,
  RefreshCw,
  Receipt,
  FileText,
  ShieldCheck,
  ShieldAlert,
  Cpu,
  Settings,
  Calendar,
  Send,
  CheckCircle2,
  Clock,
  AlertCircle,
  Plus,
  Trash2,
  X,
  RotateCcw,
} from 'lucide-react';

interface BranchOption {
  id: number;
  name: string;
}

interface EtimsDeviceSettings {
  kraPin: string;
  businessName: string;
  oscuVscuMode: 'OSCU' | 'VSCU';
  bhfId: string;
  deviceSerialNumber: string;
  apiBaseUrl: string;
  hasCmcKey: boolean;
  maskedCmcKey: string | null;
  isConfigured: boolean;
  missingFields: string[];
  updatedAt: string | null;
}

interface EtimsTaxCode {
  id: number;
  code: string;
  label: string;
  ratePercent: number;
  appliesTo: string | null;
}

interface EtimsFeedItem {
  id: string | number;
  etimsId: number | null;
  saleId: number | null;
  originalEtimsInvoiceId: number | null;
  documentType: 'SALE_INVOICE' | 'CREDIT_NOTE';
  internalInvoiceNumber: string;
  etimsCuInvoiceNumber: string | null;
  cuSerialNumber: string | null;
  receiptSignature: string | null;
  customerName: string | null;
  customerPin: string | null;
  taxableAmount: number;
  exemptAmount: number;
  vatAmount: number;
  totalAmount: number;
  transmissionStatus: 'PENDING' | 'TRANSMITTED' | 'FAILED';
  kraResultCode: string | null;
  kraResultMsg: string | null;
  creditNoteReason: string | null;
  fiscalizedAt: string | null;
  createdAt: string;
}

interface EtimsSummary {
  grossSalesBilled: number;
  settledSalesCount: number;
  taxableSalesBase: number;
  exemptSalesBase: number;
  creditNoteTotal: number;
  creditNoteVat: number;
  outputVat: number;
  totalPurchasesBilled: number;
  deductibleInputVat: number;
  inputTaxBillCount: number;
  totalInputDocumentCount: number;
  netPayableVat: number;
  transmittedCount: number;
  pendingTransmissionCount: number;
  failedTransmissionCount: number;
}

const MONTH_OPTIONS = [
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
  { value: 4, label: 'April' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' },
];

export default function EtimsCompliancePage() {
  const now = new Date();
  const currentYear = now.getFullYear();
  const yearOptions = [currentYear - 2, currentYear - 1, currentYear, currentYear + 1];

  // Filter State
  const [branchId, setBranchId] = useState('ALL');
  const [periodType, setPeriodType] = useState<'MONTHLY' | 'QUARTERLY' | 'ANNUAL'>('MONTHLY');
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [quarter, setQuarter] = useState(Math.ceil((now.getMonth() + 1) / 3));
  const [year, setYear] = useState(currentYear);

  // Active Sub-Tab
  const [activeTab, setActiveTab] = useState<'RECONCILIATION' | 'FEED' | 'SETTINGS'>('RECONCILIATION');

  // Persisted Tenant Data
  const [loading, setLoading] = useState(true);
  const [periodLabel, setPeriodLabel] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [businessPin, setBusinessPin] = useState<string | null>(null);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [taxCodes, setTaxCodes] = useState<EtimsTaxCode[]>([]);
  const [transmissionFeed, setTransmissionFeed] = useState<EtimsFeedItem[]>([]);
  const [summary, setSummary] = useState<EtimsSummary>({
    grossSalesBilled: 0,
    settledSalesCount: 0,
    taxableSalesBase: 0,
    exemptSalesBase: 0,
    creditNoteTotal: 0,
    creditNoteVat: 0,
    outputVat: 0,
    totalPurchasesBilled: 0,
    deductibleInputVat: 0,
    inputTaxBillCount: 0,
    totalInputDocumentCount: 0,
    netPayableVat: 0,
    transmittedCount: 0,
    pendingTransmissionCount: 0,
    failedTransmissionCount: 0,
  });
  const [deviceSettings, setDeviceSettings] = useState<EtimsDeviceSettings>({
    kraPin: '',
    businessName: '',
    oscuVscuMode: 'OSCU',
    bhfId: '',
    deviceSerialNumber: '',
    apiBaseUrl: '',
    hasCmcKey: false,
    maskedCmcKey: null,
    isConfigured: false,
    missingFields: [],
    updatedAt: null,
  });

  // Action & Form States
  const [exporting, setExporting] = useState(false);
  const [transmittingSaleId, setTransmittingSaleId] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Device Settings Form State
  const [settingsForm, setSettingsForm] = useState({
    kraPin: '',
    businessName: '',
    oscuVscuMode: 'OSCU' as 'OSCU' | 'VSCU',
    bhfId: '',
    deviceSerialNumber: '',
    apiBaseUrl: '',
    cmcKey: '',
  });
  const [savingSettings, setSavingSettings] = useState(false);

  // Add Tax Code Form State
  const [taxCodeForm, setTaxCodeForm] = useState({
    code: '',
    label: '',
    ratePercent: '',
    appliesTo: '',
  });
  const [savingTaxCode, setSavingTaxCode] = useState(false);

  // Credit Note Modal State
  const [creditNoteTarget, setCreditNoteTarget] = useState<EtimsFeedItem | null>(null);
  const [creditNoteReason, setCreditNoteReason] = useState('');
  const [issuingCn, setIssuingCn] = useState(false);

  const buildQueryParams = useCallback(() => {
    const params = new URLSearchParams({
      branchId,
      periodType,
      year: String(year),
      month: String(month),
      quarter: String(quarter),
    });
    return params.toString();
  }, [branchId, periodType, year, month, quarter]);

  const fetchEtimsData = useCallback(async () => {
    try {
      setLoading(true);
      const data = await apiClient(`/api/payments/etims?${buildQueryParams()}`);
      if (data) {
        if (data.period) {
          setPeriodLabel(data.period.label || '');
          setDueDate(data.period.dueDate || '');
        }
        if (data.business) setBusinessPin(data.business.kraPin || null);
        setBranches(Array.isArray(data.branches) ? data.branches : []);
        setTaxCodes(Array.isArray(data.taxCodes) ? data.taxCodes : []);
        setTransmissionFeed(Array.isArray(data.transmissionFeed) ? data.transmissionFeed : []);
        if (data.summary) setSummary(data.summary);
        if (data.deviceSettings) {
          setDeviceSettings(data.deviceSettings);
          setSettingsForm({
            kraPin: data.deviceSettings.kraPin || '',
            businessName: data.deviceSettings.businessName || '',
            oscuVscuMode: data.deviceSettings.oscuVscuMode || 'OSCU',
            bhfId: data.deviceSettings.bhfId || '',
            deviceSerialNumber: data.deviceSettings.deviceSerialNumber || '',
            apiBaseUrl: data.deviceSettings.apiBaseUrl || '',
            cmcKey: '',
          });
        }
      }
    } catch (error) {
      console.error('Failed to load KRA eTIMS ledger:', error);
    } finally {
      setLoading(false);
    }
  }, [buildQueryParams]);

  useEffect(() => {
    fetchEtimsData();
  }, [fetchEtimsData]);

  const handleExportItaxCsv = async () => {
    try {
      setExporting(true);
      const res = await apiClient(`/api/payments/etims/export?${buildQueryParams()}`);
      if (res?.csv) {
        const blob = new Blob([res.csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = res.filename || 'SmartCare-iTax-VAT3.csv';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to export iTax CSV.' });
    } finally {
      setExporting(false);
    }
  };

  const handleSaveDeviceSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingSettings(true);
      setFeedback(null);
      const res = await apiClient('/api/payments/etims/settings', {
        method: 'PUT',
        body: JSON.stringify(settingsForm),
      });
      setFeedback({ type: 'success', text: res?.message || 'KRA eTIMS device settings saved.' });
      await fetchEtimsData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to save KRA eTIMS settings.' });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCreateTaxCode = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingTaxCode(true);
      setFeedback(null);
      await apiClient('/api/payments/etims/tax-codes', {
        method: 'POST',
        body: JSON.stringify({
          code: taxCodeForm.code.trim(),
          label: taxCodeForm.label.trim(),
          ratePercent: taxCodeForm.ratePercent === '' ? 0 : Number(taxCodeForm.ratePercent),
          appliesTo: taxCodeForm.appliesTo.trim() || null,
        }),
      });
      setTaxCodeForm({ code: '', label: '', ratePercent: '', appliesTo: '' });
      setFeedback({ type: 'success', text: 'Tax classification code saved to tenant registry.' });
      await fetchEtimsData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to save tax code.' });
    } finally {
      setSavingTaxCode(false);
    }
  };

  const handleArchiveTaxCode = async (id: number) => {
    try {
      await apiClient(`/api/payments/etims/tax-codes/${id}`, { method: 'DELETE' });
      await fetchEtimsData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to archive tax code.' });
    }
  };

  const handleTransmitSale = async (saleId: number) => {
    try {
      setTransmittingSaleId(saleId);
      setFeedback(null);
      const res = await apiClient(`/api/payments/etims/transmit/${saleId}`, {
        method: 'POST',
      });
      setFeedback({ type: 'success', text: res?.message || 'Invoice fiscalized via KRA eTIMS.' });
      await fetchEtimsData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to transmit to KRA eTIMS.' });
      await fetchEtimsData();
    } finally {
      setTransmittingSaleId(null);
    }
  };

  const handleIssueCreditNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creditNoteTarget?.etimsId) return;
    try {
      setIssuingCn(true);
      setFeedback(null);
      const res = await apiClient(
        `/api/payments/etims/invoices/${creditNoteTarget.etimsId}/credit-note`,
        {
          method: 'POST',
          body: JSON.stringify({ reason: creditNoteReason.trim() }),
        }
      );
      setCreditNoteTarget(null);
      setCreditNoteReason('');
      setFeedback({ type: 'success', text: res?.message || 'eTIMS Credit Note issued.' });
      await fetchEtimsData();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to issue eTIMS Credit Note.' });
    } finally {
      setIssuingCn(false);
    }
  };

  const formatKES = (val: number) =>
    `KES ${Number(val || 0).toLocaleString('en-KE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <p className="text-[11px] font-bold text-gray-400 tracking-wide mb-1">
            Enterprise Control <span className="mx-1">&rsaquo;</span>{' '}
            <span className="text-[#041F56]">Statutory Fiscal Compliance</span>
          </p>
          <div className="flex items-center gap-2.5">
            <Landmark className="w-6 h-6 text-[#0554F4] shrink-0" />
            <h1 className="text-2xl sm:text-3xl font-black text-[#041F56] tracking-tight">
              Statutory Tax Ledger &amp; KRA eTIMS Fiscal Compliance
            </h1>
          </div>
          <p className="text-[#176E84] text-xs sm:text-sm mt-1">
            Multi-period pharmacy Output VAT &amp; Exempt medicine accounting, B2B Input Tax deductions, iTax VAT-3 export, and eTIMS OSCU/VSCU receipts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full xl:w-auto">
          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
          >
            <option value="ALL">All Branch Locations ({branches.length})</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>

          <select
            value={periodType}
            onChange={(e) => setPeriodType(e.target.value as any)}
            className="px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
          >
            <option value="MONTHLY">Monthly Return</option>
            <option value="QUARTERLY">Quarterly Return</option>
            <option value="ANNUAL">Annual Return</option>
          </select>

          {periodType === 'MONTHLY' && (
            <select
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className="px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
            >
              {MONTH_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          )}

          {periodType === 'QUARTERLY' && (
            <select
              value={quarter}
              onChange={(e) => setQuarter(Number(e.target.value))}
              className="px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
            >
              <option value={1}>Q1 (Jan – Mar)</option>
              <option value={2}>Q2 (Apr – Jun)</option>
              <option value={3}>Q3 (Jul – Sep)</option>
              <option value={4}>Q4 (Oct – Dec)</option>
            </select>
          )}

          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-mono font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                FY {y}
              </option>
            ))}
          </select>

          <button
            type="button"
            disabled={exporting}
            onClick={handleExportItaxCsv}
            className="px-4 py-2.5 bg-[#041F56] hover:bg-slate-900 text-white rounded-xl text-xs font-bold shadow-sm transition-all inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            {exporting ? 'Exporting...' : 'Export iTax CSV'}
          </button>

          <button
            type="button"
            onClick={fetchEtimsData}
            title="Refresh statutory ledger"
            className="p-2.5 bg-white hover:bg-gray-50 text-gray-600 border border-gray-200 rounded-xl transition-all"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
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
          <button type="button" onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4 Pharmacy Statutory KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 w-full">
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              OUTPUT VAT (SALES)
            </span>
            <h2 className="text-2xl font-black text-[#041F56] tracking-tight font-mono mt-2">
              {formatKES(summary.outputVat)}
            </h2>
            <p className="text-[11px] font-bold text-[#176E84] mt-1">
              From {summary.settledSalesCount} Settled Sales
            </p>
          </div>
          <div className="p-3 bg-blue-50 text-[#0554F4] rounded-2xl shrink-0">
            <Receipt className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              INPUT VAT (DEDUCTIONS)
            </span>
            <h2 className="text-2xl font-black text-purple-700 tracking-tight font-mono mt-2">
              {formatKES(summary.deductibleInputVat)}
            </h2>
            <p className="text-[11px] font-bold text-purple-600/80 mt-1">
              From {summary.inputTaxBillCount} Vendor &amp; ETR Bills
            </p>
          </div>
          <div className="p-3 bg-purple-50 text-purple-700 rounded-2xl shrink-0">
            <FileText className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              NET PAYABLE VAT
            </span>
            <h2
              className={`text-2xl font-black tracking-tight font-mono mt-2 ${
                summary.netPayableVat >= 0 ? 'text-rose-600' : 'text-emerald-600'
              }`}
            >
              {formatKES(summary.netPayableVat)}
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">
              {summary.netPayableVat >= 0 ? 'Statutory KRA Liability' : 'Input VAT Credit Carried Forward'}
            </p>
          </div>
          <div className="p-3 bg-rose-50 text-rose-600 rounded-2xl shrink-0">
            <Landmark className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              EXEMPT / ZERO-RATED MEDICINES
            </span>
            <h2 className="text-2xl font-black text-[#176E84] tracking-tight font-mono mt-2">
              {formatKES(summary.exemptSalesBase)}
            </h2>
            <p className="text-[11px] font-bold text-[#176E84]/80 mt-1">
              Non-VAT Essential Pharmaceuticals
            </p>
          </div>
          <div className="p-3 bg-teal-50 text-[#176E84] rounded-2xl shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* 3 Navigation Sub-Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-2xl shadow-sm border border-gray-100">
        <button
          type="button"
          onClick={() => setActiveTab('RECONCILIATION')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all inline-flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'RECONCILIATION'
              ? 'bg-[#F5F8FE] text-[#0554F4] border border-blue-100 shadow-sm'
              : 'text-gray-600 hover:bg-gray-50'
          }`}
        >
          <Receipt className="w-4 h-4" /> Statutory VAT Return Reconciliation
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('FEED')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all inline-flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'FEED'
              ? 'bg-[#F5F8FE] text-[#0554F4] border border-blue-100 shadow-sm'
              : 'text-gray-600 hover:bg-gray-50'
          }`}
        >
          <Cpu className="w-4 h-4" /> eTIMS Electronic Transmission Feed ({transmissionFeed.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('SETTINGS')}
          className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all inline-flex items-center gap-2 whitespace-nowrap ${
            activeTab === 'SETTINGS'
              ? 'bg-[#F5F8FE] text-[#0554F4] border border-blue-100 shadow-sm'
              : 'text-gray-600 hover:bg-gray-50'
          }`}
        >
          <Settings className="w-4 h-4" /> Tax Codes &amp; KRA Device Settings
        </button>
      </div>

      {/* TAB 1: STATUTORY VAT RETURN RECONCILIATION */}
      {activeTab === 'RECONCILIATION' && (
        <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 space-y-6 w-full">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-4 border-b border-gray-100">
            <div>
              <h2 className="text-xs font-black text-[#041F56] uppercase tracking-wider">
                KRA STATUTORY RETURN AUDIT &amp; BALANCING COMPUTATION
              </h2>
              <p className="text-xs text-gray-500 mt-1">
                Period: <span className="font-mono font-bold text-[#041F56]">{periodLabel || '—'}</span>{' '}
                &bull; Business PIN:{' '}
                <span className="font-mono font-bold text-[#041F56]">
                  {businessPin || 'Not Configured (Set in Tab 3)'}
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {dueDate && (
                <span className="px-3 py-1.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] font-mono font-bold text-amber-800 inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" /> Due: {dueDate}
                </span>
              )}
              <span className="px-3 py-1.5 bg-[#F5F8FE] border border-blue-100 rounded-xl text-[11px] font-bold text-[#0554F4]">
                Kenya VAT Act 2013 &amp; eTIMS
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Panel 1: Output Tax Liability */}
            <div className="p-6 rounded-2xl border border-gray-100 bg-gray-50/40 space-y-4">
              <h3 className="text-xs font-black text-[#041F56] uppercase tracking-wider">
                1. OUTPUT TAX LIABILITY (PHARMACY SALES)
              </h3>
              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between py-1.5 border-b border-gray-100">
                  <span className="text-gray-600 font-medium">Gross Sales Billed:</span>
                  <span className="font-mono font-black text-[#041F56]">
                    {formatKES(summary.grossSalesBilled)}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-gray-100">
                  <span className="text-gray-600 font-medium">Exempt / Zero-Rated Medicines:</span>
                  <span className="font-mono font-bold text-[#176E84]">
                    {formatKES(summary.exemptSalesBase)}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-gray-100">
                  <span className="text-gray-600 font-medium">Net Taxable Retail Base:</span>
                  <span className="font-mono font-bold text-gray-800">
                    {formatKES(summary.taxableSalesBase)}
                  </span>
                </div>
                {summary.creditNoteVat > 0 && (
                  <div className="flex justify-between py-1.5 border-b border-gray-100">
                    <span className="text-gray-600 font-medium">Less: Fiscalized Credit Note VAT:</span>
                    <span className="font-mono font-bold text-emerald-600">
                      - {formatKES(summary.creditNoteVat)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between pt-2 font-black">
                  <span className="text-[#041F56]">Net Output VAT Payable:</span>
                  <span className="font-mono text-[#0554F4]">{formatKES(summary.outputVat)}</span>
                </div>
              </div>
            </div>

            {/* Panel 2: Input Tax Deductions */}
            <div className="p-6 rounded-2xl border border-gray-100 bg-gray-50/40 space-y-4">
              <h3 className="text-xs font-black text-[#041F56] uppercase tracking-wider">
                2. INPUT TAX DEDUCTIONS (B2B PURCHASES &amp; ETR EXPENSES)
              </h3>
              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between py-1.5 border-b border-gray-100">
                  <span className="text-gray-600 font-medium">
                    Total B2B Purchases &amp; Expenses ({summary.totalInputDocumentCount} Docs):
                  </span>
                  <span className="font-mono font-black text-[#041F56]">
                    {formatKES(summary.totalPurchasesBilled)}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-gray-100">
                  <span className="text-gray-600 font-medium">Deductible Input VAT:</span>
                  <span className="font-mono font-bold text-purple-700">
                    - {formatKES(summary.deductibleInputVat)}
                  </span>
                </div>
                <div className="flex justify-between pt-2 font-black">
                  <span className="text-[#041F56]">
                    {summary.netPayableVat >= 0
                      ? 'Net VAT Payable to KRA:'
                      : 'Net VAT Credit Balance:'}
                  </span>
                  <span
                    className={`font-mono ${
                      summary.netPayableVat >= 0 ? 'text-rose-600' : 'text-emerald-600'
                    }`}
                  >
                    {formatKES(summary.netPayableVat)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: eTIMS ELECTRONIC TRANSMISSION FEED */}
      {activeTab === 'FEED' && (
        <div className="space-y-4">
          {!deviceSettings.isConfigured && (
            <div className="bg-amber-50/90 border border-amber-200 rounded-2xl p-4 flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900 space-y-1">
                <p className="font-black">KRA eTIMS OSCU/VSCU Credentials Required for Live Fiscalization</p>
                <p className="text-amber-800">
                  Missing configuration:{' '}
                  <span className="font-mono font-bold">
                    {deviceSettings.missingFields.join(', ')}
                  </span>
                  . Configure your pharmacy&apos;s OSCU/VSCU device under{' '}
                  <button
                    type="button"
                    onClick={() => setActiveTab('SETTINGS')}
                    className="underline font-bold text-[#041F56]"
                  >
                    Tax Codes &amp; KRA Device Settings
                  </button>{' '}
                  to transmit live receipts.
                </p>
              </div>
            </div>
          )}

          <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
            <div className="w-full overflow-x-auto">
              <table className="w-full min-w-[1180px] divide-y divide-gray-100 text-left">
                <thead className="bg-gray-50/80">
                  <tr>
                    <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider whitespace-nowrap">
                      INTERNAL INVOICE #
                    </th>
                    <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider whitespace-nowrap">
                      TYPE
                    </th>
                    <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider whitespace-nowrap">
                      KRA CU RECEIPT #
                    </th>
                    <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider whitespace-nowrap">
                      CUSTOMER / PIN
                    </th>
                    <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider text-right whitespace-nowrap">
                      EXEMPT / ZERO
                    </th>
                    <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider text-right whitespace-nowrap">
                      OUTPUT VAT
                    </th>
                    <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider text-right whitespace-nowrap">
                      TOTAL (KES)
                    </th>
                    <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider whitespace-nowrap">
                      TRANSMISSION STATUS
                    </th>
                    <th className="px-6 py-4 text-[11px] font-black text-[#176E84] uppercase tracking-wider text-right whitespace-nowrap">
                      ACTION
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-xs font-medium">
                  {loading ? (
                    <tr>
                      <td colSpan={9} className="px-6 py-16 text-center text-gray-400 animate-pulse">
                        Loading KRA eTIMS transmission queue...
                      </td>
                    </tr>
                  ) : transmissionFeed.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-6 py-16 text-center text-gray-400">
                        No POS sales or fiscalized invoices found for period {periodLabel}.
                      </td>
                    </tr>
                  ) : (
                    transmissionFeed.map((row) => {
                      const isCreditNote = row.documentType === 'CREDIT_NOTE';
                      return (
                        <tr key={row.id} className="hover:bg-gray-50/60 transition-colors">
                          <td className="px-6 py-4 whitespace-nowrap">
                            <p className="font-mono font-bold text-[#041F56]">
                              {row.internalInvoiceNumber}
                            </p>
                            <p className="text-[10px] font-mono text-gray-400">
                              {row.createdAt ? new Date(row.createdAt).toLocaleString('en-KE') : '—'}
                            </p>
                          </td>

                          <td className="px-6 py-4 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                                isCreditNote
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                  : 'bg-blue-50 text-[#0554F4] border border-blue-100'
                              }`}
                            >
                              {isCreditNote ? 'Credit Note' : 'Sale Invoice'}
                            </span>
                          </td>

                          <td className="px-6 py-4 font-mono font-bold text-gray-700 whitespace-nowrap">
                            {row.etimsCuInvoiceNumber || '—'}
                          </td>

                          <td className="px-6 py-4">
                            <p className="font-bold text-gray-800">{row.customerName || '—'}</p>
                            {row.customerPin && (
                              <p className="text-[10px] font-mono text-gray-400">
                                PIN: {row.customerPin}
                              </p>
                            )}
                          </td>

                          <td className="px-6 py-4 text-right font-mono text-[#176E84] whitespace-nowrap">
                            {formatKES(row.exemptAmount)}
                          </td>

                          <td className="px-6 py-4 text-right font-mono font-bold text-[#0554F4] whitespace-nowrap">
                            {isCreditNote ? '-' : ''}
                            {formatKES(row.vatAmount)}
                          </td>

                          <td className="px-6 py-4 text-right font-mono font-black text-[#041F56] whitespace-nowrap">
                            {isCreditNote ? '-' : ''}
                            {formatKES(row.totalAmount)}
                          </td>

                          <td className="px-6 py-4 whitespace-nowrap">
                            {row.transmissionStatus === 'TRANSMITTED' && (
                              <span className="px-2.5 py-1 inline-flex items-center gap-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <CheckCircle2 className="w-3 h-3" /> TRANSMITTED
                              </span>
                            )}
                            {row.transmissionStatus === 'PENDING' && (
                              <span className="px-2.5 py-1 inline-flex items-center gap-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                <Clock className="w-3 h-3" /> PENDING TRANSMISSION
                              </span>
                            )}
                            {row.transmissionStatus === 'FAILED' && (
                              <div>
                                <span className="px-2.5 py-1 inline-flex items-center gap-1 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                  <AlertCircle className="w-3 h-3" /> FAILED
                                </span>
                                {row.kraResultMsg && (
                                  <p className="text-[10px] text-rose-600 mt-1 max-w-[200px] truncate">
                                    {row.kraResultMsg}
                                  </p>
                                )}
                              </div>
                            )}
                          </td>

                          <td className="px-6 py-4 text-right whitespace-nowrap">
                            {row.documentType === 'SALE_INVOICE' &&
                              row.transmissionStatus !== 'TRANSMITTED' &&
                              row.saleId && (
                                <button
                                  type="button"
                                  disabled={transmittingSaleId === row.saleId}
                                  onClick={() => handleTransmitSale(row.saleId!)}
                                  className="px-3.5 py-1.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                                >
                                  <Send className="w-3 h-3" />
                                  {transmittingSaleId === row.saleId ? 'Transmitting...' : 'Transmit to KRA'}
                                </button>
                              )}

                            {row.documentType === 'SALE_INVOICE' &&
                              row.transmissionStatus === 'TRANSMITTED' &&
                              row.etimsId && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCreditNoteTarget(row);
                                    setCreditNoteReason('');
                                  }}
                                  className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-lg text-[11px] font-bold inline-flex items-center gap-1"
                                >
                                  <RotateCcw className="w-3 h-3" /> Issue Credit Note
                                </button>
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
        </div>
      )}

      {/* TAB 3: TAX CODES & KRA DEVICE SETTINGS */}
      {activeTab === 'SETTINGS' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 w-full">
          {/* KRA OSCU/VSCU Device Settings Card */}
          <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 space-y-5">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-base font-black text-[#041F56]">
                  KRA eTIMS OSCU / VSCU Device Configuration
                </h2>
                <p className="text-xs text-[#176E84] mt-0.5">
                  Tenant-isolated fiscal device credentials stored securely in PostgreSQL
                </p>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-[10px] font-black uppercase border ${
                  deviceSettings.isConfigured
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {deviceSettings.isConfigured ? 'Ready' : 'Setup Pending'}
              </span>
            </div>

            <form onSubmit={handleSaveDeviceSettings} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Pharmacy KRA PIN *
                  </label>
                  <input
                    required
                    type="text"
                    value={settingsForm.kraPin}
                    onChange={(e) => setSettingsForm({ ...settingsForm, kraPin: e.target.value })}
                    placeholder="11-character KRA PIN"
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-mono font-bold text-gray-900 uppercase outline-none focus:ring-2 focus:ring-[#0554F4]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Integration Mode *
                  </label>
                  <select
                    value={settingsForm.oscuVscuMode}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        oscuVscuMode: e.target.value as 'OSCU' | 'VSCU',
                      })
                    }
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-bold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    <option value="OSCU">OSCU (Online Sales Control Unit)</option>
                    <option value="VSCU">VSCU (Virtual Sales Control Unit)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Registered Pharmacy Business Name
                </label>
                <input
                  type="text"
                  value={settingsForm.businessName}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, businessName: e.target.value })
                  }
                  placeholder="Legal taxpayer name registered with KRA"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    KRA Branch ID (bhfId) *
                  </label>
                  <input
                    required
                    type="text"
                    value={settingsForm.bhfId}
                    onChange={(e) => setSettingsForm({ ...settingsForm, bhfId: e.target.value })}
                    placeholder="e.g. 00 for Head Office"
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-mono font-bold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Control Unit Serial #
                  </label>
                  <input
                    type="text"
                    value={settingsForm.deviceSerialNumber}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, deviceSerialNumber: e.target.value })
                    }
                    placeholder="OSCU / VSCU serial number"
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-mono font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  eTIMS OSCU / VSCU API Base URL *
                </label>
                <input
                  required
                  type="url"
                  value={settingsForm.apiBaseUrl}
                  onChange={(e) => setSettingsForm({ ...settingsForm, apiBaseUrl: e.target.value })}
                  placeholder="https://etims-api.kra.go.ke/etims-api"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-mono font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  CMC Communication Key {deviceSettings.hasCmcKey ? `(Saved: ${deviceSettings.maskedCmcKey})` : '*'}
                </label>
                <input
                  required={!deviceSettings.hasCmcKey}
                  type="password"
                  value={settingsForm.cmcKey}
                  onChange={(e) => setSettingsForm({ ...settingsForm, cmcKey: e.target.value })}
                  placeholder={
                    deviceSettings.hasCmcKey
                      ? 'Leave blank to keep existing key'
                      : 'Enter KRA OSCU initialization cmcKey'
                  }
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-mono font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div className="flex justify-end pt-3 border-t border-gray-100">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="px-6 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 disabled:opacity-50"
                >
                  {savingSettings ? 'Saving Configuration...' : 'Save KRA Device Settings'}
                </button>
              </div>
            </form>
          </div>

          {/* Tenant-Managed Tax Classification Codes Card */}
          <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 space-y-5">
            <div className="pb-4 border-b border-gray-100">
              <h2 className="text-base font-black text-[#041F56]">
                Tenant Tax Classification Codes
              </h2>
              <p className="text-xs text-[#176E84] mt-0.5">
                Define your pharmacy&apos;s KRA tax bands (e.g. Exempt Pharmaceuticals, Zero-Rated, Standard VAT) in PostgreSQL
              </p>
            </div>

            <form
              onSubmit={handleCreateTaxCode}
              className="p-4 bg-[#F5F8FE] border border-blue-100 rounded-2xl space-y-3"
            >
              <p className="text-[11px] font-black text-[#041F56] uppercase tracking-wider">
                Add / Update Tax Classification
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  required
                  type="text"
                  value={taxCodeForm.code}
                  onChange={(e) => setTaxCodeForm({ ...taxCodeForm, code: e.target.value })}
                  placeholder="KRA Code (A, B, C...)"
                  className="px-3 py-2 border border-blue-200 rounded-xl text-xs font-mono font-bold bg-white text-gray-900 uppercase outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
                <input
                  required
                  type="text"
                  value={taxCodeForm.label}
                  onChange={(e) => setTaxCodeForm({ ...taxCodeForm, label: e.target.value })}
                  placeholder="Classification Label"
                  className="px-3 py-2 border border-blue-200 rounded-xl text-xs font-semibold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
                <input
                  required
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={taxCodeForm.ratePercent}
                  onChange={(e) => setTaxCodeForm({ ...taxCodeForm, ratePercent: e.target.value })}
                  placeholder="Rate %"
                  className="px-3 py-2 border border-blue-200 rounded-xl text-xs font-mono font-bold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={taxCodeForm.appliesTo}
                  onChange={(e) => setTaxCodeForm({ ...taxCodeForm, appliesTo: e.target.value })}
                  placeholder="Product scope (e.g. Prescription Medicines, OTC Cosmetics)"
                  className="flex-1 px-3 py-2 border border-blue-200 rounded-xl text-xs bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
                <button
                  type="submit"
                  disabled={savingTaxCode}
                  className="px-4 py-2 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {savingTaxCode ? 'Saving...' : 'Save Code'}
                </button>
              </div>
            </form>

            <div className="space-y-2.5 max-h-80 overflow-y-auto">
              {taxCodes.length === 0 ? (
                <p className="text-xs text-gray-400 text-center py-8">
                  No KRA tax codes configured for this tenant yet. Add your pharmacy&apos;s applicable tax classifications above.
                </p>
              ) : (
                taxCodes.map((tc) => (
                  <div
                    key={tc.id}
                    className="flex justify-between items-center p-3.5 rounded-2xl border border-gray-100 bg-gray-50/70 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-100 font-mono font-black text-[#0554F4]">
                          {tc.code}
                        </span>
                        <span className="font-bold text-[#041F56]">{tc.label}</span>
                      </div>
                      {tc.appliesTo && (
                        <p className="text-[11px] text-gray-500 mt-1">{tc.appliesTo}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono font-black text-[#176E84]">{tc.ratePercent}%</span>
                      <button
                        type="button"
                        onClick={() => handleArchiveTaxCode(tc.id)}
                        title="Archive tax code"
                        className="text-gray-400 hover:text-rose-600 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ISSUE POST-FISCALIZATION eTIMS CREDIT NOTE MODAL */}
      {creditNoteTarget && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-black text-[#041F56]">Issue KRA eTIMS Credit Note</h2>
                <p className="text-xs text-[#176E84] mt-0.5">
                  Reverses {creditNoteTarget.internalInvoiceNumber} while preserving the original fiscalized record
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreditNoteTarget(null)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleIssueCreditNote} className="space-y-4">
              <div className="p-4 bg-gray-50 border border-gray-200 rounded-2xl space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-gray-500">Original KRA CU #</span>
                  <span className="font-mono font-bold text-[#041F56]">
                    {creditNoteTarget.etimsCuInvoiceNumber || '—'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Reversible Output VAT</span>
                  <span className="font-mono font-bold text-rose-600">
                    {formatKES(creditNoteTarget.vatAmount)}
                  </span>
                </div>
                <div className="flex justify-between font-black text-[#041F56]">
                  <span>Total Credit Note Value</span>
                  <span className="font-mono">{formatKES(creditNoteTarget.totalAmount)}</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Statutory Credit Note Reason *
                </label>
                <input
                  required
                  minLength={5}
                  type="text"
                  value={creditNoteReason}
                  onChange={(e) => setCreditNoteReason(e.target.value)}
                  placeholder="Enter statutory reason for reversal"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setCreditNoteTarget(null)}
                  className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={issuingCn}
                  className="px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold shadow-md disabled:opacity-50"
                >
                  {issuingCn ? 'Transmitting...' : 'Transmit Credit Note'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}