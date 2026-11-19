'use client';

import { useState, useEffect, useCallback, JSX } from 'react';
import Link from 'next/link';
import { apiClient } from '@/lib/apiClient';
import {
  Sparkles,
  Pill,
  RefreshCw,
  Star,
  Bookmark,
  HelpCircle,
  Scissors,
  Search,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react';

interface FormularyRow {
  medicineId: number;
  medicineName: string;
  sku: string;
  genericName: string | null;
  strength: string | null;
  categoryName: string;
  sellingPrice: number;
  unitCost: number;
  hasCostData: boolean;
  costRatioPct: number | null;
  contributionMargin: number | null;
  unitsSold: number;
  volumeSharePct: number;
  grossRevenue: number;
  quadrant: 'STAR' | 'PLOWHORSE' | 'PUZZLE' | 'DOG' | 'UNCOSTED';
  actionLabel: string;
  strategicAction: string;
}

interface QuadrantCounts {
  STAR: number;
  PLOWHORSE: number;
  PUZZLE: number;
  DOG: number;
  UNCOSTED: number;
}

export default function PharmacyFormularyMatrixPage(): JSX.Element {
  const [windowDays, setWindowDays] = useState<number>(30);
  const [quadrantFilter, setQuadrantFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [counts, setCounts] = useState<QuadrantCounts>({
    STAR: 0,
    PLOWHORSE: 0,
    PUZZLE: 0,
    DOG: 0,
    UNCOSTED: 0,
  });
  const [items, setItems] = useState<FormularyRow[]>([]);

  // Reprice / Cost Edit Modal State
  const [editingRow, setEditingRow] = useState<FormularyRow | null>(null);
  const [sellPriceInput, setSellPriceInput] = useState<string>('');
  const [unitCostInput, setUnitCostInput] = useState<string>('');
  const [savingPricing, setSavingPricing] = useState<boolean>(false);

  const fetchFormulary = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({
        windowDays: String(windowDays),
        quadrant: quadrantFilter,
        q: searchTerm.trim(),
      });
      const data = await apiClient(`/api/ai/formulary?${params.toString()}`);
      if (data) {
        if (data.counts) setCounts(data.counts);
        setItems(Array.isArray(data.items) ? data.items : []);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to compute pharmacy formulary matrix.');
    } finally {
      setLoading(false);
    }
  }, [windowDays, quadrantFilter, searchTerm]);

  useEffect(() => {
    fetchFormulary();
  }, [fetchFormulary]);

  const openPricingModal = (row: FormularyRow) => {
    setEditingRow(row);
    setSellPriceInput(row.sellingPrice > 0 ? String(row.sellingPrice) : '');
    setUnitCostInput(row.unitCost > 0 ? String(row.unitCost) : '');
  };

  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow) return;
    try {
      setSavingPricing(true);
      setFeedback(null);
      const res = await apiClient('/api/ai/formulary/pricing', {
        method: 'PATCH',
        body: JSON.stringify({
          medicineId: editingRow.medicineId,
          sellingPrice: Number(sellPriceInput),
          unitPurchaseCost: Number(unitCostInput || 0),
        }),
      });
      setEditingRow(null);
      setFeedback({
        type: 'success',
        text: res?.message || `Updated pricing for ${editingRow.medicineName}.`,
      });
      await fetchFormulary();
    } catch (err: any) {
      alert(err.message || 'Failed to save pricing changes.');
    } finally {
      setSavingPricing(false);
    }
  };

  const formatKES = (val: number, decimals = 0) =>
    `KES ${Number(val || 0).toLocaleString('en-KE', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })}`;

  const renderQuadrantBadge = (q: FormularyRow['quadrant']) => {
    if (q === 'STAR') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1 whitespace-nowrap">
          <Star className="w-3 h-3 fill-emerald-600 text-emerald-600" /> STAR
        </span>
      );
    }
    if (q === 'PLOWHORSE') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-blue-50 text-[#0554F4] border border-blue-200 inline-flex items-center gap-1 whitespace-nowrap">
          <Bookmark className="w-3 h-3" /> PLOWHORSE
        </span>
      );
    }
    if (q === 'PUZZLE') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-purple-50 text-purple-700 border border-purple-200 inline-flex items-center gap-1 whitespace-nowrap">
          <HelpCircle className="w-3 h-3" /> PUZZLE
        </span>
      );
    }
    if (q === 'DOG') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-rose-50 text-rose-700 border border-rose-200 inline-flex items-center gap-1 whitespace-nowrap">
          <Scissors className="w-3 h-3" /> DOG
        </span>
      );
    }
    return (
      <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-gray-100 text-gray-600 border border-gray-200 whitespace-nowrap">
        UNCOSTED
      </span>
    );
  };

  const renderActionButton = (row: FormularyRow) => {
    if (row.actionLabel === 'Reprice' || row.actionLabel === 'Set Cost') {
      return (
        <button
          type="button"
          onClick={() => openPricingModal(row)}
          className="px-3.5 py-1.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-[11px] font-bold shadow-sm transition-all whitespace-nowrap"
        >
          {row.actionLabel}
        </button>
      );
    }
    if (row.actionLabel === 'Promote') {
      return (
        <button
          type="button"
          onClick={() => openPricingModal(row)}
          className="px-3.5 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 rounded-xl text-[11px] font-bold transition-all whitespace-nowrap"
        >
          Promote
        </button>
      );
    }
    return (
      <span className="text-[11px] font-semibold text-gray-400 whitespace-nowrap">
        {row.actionLabel}
      </span>
    );
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <p className="text-[11px] font-bold text-gray-400 tracking-wide mb-1">
            Enterprise Control <span className="mx-1">&rsaquo;</span> AI Copilot{' '}
            <span className="mx-1">&rsaquo;</span>{' '}
            <span className="text-[#041F56]">Formulary Engineering Matrix</span>
          </p>
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-6 h-6 text-[#0554F4] shrink-0" />
            <h1 className="text-2xl sm:text-3xl font-black text-[#041F56] tracking-tight">
              Pharmacy Formulary &amp; Contribution Matrix
            </h1>
          </div>
          <p className="text-[#176E84] text-xs sm:text-sm mt-1">
            Algorithmic classification into Stars, Plowhorses, Puzzles, and Dogs based on unit contribution margin and dispensing velocity.
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full lg:w-auto">
          <Link
            href="/dashboard/medicines"
            className="flex-1 lg:flex-none px-4 py-2.5 bg-white hover:bg-gray-50 text-[#041F56] border border-gray-200 rounded-xl text-xs font-bold shadow-sm transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Pill className="w-4 h-4 text-[#0554F4]" /> Medicine Master Catalog
          </Link>

          <button
            type="button"
            onClick={fetchFormulary}
            title="Recalculate formulary matrix"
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

      {/* 4 Quadrant Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5 w-full">
        <button
          type="button"
          onClick={() => setQuadrantFilter((prev) => (prev === 'STAR' ? 'ALL' : 'STAR'))}
          className={`bg-white p-6 rounded-3xl shadow-sm border text-left transition-all flex items-start justify-between ${
            quadrantFilter === 'STAR'
              ? 'border-emerald-500 ring-2 ring-emerald-100'
              : 'border-gray-100 hover:border-gray-200'
          }`}
        >
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              STARS
            </span>
            <h2 className="text-2xl font-black text-[#041F56] tracking-tight mt-2">
              {counts.STAR} {counts.STAR === 1 ? 'Item' : 'Items'}
            </h2>
            <p className="text-[11px] font-semibold text-gray-500 mt-1">
              High Volume &bull; High Margin
            </p>
          </div>
          <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-2xl shrink-0">
            <Star className="w-4 h-4 fill-emerald-600 text-emerald-600" />
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setQuadrantFilter((prev) => (prev === 'PLOWHORSE' ? 'ALL' : 'PLOWHORSE'))
          }
          className={`bg-white p-6 rounded-3xl shadow-sm border text-left transition-all flex items-start justify-between ${
            quadrantFilter === 'PLOWHORSE'
              ? 'border-[#0554F4] ring-2 ring-blue-100'
              : 'border-gray-100 hover:border-gray-200'
          }`}
        >
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              PLOWHORSES
            </span>
            <h2 className="text-2xl font-black text-[#041F56] tracking-tight mt-2">
              {counts.PLOWHORSE} {counts.PLOWHORSE === 1 ? 'Item' : 'Items'}
            </h2>
            <p className="text-[11px] font-semibold text-gray-500 mt-1">
              High Volume &bull; Low Margin
            </p>
          </div>
          <div className="p-2.5 bg-blue-50 text-[#0554F4] rounded-2xl shrink-0">
            <Bookmark className="w-4 h-4" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setQuadrantFilter((prev) => (prev === 'PUZZLE' ? 'ALL' : 'PUZZLE'))}
          className={`bg-white p-6 rounded-3xl shadow-sm border text-left transition-all flex items-start justify-between ${
            quadrantFilter === 'PUZZLE'
              ? 'border-purple-500 ring-2 ring-purple-100'
              : 'border-gray-100 hover:border-gray-200'
          }`}
        >
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              PUZZLES
            </span>
            <h2 className="text-2xl font-black text-[#041F56] tracking-tight mt-2">
              {counts.PUZZLE} {counts.PUZZLE === 1 ? 'Item' : 'Items'}
            </h2>
            <p className="text-[11px] font-semibold text-gray-500 mt-1">
              Low Volume &bull; High Margin
            </p>
          </div>
          <div className="p-2.5 bg-purple-50 text-purple-600 rounded-2xl shrink-0">
            <HelpCircle className="w-4 h-4" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => setQuadrantFilter((prev) => (prev === 'DOG' ? 'ALL' : 'DOG'))}
          className={`bg-white p-6 rounded-3xl shadow-sm border text-left transition-all flex items-start justify-between ${
            quadrantFilter === 'DOG'
              ? 'border-rose-500 ring-2 ring-rose-100'
              : 'border-gray-100 hover:border-gray-200'
          }`}
        >
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              DOGS
            </span>
            <h2 className="text-2xl font-black text-[#041F56] tracking-tight mt-2">
              {counts.DOG} {counts.DOG === 1 ? 'Item' : 'Items'}
            </h2>
            <p className="text-[11px] font-semibold text-gray-500 mt-1">
              Low Volume &bull; Low Margin
            </p>
          </div>
          <div className="p-2.5 bg-rose-50 text-rose-600 rounded-2xl shrink-0">
            <Scissors className="w-4 h-4" />
          </div>
        </button>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-4 w-full">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={windowDays}
            onChange={(e) => setWindowDays(Number(e.target.value))}
            className="px-4 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
          >
            <option value={7}>Last 7 Days (Weekly Audit)</option>
            <option value={30}>Last 30 Days (Standard Audit)</option>
            <option value={90}>Last 90 Days (Quarterly Audit)</option>
          </select>

          <select
            value={quadrantFilter}
            onChange={(e) => setQuadrantFilter(e.target.value)}
            className="px-4 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
          >
            <option value="ALL">All Matrix Quadrants</option>
            <option value="STAR">Stars (High Vol • High Margin)</option>
            <option value="PLOWHORSE">Plowhorses (High Vol • Low Margin)</option>
            <option value="PUZZLE">Puzzles (Low Vol • High Margin)</option>
            <option value="DOG">Dogs (Low Vol • Low Margin)</option>
            <option value="UNCOSTED">Cost Pending</option>
          </select>
        </div>

        <div className="relative w-full lg:w-80">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search medicine item or category..."
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-xs font-medium text-gray-900 bg-gray-50/50 outline-none focus:ring-2 focus:ring-[#0554F4]"
          />
        </div>
      </div>

      {/* Formulary Engineering Matrix Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[1220px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/70">
              <tr>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                  MEDICINE ITEM PROFILE
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                  QUADRANT TIER
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider text-right whitespace-nowrap">
                  SELLING PRICE
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider text-right whitespace-nowrap">
                  UNIT PURCHASE COST
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider text-right whitespace-nowrap">
                  CONTRIBUTION MARGIN
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider text-right whitespace-nowrap">
                  UNITS SOLD
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider text-right whitespace-nowrap">
                  GROSS REVENUE
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider">
                  AI STRATEGIC ACTION
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider text-right whitespace-nowrap">
                  ACTION
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs font-medium">
              {loading ? (
                <tr>
                  <td colSpan={9} className="px-6 py-16 text-center text-gray-400 animate-pulse">
                    Computing medicine contribution margins and formulary tiers...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-6 py-16 text-center text-gray-400">
                    No pharmacy formulary items match the selected period and filter criteria.
                  </td>
                </tr>
              ) : (
                items.map((row) => (
                  <tr key={row.medicineId} className="hover:bg-gray-50/60 transition-colors">
                    <td className="px-6 py-4">
                      <p className="font-bold text-[#041F56]">{row.medicineName}</p>
                      <p className="text-[11px] text-gray-500 mt-0.5">
                        {row.categoryName}
                        {row.strength ? ` • ${row.strength}` : ''}
                        {row.sku ? ` • ${row.sku}` : ''}
                      </p>
                    </td>

                    <td className="px-6 py-4 whitespace-nowrap">
                      {renderQuadrantBadge(row.quadrant)}
                    </td>

                    <td className="px-6 py-4 text-right font-mono font-bold text-[#041F56] whitespace-nowrap">
                      {formatKES(row.sellingPrice, 0)}
                    </td>

                    <td className="px-6 py-4 text-right font-mono text-gray-600 whitespace-nowrap">
                      {row.hasCostData && row.costRatioPct !== null
                        ? `${formatKES(row.unitCost, 0)} (${row.costRatioPct}%)`
                        : 'Not set'}
                    </td>

                    <td
                      className={`px-6 py-4 text-right font-mono font-black whitespace-nowrap ${
                        row.contributionMargin === null
                          ? 'text-gray-400'
                          : row.contributionMargin >= 0
                            ? 'text-emerald-600'
                            : 'text-rose-600'
                      }`}
                    >
                      {row.contributionMargin !== null
                        ? formatKES(row.contributionMargin, 0)
                        : '—'}
                    </td>

                    <td className="px-6 py-4 text-right font-mono text-gray-800 whitespace-nowrap">
                      {row.unitsSold} ({row.volumeSharePct}%)
                    </td>

                    <td className="px-6 py-4 text-right font-mono font-black text-[#0554F4] whitespace-nowrap">
                      {formatKES(row.grossRevenue, 0)}
                    </td>

                    <td className="px-6 py-4 max-w-[300px]">
                      <p className="text-[11px] text-gray-600 leading-snug">
                        {row.strategicAction}
                      </p>
                    </td>

                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      {renderActionButton(row)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* REPRICE / UPDATE UNIT COST MODAL */}
      {editingRow && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-black text-[#041F56]">Update Formulary Pricing</h2>
                <p className="text-xs text-[#176E84] mt-0.5">
                  {editingRow.medicineName} &bull; Syncs to Medicine Pricing &amp; Matrix
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePricing} className="space-y-4">
              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Dispensing Selling Price (KES) *
                </label>
                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={sellPriceInput}
                  onChange={(e) => setSellPriceInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-mono font-bold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Unit Purchase Cost (KES) *
                </label>
                <input
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  value={unitCostInput}
                  onChange={(e) => setUnitCostInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-mono font-bold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              {sellPriceInput !== '' && unitCostInput !== '' && (
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 flex justify-between items-center text-xs font-bold text-emerald-800">
                  <span>Projected Contribution Margin</span>
                  <span className="font-mono">
                    {formatKES(Number(sellPriceInput) - Number(unitCostInput), 2)}
                  </span>
                </div>
              )}

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setEditingRow(null)}
                  className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingPricing}
                  className="px-5 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md disabled:opacity-50"
                >
                  {savingPricing ? 'Saving...' : 'Save & Recalculate'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}