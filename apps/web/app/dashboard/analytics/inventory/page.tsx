'use client';

import { useState, useEffect, useCallback, JSX } from 'react';
import { apiClient } from '@/lib/apiClient';
import {
  Boxes,
  Download,
  RefreshCw,
  Search,
  AlertCircle,
  CheckCircle2,
  ShieldAlert,
  Pencil,
  X,
} from 'lucide-react';

interface BranchOption {
  id: number;
  name: string;
}

interface InventoryKpis {
  totalAssetValuation: number;
  catalogSkusCount: number;
  stockDepletionsCount: number;
  reorderWarningsCount: number;
  adequateInventoryCount: number;
  writeOffLossAmount: number;
  writeOffEventsCount: number;
}

interface ExpiryRadarBatch {
  batchId: number;
  medicineId: number;
  medicineName: string;
  batchNumber: string;
  categoryName: string;
  quantity: number;
  unitCost: number;
  valueAtRisk: number;
  expiryDate: string;
  daysRemaining: number;
  batchStatus: string;
}

interface CategoryCapitalization {
  categoryName: string;
  skuCount: number;
  totalUnits: number;
  valuation: number;
}

interface StockLedgerRow {
  medicineId: number;
  medicineName: string;
  sku: string | null;
  strength: string | null;
  categoryName: string;
  physicalStock: number;
  baseUnit: string;
  unitCost: number;
  bookValue: number;
  reorderLevel: number;
  stockStatus: 'DEPLETED' | 'REORDER_URGENTLY' | 'ADEQUATE';
  storageCondition: string;
  activeBatchCount: number;
}

interface WriteOffRecord {
  id: number;
  medicineName: string;
  batchNumber: string | null;
  actionType: string;
  quantity: number;
  unitCost: number;
  totalLoss: number;
  reason: string | null;
  recordedByName: string | null;
  createdAt: string;
}

function getDefaultDateRange() {
  const now = new Date();
  const end = now.toISOString().slice(0, 10);
  const startDt = new Date(now.getFullYear(), now.getMonth(), 1);
  const start = startDt.toISOString().slice(0, 10);
  return { start, end };
}

