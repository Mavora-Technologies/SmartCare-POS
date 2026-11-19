'use client';

import { useState, useEffect, useCallback, JSX } from 'react';
import Link from 'next/link';
import { apiClient } from '@/lib/apiClient';
import {
  Package,
  ClipboardList,
  RefreshCw,
  AlertTriangle,
  DollarSign,
  Clock,
  Sparkles,
  Search,
  Zap,
  X,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

interface SupplierOption {
  id: number;
  name: string;
}

interface ReplenishmentRow {
  medicineId: number;
  medicineName: string;
  sku: string;
  strength: string | null;
  dosageForm: string | null;
  unitLabel: string;
  currentStock: number;
  burnVelocity: number;
  daysRemaining: number | null;
  runoutDate: string | null;
  suggestedReorder: number;
  unitCost: number;
  projectedCost: number;
  urgencyTier: 'CRITICAL' | 'HIGH_PRIORITY' | 'STANDARD_RESTOCK';
  preferredSupplierId: number | null;
  preferredSupplierName: string | null;
  isDismissed: boolean;
  hasOpenPo: boolean;
}

interface PurchasingSummary {
  criticalStockoutRisks: number;
  suggestedOrderCapital: number;
  avgSupplyRemaining: number | null;
  pendingReviewCount: number;
}

export default function PredictivePurchasingPage(): JSX.Element {
  const [bufferDays, setBufferDays] = useState<number>(14);
  const [summary, setSummary] = useState<PurchasingSummary>({
    criticalStockoutRisks: 0,
    suggestedOrderCapital: 0,
    avgSupplyRemaining: null,
    pendingReviewCount: 0,
  });
  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
  const [items, setItems] = useState<ReplenishmentRow[]>([]);

  const [horizonFilter, setHorizonFilter] = useState<string>('ALL');
  const [queueFilter, setQueueFilter] = useState<string>('PENDING_AUTHORIZATION');
  const [searchTerm, setSearchTerm] = useState<string>('');

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Auto-PO Confirmation Modal State
  const [poTarget, setPoTarget] = useState<ReplenishmentRow | null>(null);
  const [poSupplierId, setPoSupplierId] = useState<string>('');
  const [poQuantity, setPoQuantity] = useState<string>('');
  const [poUnitCost, setPoUnitCost] = useState<string>('');
  const [poNotes, setPoNotes] = useState<string>('');
  const [submittingPo, setSubmittingPo] = useState<boolean>(false);

  const fetchPurchasingQueue = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({
        horizon: horizonFilter,
        queueState: queueFilter,
        q: searchTerm.trim(),
      });
      const data = await apiClient(`/api/ai/purchasing?${params.toString()}`);
      if (data) {
        if (data.bufferDays) setBufferDays(Number(data.bufferDays));
        if (data.summary) setSummary(data.summary);
        setSuppliers(Array.isArray(data.suppliers) ? data.suppliers : []);
        setItems(Array.isArray(data.items) ? data.items : []);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load predictive purchasing queue.');
    } finally {
      setLoading(false);
    }
  }, [horizonFilter, queueFilter, searchTerm]);

  useEffect(() => {
    fetchPurchasingQueue();
  }, [fetchPurchasingQueue]);

  const openAutoPoModal = (row: ReplenishmentRow) => {
    setPoTarget(row);
    const defaultSup =
      row.preferredSupplierId && suppliers.some((s) => s.id === row.preferredSupplierId)
        ? String(row.preferredSupplierId)
        : suppliers[0]
          ? String(suppliers[0].id)
          : '';
    setPoSupplierId(defaultSup);
    setPoQuantity(String(row.suggestedReorder));
    setPoUnitCost(row.unitCost > 0 ? String(row.unitCost) : '');
    setPoNotes(`AI Replenishment (${row.urgencyTier.replace(/_/g, ' ')}) for ${row.medicineName}`);
  };

  const handleConfirmAutoPo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!poTarget) return;
    try {
      setSubmittingPo(true);
      setFeedback(null);
      const res = await apiClient('/api/ai/purchasing/auto-po', {
        method: 'POST',
        body: JSON.stringify({
          medicineId: poTarget.medicineId,
          supplierId: Number(poSupplierId),
          quantity: Number(poQuantity),
          unitCost: Number(poUnitCost || 0),
          notes: poNotes.trim() || null,
        }),
      });
      setPoTarget(null);
      setFeedback({
        type: 'success',
        text: res?.message || `Purchase Order created for ${poTarget.medicineName}.`,
      });
      await fetchPurchasingQueue();
    } catch (err: any) {
      alert(err.message || 'Failed to generate Purchase Order.');
    } finally {
      setSubmittingPo(false);
    }
  };

  const handleDismissRow = async (row: ReplenishmentRow) => {
    try {
      setFeedback(null);
      await apiClient(`/api/ai/purchasing/${row.medicineId}/dismiss`, {
        method: 'POST',
        body: JSON.stringify({
          reason: `Dismissed ${row.medicineName} from active replenishment queue`,
        }),
      });
      setFeedback({
        type: 'success',
        text: `Dismissed ${row.medicineName} from active review queue.`,
      });
      await fetchPurchasingQueue();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to dismiss suggestion.' });
    }
  };

  const formatKES = (val: number, decimals = 0) =>
    `KES ${Number(val || 0).toLocaleString('en-KE', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })}`;

  const renderUrgencyBadge = (tier: ReplenishmentRow['urgencyTier']) => {
    if (tier === 'CRITICAL') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
          CRITICAL (≤48 HRS)
        </span>
      );
    }
    if (tier === 'HIGH_PRIORITY') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
          HIGH PRIORITY (≤4 DAYS)
        </span>
      );
    }
    return (
      <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-blue-50 text-[#0554F4] border border-blue-200 whitespace-nowrap">
        STANDARD RESTOCK
      </span>
    );
  };

  const modalLineTotal = Number(poQuantity || 0) * Number(poUnitCost || 0);

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <p className="text-[11px] font-bold text-gray-400 tracking-wide mb-1">
            Enterprise Control <span className="mx-1">&rsaquo;</span> AI Copilot{' '}
            <span className="mx-1">&rsaquo;</span>{' '}
            <span className="text-[#041F56]">Predictive Purchasing SCM</span>
          </p>
          <div className="flex items-center gap-2.5">
            <Package className="w-6 h-6 text-[#0554F4] shrink-0" />
            <h1 className="text-2xl sm:text-3xl font-black text-[#041F56] tracking-tight">
              Predictive Purchasing &amp; Autonomous Replenishment
            </h1>
          </div>
          <p className="text-[#176E84] text-xs sm:text-sm mt-1">
            Dispensing depletion models calculating medicine run-out dates, reorder buffers, and supplier Purchase Orders requiring authorized approval.
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full lg:w-auto">
          <Link
            href="/dashboard/inventory/procurement/orders"
            className="flex-1 lg:flex-none px-4 py-2.5 bg-white hover:bg-gray-50 text-[#041F56] border border-gray-200 rounded-xl text-xs font-bold shadow-sm transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <ClipboardList className="w-4 h-4 text-[#0554F4]" /> Procurement Ledger
          </Link>

          <button
            type="button"
            onClick={fetchPurchasingQueue}
            title="Recalculate replenishment queue"
            className="p-2.5 bg-white hover:bg-gray-50 text-gray-600 border border-gray-200 rounded-xl transition-all shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Error & Feedback Banners */}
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

      {/* 4 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 w-full">
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              CRITICAL STOCKOUT RISKS
            </span>
            <h2 className="text-2xl font-black text-rose-600 tracking-tight font-mono mt-2">
              {summary.criticalStockoutRisks}
            </h2>
            <p className="text-[11px] font-bold text-rose-500 mt-1">Runout within ≤48 hrs or 0 stock</p>
          </div>
          <div className="p-3 bg-rose-50 text-rose-600 rounded-2xl shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              SUGGESTED ORDER CAPITAL
            </span>
            <h2 className="text-2xl font-black text-[#041F56] tracking-tight font-mono mt-2">
              {formatKES(summary.suggestedOrderCapital, 0)}
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">
              To restore {bufferDays}-day buffers
            </p>
          </div>
          <div className="p-3 bg-blue-50 text-[#0554F4] rounded-2xl shrink-0">
            <DollarSign className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              AVG SUPPLY REMAINING
            </span>
            <h2 className="text-2xl font-black text-amber-600 tracking-tight font-mono mt-2">
              {summary.avgSupplyRemaining !== null ? `${summary.avgSupplyRemaining} Days` : '—'}
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">Across active medicines</p>
          </div>
          <div className="p-3 bg-amber-50 text-amber-600 rounded-2xl shrink-0">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              PENDING REVIEW
            </span>
            <h2 className="text-2xl font-black text-purple-700 tracking-tight font-mono mt-2">
              {summary.pendingReviewCount}
            </h2>
            <p className="text-[11px] font-bold text-purple-600/80 mt-1">Awaiting PO conversion</p>
          </div>
          <div className="p-3 bg-purple-50 text-purple-700 rounded-2xl shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-4 w-full">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={horizonFilter}
            onChange={(e) => setHorizonFilter(e.target.value)}
            className="px-4 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
          >
            <option value="ALL">All Urgency Horizons</option>
            <option value="CRITICAL_48H">Critical (≤48 Hrs / Out)</option>
            <option value="HIGH_4D">High Priority (≤4 Days)</option>
            <option value="STANDARD">Standard Restock</option>
          </select>

          <select
            value={queueFilter}
            onChange={(e) => setQueueFilter(e.target.value)}
            className="px-4 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
          >
            <option value="PENDING_AUTHORIZATION">Pending Manager Authorization</option>
            <option value="PO_QUEUED">Open PO Already Queued</option>
            <option value="DISMISSED">Dismissed Suggestions</option>
            <option value="ALL">All Queue Items</option>
          </select>
        </div>

        <div className="relative w-full lg:w-80">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search medicine SKU or name..."
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-xs font-medium text-gray-900 bg-gray-50/50 outline-none focus:ring-2 focus:ring-[#0554F4]"
          />
        </div>
      </div>

      {/* Replenishment Recommendations Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[1140px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/70">
              <tr>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                  MEDICINE / SKU
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                  CURRENT STOCK LEVEL
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                  BURN VELOCITY
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                  FORECASTED RUNOUT
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider text-right whitespace-nowrap">
                  SUGGESTED REORDER
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider text-right whitespace-nowrap">
                  PROJECTED COST
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                  URGENCY TIER
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider text-right whitespace-nowrap">
                  ACTION
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs font-medium">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-16 text-center text-gray-400 animate-pulse">
                    Calculating medicine dispensing velocity and runout horizons...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-16 text-center text-gray-400">
                    No medicines match the selected replenishment filter in your pharmacy inventory.
                  </td>
                </tr>
              ) : (
                items.map((row) => (
                  <tr key={row.medicineId} className="hover:bg-gray-50/60 transition-colors">
                    <td className="px-6 py-4">
                      <p className="font-bold text-[#041F56]">{row.medicineName}</p>
                      <p className="text-[10px] font-mono text-gray-400 mt-0.5">
                        SKU: {row.sku || '—'}
                        {row.strength ? ` • ${row.strength}` : ''}
                      </p>
                    </td>

                    <td className="px-6 py-4 font-mono font-bold text-gray-800 whitespace-nowrap">
                      {row.currentStock} {row.unitLabel}
                    </td>

                    <td className="px-6 py-4 font-mono text-gray-600 whitespace-nowrap">
                      {row.burnVelocity.toFixed(1)} {row.unitLabel}/day
                    </td>

                    <td className="px-6 py-4 whitespace-nowrap">
                      {row.runoutDate ? (
                        <div>
                          <p className="font-mono font-bold text-[#041F56]">{row.runoutDate}</p>
                          <p
                            className={`text-[10px] font-bold mt-0.5 ${
                              row.daysRemaining !== null && row.daysRemaining <= 4
                                ? 'text-amber-700'
                                : 'text-gray-500'
                            }`}
                          >
                            {row.daysRemaining} Days Remaining
                          </p>
                        </div>
                      ) : (
                        <span className="font-mono font-bold text-rose-600">Depleted / Low Par</span>
                      )}
                    </td>

                    <td className="px-6 py-4 text-right font-mono font-black text-[#0554F4] whitespace-nowrap">
                      {row.suggestedReorder} {row.unitLabel}
                    </td>

                    <td className="px-6 py-4 text-right font-mono font-black text-emerald-600 whitespace-nowrap">
                      {formatKES(row.projectedCost, 0)}
                    </td>

                    <td className="px-6 py-4 whitespace-nowrap">
                      {renderUrgencyBadge(row.urgencyTier)}
                    </td>

                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openAutoPoModal(row)}
                          className="px-3.5 py-1.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-[11px] font-bold shadow-sm inline-flex items-center gap-1 transition-all"
                        >
                          <Zap className="w-3 h-3" /> Auto-PO
                        </button>
                        {!row.isDismissed && (
                          <button
                            type="button"
                            onClick={() => handleDismissRow(row)}
                            title="Dismiss suggestion"
                            className="p-1.5 text-gray-400 hover:text-rose-600 transition-colors"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* AUTO-PO CONFIRMATION MODAL */}
      {poTarget && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-black text-[#041F56]">Generate Supplier Purchase Order</h2>
                <p className="text-xs text-[#176E84] mt-0.5">
                  {poTarget.medicineName} &bull; Stock updates upon Goods Receiving
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPoTarget(null)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmAutoPo} className="space-y-4">
              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Pharmaceutical Supplier *
                </label>
                <select
                  required
                  value={poSupplierId}
                  onChange={(e) => setPoSupplierId(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
                >
                  <option value="">-- Select Supplier --</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Order Quantity ({poTarget.unitLabel}) *
                  </label>
                  <input
                    required
                    type="number"
                    min="1"
                    step="1"
                    value={poQuantity}
                    onChange={(e) => setPoQuantity(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-mono font-bold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Unit Cost (KES) *
                  </label>
                  <input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={poUnitCost}
                    onChange={(e) => setPoUnitCost(e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-mono font-bold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#F5F8FE] border border-blue-100 flex justify-between items-center text-xs">
                <span className="font-bold text-[#041F56]">Estimated PO Total</span>
                <span className="font-mono font-black text-[#0554F4]">
                  {formatKES(modalLineTotal, 2)}
                </span>
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  PO Notes
                </label>
                <input
                  type="text"
                  value={poNotes}
                  onChange={(e) => setPoNotes(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setPoTarget(null)}
                  className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingPo}
                  className="px-5 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md disabled:opacity-50"
                >
                  {submittingPo ? 'Generating PO...' : 'Create Purchase Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}