export default function InventoryValuationAnalyticsPage(): JSX.Element {
  const defaults = getDefaultDateRange();

  const [startDate, setStartDate] = useState(defaults.start);
  const [endDate, setEndDate] = useState(defaults.end);
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [branchId, setBranchId] = useState('ALL');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [kpis, setKpis] = useState<InventoryKpis>({
    totalAssetValuation: 0,
    catalogSkusCount: 0,
    stockDepletionsCount: 0,
    reorderWarningsCount: 0,
    adequateInventoryCount: 0,
    writeOffLossAmount: 0,
    writeOffEventsCount: 0,
  });
  const [expiryRadar, setExpiryRadar] = useState<ExpiryRadarBatch[]>([]);
  const [capitalization, setCapitalization] = useState<CategoryCapitalization[]>([]);
  const [stockLedger, setStockLedger] = useState<StockLedgerRow[]>([]);
  const [writeOffRecords, setWriteOffRecords] = useState<WriteOffRecord[]>([]);

  // Stock-on-Hand Ledger Filters
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ADEQUATE' | 'REORDER_URGENTLY' | 'DEPLETED'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  // Batch Quarantine / Write-Off Modal State
  const [dispositionBatch, setDispositionBatch] = useState<ExpiryRadarBatch | null>(null);
  const [dispositionAction, setDispositionAction] = useState<'QUARANTINE' | 'WRITE_OFF'>('QUARANTINE');
  const [dispositionReason, setDispositionReason] = useState('');
  const [dispositionBusy, setDispositionBusy] = useState(false);

  // Reorder Level (Par Min) Update Modal State
  const [editingReorderItem, setEditingReorderItem] = useState<StockLedgerRow | null>(null);
  const [reorderInput, setReorderInput] = useState('');
  const [savingReorder, setSavingReorder] = useState(false);

  const fetchInventoryAnalytics = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({
        startDate,
        endDate,
        branchId,
        category: categoryFilter,
      });
      const data = await apiClient(`/api/reports/analytics/inventory?${params.toString()}`);
      if (data) {
        setBranches(Array.isArray(data.branches) ? data.branches : []);
        setCategories(Array.isArray(data.categories) ? data.categories : []);
        if (data.kpis) setKpis(data.kpis);
        setExpiryRadar(Array.isArray(data.expiryRadar) ? data.expiryRadar : []);
        setCapitalization(Array.isArray(data.capitalizationByCategory) ? data.capitalizationByCategory : []);
        setStockLedger(Array.isArray(data.stockLedger) ? data.stockLedger : []);
        setWriteOffRecords(Array.isArray(data.writeOffRecords) ? data.writeOffRecords : []);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load pharmacy inventory valuation analytics.');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, branchId, categoryFilter]);

  useEffect(() => {
    fetchInventoryAnalytics();
  }, [fetchInventoryAnalytics]);

  const triggerCsvDownload = async (
    filename: string,
    auditName: string,
    headers: string[],
    rows: (string | number)[][]
  ) => {
    if (rows.length === 0) return;

    const csv = [
      headers.map((h) => `"${String(h).replace(/"/g, '""')}"`).join(','),
      ...rows.map((r) =>
        r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')
      ),
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    try {
      await apiClient('/api/reports/analytics/inventory/export-audit', {
        method: 'POST',
        body: JSON.stringify({
          reportName: auditName,
          rowCount: rows.length,
          startDate,
          endDate,
          branchId: branchId === 'ALL' ? null : Number(branchId),
        }),
      });
    } catch {
      // Non-blocking audit sync
    }
  };

  const handleExportStockCsv = () => {
    triggerCsvDownload(
      `SmartCare_Stock_On_Hand_${endDate}.csv`,
      'Pharmacy Stock-on-Hand Valuation Ledger',
      [
        'Medicine Name',
        'SKU',
        'Category',
        'Physical Stock',
        'Base Unit',
        'Unit Cost (KES)',
        'Book Value (KES)',
        'Reorder Level',
        'Status',
        'Storage Condition',
      ],
      visibleLedger.map((r) => [
        r.medicineName,
        r.sku || '',
        r.categoryName,
        r.physicalStock,
        r.baseUnit,
        r.unitCost.toFixed(2),
        r.bookValue.toFixed(2),
        r.reorderLevel,
        r.stockStatus,
        r.storageCondition,
      ])
    );
  };

  const handleExportExpiryRadarCsv = () => {
    triggerCsvDownload(
      `SmartCare_Critical_Batch_Expiry_${endDate}.csv`,
      'Critical Batch Expiry Radar (90-Day FEFO)',
      ['Medicine Name', 'Batch Number', 'Category', 'Quantity', 'Expiry Date', 'Days Remaining', 'Value at Risk (KES)', 'Status'],
      expiryRadar.map((b) => [
        b.medicineName,
        b.batchNumber,
        b.categoryName,
        b.quantity,
        b.expiryDate,
        b.daysRemaining,
        b.valueAtRisk.toFixed(2),
        b.batchStatus,
      ])
    );
  };

  const handleExportWriteOffsCsv = () => {
    triggerCsvDownload(
      `SmartCare_Expiry_WriteOffs_${startDate}_to_${endDate}.csv`,
      'Pharmacy Expiry & Write-Off Loss Ledger',
      ['Date', 'Medicine Name', 'Batch #', 'Action', 'Quantity', 'Unit Cost (KES)', 'Total Loss (KES)', 'Reason', 'Recorded By'],
      writeOffRecords.map((w) => [
        w.createdAt ? new Date(w.createdAt).toISOString().slice(0, 10) : '',
        w.medicineName,
        w.batchNumber || '',
        w.actionType,
        w.quantity,
        w.unitCost.toFixed(2),
        w.totalLoss.toFixed(2),
        w.reason || '',
        w.recordedByName || '',
      ])
    );
  };

  const handleSubmitBatchDisposition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispositionBatch) return;
    try {
      setDispositionBusy(true);
      setFeedback(null);
      const res = await apiClient(
        `/api/reports/analytics/inventory/batches/${dispositionBatch.batchId}/disposition`,
        {
          method: 'POST',
          body: JSON.stringify({
            actionType: dispositionAction,
            reason: dispositionReason.trim(),
          }),
        }
      );
      setDispositionBatch(null);
      setDispositionReason('');
      setFeedback({ type: 'success', text: res?.message || 'Batch disposition updated.' });
      await fetchInventoryAnalytics();
    } catch (err: any) {
      alert(err.message || 'Failed to update batch disposition.');
    } finally {
      setDispositionBusy(false);
    }
  };

  const handleSaveReorderLevel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReorderItem) return;
    try {
      setSavingReorder(true);
      setFeedback(null);
      const res = await apiClient('/api/reports/analytics/inventory/reorder-level', {
        method: 'PATCH',
        body: JSON.stringify({
          medicineId: editingReorderItem.medicineId,
          reorderLevel: Number(reorderInput),
        }),
      });
      setEditingReorderItem(null);
      setReorderInput('');
      setFeedback({ type: 'success', text: res?.message || 'Reorder level updated.' });
      await fetchInventoryAnalytics();
    } catch (err: any) {
      alert(err.message || 'Failed to update reorder level.');
    } finally {
      setSavingReorder(false);
    }
  };

  const visibleLedger = stockLedger.filter((row) => {
    if (statusFilter !== 'ALL' && row.stockStatus !== statusFilter) return false;
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      row.medicineName.toLowerCase().includes(q) ||
      (row.sku || '').toLowerCase().includes(q) ||
      row.categoryName.toLowerCase().includes(q) ||
      row.storageCondition.toLowerCase().includes(q)
    );
  });

  const maxCategoryValuation = Math.max(...capitalization.map((c) => c.valuation), 1);

  const formatKES = (val: number, decimals = 2) =>
    `KES ${Number(val || 0).toLocaleString('en-KE', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })}`;

  const renderExpiryLabel = (days: number) => {
    if (days < 0) return `Expired ${Math.abs(days)}d ago`;
    if (days === 0) return 'Expired Today';
    return `${days} days left`;
  };

  const renderStockStatusBadge = (status: StockLedgerRow['stockStatus']) => {
    if (status === 'DEPLETED') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
          Depleted
        </span>
      );
    }
    if (status === 'REORDER_URGENTLY') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
          Reorder Urgently
        </span>
      );
    }
    return (
      <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
        Adequate
      </span>
    );
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <p className="text-[11px] font-bold text-gray-400 tracking-wide mb-1">
            Enterprise Control <span className="mx-1">&rsaquo;</span> Reporting Hub{' '}
            <span className="mx-1">&rsaquo;</span>{' '}
            <span className="text-[#041F56]">Inventory Valuation &amp; Expiry</span>
          </p>
          <div className="flex items-center gap-2.5">
            <Boxes className="w-6 h-6 text-[#0554F4] shrink-0" />
            <h1 className="text-2xl sm:text-3xl font-black text-[#041F56] tracking-tight">
              Inventory Valuation &amp; Depletion Analysis
            </h1>
          </div>
          <p className="text-[#176E84] text-xs sm:text-sm mt-1">
            Audit pharmaceutical asset valuations, stock-out vulnerabilities, FEFO batch expiration dates, and expiry/damage write-offs.
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full lg:w-auto">
          <button
            type="button"
            disabled={visibleLedger.length === 0 || loading}
            onClick={handleExportStockCsv}
            className="flex-1 lg:flex-none px-4 py-2.5 bg-white hover:bg-gray-50 text-[#041F56] border border-gray-200 rounded-xl text-xs font-bold shadow-sm transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-[#0554F4]" /> Export Stock (CSV)
          </button>

          <button
            type="button"
            onClick={fetchInventoryAnalytics}
            title="Refresh inventory valuation"
            className="p-2.5 bg-white hover:bg-gray-50 text-gray-600 border border-gray-200 rounded-xl transition-all"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 flex flex-col md:flex-row flex-wrap items-stretch md:items-center gap-3 w-full">
        <div className="flex items-center gap-2 bg-gray-50/80 border border-gray-200 rounded-xl px-3 py-1.5">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="bg-transparent text-xs font-mono font-bold text-[#041F56] outline-none"
          />
          <span className="text-gray-400 font-bold">-</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="bg-transparent text-xs font-mono font-bold text-[#041F56] outline-none"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-4 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
        >
          <option value="ALL">All Medicine Categories ({categories.length})</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <select
          value={branchId}
          onChange={(e) => setBranchId(e.target.value)}
          className="px-4 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
        >
          <option value="ALL">All Branch Warehouses ({branches.length})</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </div>

      {/* Error & Feedback Notices */}
      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs font-bold text-rose-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-xs font-bold ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 5 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 w-full">
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
            TOTAL ASSET VALUATION
          </span>
          <h2 className="text-xl font-black text-[#041F56] tracking-tight font-mono mt-1.5 truncate">
            {formatKES(kpis.totalAssetValuation, 0)}
          </h2>
          <p className="text-[11px] font-bold text-gray-400 mt-1">
            {kpis.catalogSkusCount} Catalog SKUs
          </p>
        </div>

        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
            STOCK DEPLETIONS
          </span>
          <h2 className="text-xl font-black text-rose-600 tracking-tight font-mono mt-1.5">
            {kpis.stockDepletionsCount}
          </h2>
          <p className="text-[11px] font-bold text-rose-500 mt-1">Zero Stock Level</p>
        </div>

        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
            REORDER WARNINGS
          </span>
          <h2 className="text-xl font-black text-amber-600 tracking-tight font-mono mt-1.5">
            {kpis.reorderWarningsCount}
          </h2>
          <p className="text-[11px] font-bold text-amber-600/80 mt-1">Below Reorder Threshold</p>
        </div>

        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
            ADEQUATE INVENTORY
          </span>
          <h2 className="text-xl font-black text-emerald-600 tracking-tight font-mono mt-1.5">
            {kpis.adequateInventoryCount}
          </h2>
          <p className="text-[11px] font-bold text-emerald-600/80 mt-1">Sufficient Headroom</p>
        </div>

        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
            EXPIRY &amp; WRITE-OFF LOSS
          </span>
          <h2 className="text-xl font-black text-purple-700 tracking-tight font-mono mt-1.5 truncate">
            {formatKES(kpis.writeOffLossAmount, 0)}
          </h2>
          <p className="text-[11px] font-bold text-gray-400 mt-1">
            {kpis.writeOffEventsCount} Dispositions Logged
          </p>
        </div>
      </div>

      {/* Middle Row: Critical Batch Expiry Radar + Capitalization by Category */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 w-full">
        {/* Left: Critical Batch Expiry Radar */}
        <div className="xl:col-span-5 bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col space-y-4">
          <div className="flex justify-between items-start gap-3">
            <div>
              <h2 className="text-sm font-black text-[#041F56]">Critical Batch Expiry Radar</h2>
              <p className="text-[11px] text-gray-400 mt-0.5">
                Expired batches &amp; lots expiring within the next 90 days
              </p>
            </div>
            <button
              type="button"
              disabled={expiryRadar.length === 0}
              onClick={handleExportExpiryRadarCsv}
              className="text-xs font-bold text-[#0554F4] hover:underline whitespace-nowrap disabled:opacity-40"
            >
              Export
            </button>
          </div>

          <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
            {loading ? (
              <div className="py-12 text-center text-xs text-gray-400 animate-pulse">
                Scanning FEFO medicine batches...
              </div>
            ) : expiryRadar.length === 0 ? (
              <div className="py-12 text-center text-xs text-gray-400">
                No expired or 90-day expiring batches detected.
              </div>
            ) : (
              expiryRadar.map((batch) => {
                const isExpired = batch.daysRemaining <= 0;
                const isQuarantined = batch.batchStatus === 'QUARANTINED';
                return (
                  <div
                    key={batch.batchId}
                    className={`p-4 rounded-2xl border flex justify-between items-start gap-3 ${
                      isExpired
                        ? 'bg-rose-50/60 border-rose-200'
                        : 'bg-amber-50/50 border-amber-200'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs font-black text-[#041F56] truncate">
                        {batch.medicineName}
                      </p>
                      <p className="text-[11px] font-mono text-gray-500">
                        Lot: {batch.batchNumber} &bull; Qty: {batch.quantity}
                      </p>
                      <div className="pt-1 flex items-center gap-2">
                        {isQuarantined && (
                          <span className="px-2 py-0.5 rounded bg-purple-100 text-purple-800 text-[9px] font-black uppercase">
                            Quarantined
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setDispositionBatch(batch);
                            setDispositionAction(isExpired ? 'WRITE_OFF' : 'QUARANTINE');
                            setDispositionReason('');
                          }}
                          className="text-[10px] font-bold text-[#0554F4] hover:underline inline-flex items-center gap-1"
                        >
                          <ShieldAlert className="w-3 h-3" />
                          {isQuarantined ? 'Write Off Stock' : 'Quarantine / Write Off'}
                        </button>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p
                        className={`text-xs font-black whitespace-nowrap ${
                          isExpired ? 'text-rose-600' : 'text-amber-700'
                        }`}
                      >
                        {renderExpiryLabel(batch.daysRemaining)}
                      </p>
                      <p className="text-[11px] font-mono text-gray-500 mt-0.5 whitespace-nowrap">
                        {formatKES(batch.valueAtRisk, 0)}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Capitalization by Therapeutic Category */}
        <div className="xl:col-span-7 bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col space-y-5">
          <div className="flex justify-between items-start gap-3">
            <div>
              <h2 className="text-sm font-black text-[#041F56]">
                Capitalization by Therapeutic Category
              </h2>
              <p className="text-[11px] text-gray-400 mt-0.5">
                Proportion of pharmacy financial assets tied up in inventory
              </p>
            </div>
            <button
              type="button"
              disabled={writeOffRecords.length === 0}
              onClick={handleExportWriteOffsCsv}
              className="text-xs font-bold text-[#0554F4] hover:underline whitespace-nowrap disabled:opacity-40"
            >
              Export Write-Offs
            </button>
          </div>

          {loading ? (
            <div className="py-12 text-center text-xs text-gray-400 animate-pulse">
              Computing category asset capitalization...
            </div>
          ) : capitalization.length === 0 ? (
            <div className="py-12 text-center text-xs text-gray-400">
              No active inventory capitalization recorded.
            </div>
          ) : (
            <div className="space-y-4">
              {capitalization.map((cat) => {
                const widthPct = Math.max(4, Math.round((cat.valuation / maxCategoryValuation) * 100));
                return (
                  <div key={cat.categoryName} className="space-y-1.5">
                    <div className="flex flex-wrap justify-between items-center gap-2 text-xs">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-black text-[#041F56] uppercase truncate">
                          {cat.categoryName}
                        </span>
                        <span className="text-[11px] font-mono text-gray-400 whitespace-nowrap">
                          ({cat.skuCount} SKUs &bull; {cat.totalUnits.toLocaleString()} units)
                        </span>
                      </div>
                      <span className="font-mono font-black text-[#041F56] whitespace-nowrap">
                        {formatKES(cat.valuation, 0)}
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${widthPct}%` }}
                        className="h-full bg-[#0554F4] rounded-full transition-all"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Stock-on-Hand Ledger Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-gray-100 flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-4">
          <div>
            <h2 className="text-xs font-black text-[#041F56] uppercase tracking-wider">
              STOCK-ON-HAND LEDGER ({visibleLedger.length} MEDICINES)
            </h2>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Physical batch counts, reorder par levels, and unit cost book valuations
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="px-3.5 py-2 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
            >
              <option value="ALL">All Stock Statuses</option>
              <option value="ADEQUATE">Adequate</option>
              <option value="REORDER_URGENTLY">Reorder Urgently</option>
              <option value="DEPLETED">Depleted (Zero Stock)</option>
            </select>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search medicine SKU or name..."
                className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-xs font-medium text-gray-900 bg-gray-50/50 outline-none focus:ring-2 focus:ring-[#0554F4]"
              />
            </div>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[1100px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/70">
              <tr>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  MEDICINE NAME
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  CATEGORY
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  PHYSICAL STOCK
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  BASE UNIT
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  UNIT COST
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  BOOK VALUE
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  REORDER MIN
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  STATUS
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  STORAGE CONDITION
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs font-medium">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-6 py-16 text-center text-gray-400 animate-pulse">
                    Computing stock-on-hand book valuations...
                  </td>
                </tr>
              ) : visibleLedger.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-6 py-16 text-center text-gray-400">
                    No medicines match your active stock status and search filters.
                  </td>
                </tr>
              ) : (
                visibleLedger.map((row) => (
                  <tr key={row.medicineId} className="hover:bg-gray-50/60 transition-colors">
                    <td className="px-6 py-4">
                      <p className="font-bold text-[#041F56]">{row.medicineName}</p>
                      <p className="text-[10px] font-mono text-gray-400 mt-0.5">
                        SKU: {row.sku || 'N/A'}
                        {row.strength ? ` • ${row.strength}` : ''}
                      </p>
                    </td>

                    <td className="px-6 py-4 font-semibold text-gray-700 uppercase text-[11px] whitespace-nowrap">
                      {row.categoryName}
                    </td>

                    <td className="px-6 py-4 text-right font-mono font-black text-[#041F56] whitespace-nowrap">
                      {row.physicalStock.toLocaleString('en-KE', {
                        minimumFractionDigits: 0,
                        maximumFractionDigits: 2,
                      })}
                    </td>

                    <td className="px-6 py-4 text-gray-500 whitespace-nowrap">{row.baseUnit}</td>

                    <td className="px-6 py-4 text-right font-mono text-gray-700 whitespace-nowrap">
                      {formatKES(row.unitCost)}
                    </td>

                    <td className="px-6 py-4 text-right font-mono font-black text-[#0554F4] whitespace-nowrap">
                      {formatKES(row.bookValue)}
                    </td>

                    <td className="px-6 py-4 text-right font-mono whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingReorderItem(row);
                          setReorderInput(String(row.reorderLevel));
                        }}
                        title="Update reorder level (Par Min)"
                        className="inline-flex items-center gap-1 text-gray-600 hover:text-[#0554F4] font-semibold"
                      >
                        <span>{row.reorderLevel.toFixed(0)}</span>
                        <Pencil className="w-3 h-3 opacity-60" />
                      </button>
                    </td>

                    <td className="px-6 py-4 whitespace-nowrap">
                      {renderStockStatusBadge(row.stockStatus)}
                    </td>

                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded bg-gray-100 border border-gray-200 text-[10px] font-mono font-bold text-gray-600 uppercase">
                        {row.storageCondition}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* BATCH QUARANTINE / WRITE-OFF MODAL */}
      {dispositionBatch && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-black text-[#041F56]">Batch Disposition Action</h2>
                <p className="text-xs text-[#176E84] mt-0.5">
                  Quarantine or write off {dispositionBatch.medicineName} (Lot {dispositionBatch.batchNumber})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDispositionBatch(null)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitBatchDisposition} className="space-y-4">
              <div className="p-4 bg-rose-50/70 border border-rose-200 rounded-2xl space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-gray-600">Batch Quantity</span>
                  <span className="font-mono font-bold text-[#041F56]">
                    {dispositionBatch.quantity} units
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Expiry Date</span>
                  <span className="font-mono font-bold text-rose-700">
                    {dispositionBatch.expiryDate} ({renderExpiryLabel(dispositionBatch.daysRemaining)})
                  </span>
                </div>
                <div className="flex justify-between font-black text-rose-700">
                  <span>Book Value at Risk</span>
                  <span className="font-mono">{formatKES(dispositionBatch.valueAtRisk)}</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Action *
                </label>
                <select
                  value={dispositionAction}
                  onChange={(e) => setDispositionAction(e.target.value as 'QUARANTINE' | 'WRITE_OFF')}
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-bold bg-white text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                >
                  <option value="QUARANTINE">Quarantine Batch (Block from POS Sale)</option>
                  <option value="WRITE_OFF">Write Off &amp; Deplete Stock (Log Financial Loss)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Compliance &amp; Audit Reason *
                </label>
                <input
                  required
                  minLength={5}
                  type="text"
                  value={dispositionReason}
                  onChange={(e) => setDispositionReason(e.target.value)}
                  placeholder="Enter expiry, cold-chain, or damage audit remark"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setDispositionBatch(null)}
                  className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={dispositionBusy}
                  className={`px-5 py-2.5 text-white rounded-xl text-xs font-bold shadow-md disabled:opacity-50 ${
                    dispositionAction === 'WRITE_OFF'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-amber-600 hover:bg-amber-700'
                  }`}
                >
                  {dispositionBusy
                    ? 'Processing...'
                    : dispositionAction === 'WRITE_OFF'
                      ? 'Confirm Write-Off'
                      : 'Move to Quarantine'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* UPDATE REORDER LEVEL (PAR MIN) MODAL */}
      {editingReorderItem && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-black text-[#041F56]">Set Reorder Threshold</h2>
                <p className="text-xs text-[#176E84] mt-0.5">{editingReorderItem.medicineName}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingReorderItem(null)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveReorderLevel} className="space-y-4">
              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Minimum Reorder Level (Units) *
                </label>
                <input
                  required
                  type="number"
                  min="0"
                  step="1"
                  value={reorderInput}
                  onChange={(e) => setReorderInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-mono font-bold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setEditingReorderItem(null)}
                  className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingReorder}
                  className="px-5 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md disabled:opacity-50"
                >
                  {savingReorder ? 'Saving...' : 'Save Threshold'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}