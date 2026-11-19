'use client';

import { useState, useEffect, useCallback, JSX } from 'react';
import Link from 'next/link';
import { apiClient } from '@/lib/apiClient';
import {
  Activity,
  RefreshCw,
  DollarSign,
  Users,
  Shield,
  Clock,
  Sparkles,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
  X,
} from 'lucide-react';

interface ForecastDayRow {
  date: string;
  formattedDate: string;
  cardDateLabel: string;
  dayShort: string;
  dayFull: string;
  projectedSales: number;
  projectedDispensations: number;
  headcount: number;
  totalHoursNeeded: number;
  recommendedCounterHours: number;
  recommendedStockroomHours: number;
  scheduledRotaHours: number;
  budgetCeiling: number;
  modifierMultiplier: number;
  serviceProfile: string;
  modifierNotes: string | null;
  alignmentStatus: 'OPTIMAL_ALIGNMENT' | 'UNDER_ROSTERED' | 'OVER_ROSTERED' | 'UNSCHEDULED';
}

interface ForecastSummary {
  projectedSales: number;
  projectedDispensations: number;
  laborBudgetCeiling: number;
  optimalLaborHours: number;
  activeStaffCount: number;
  historicalActiveDays: number;
  confidencePct: number | null;
}

export default function PharmacyDemandForecastingPage(): JSX.Element {
  const [horizonDays, setHorizonDays] = useState<number>(7);
  const [surgeFactor, setSurgeFactor] = useState<number>(1.0);
  const [laborTargetPct, setLaborTargetPct] = useState<number>(22);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [summary, setSummary] = useState<ForecastSummary>({
    projectedSales: 0,
    projectedDispensations: 0,
    laborBudgetCeiling: 0,
    optimalLaborHours: 0,
    activeStaffCount: 0,
    historicalActiveDays: 0,
    confidencePct: null,
  });
  const [days, setDays] = useState<ForecastDayRow[]>([]);

  // Adjust Modifier Modal State
  const [editingDay, setEditingDay] = useState<ForecastDayRow | null>(null);
  const [multiplierInput, setMultiplierInput] = useState('1.00');
  const [serviceProfileInput, setServiceProfileInput] = useState('Standard Dispensary');
  const [notesInput, setNotesInput] = useState('');
  const [savingModifier, setSavingModifier] = useState(false);

  const fetchForecast = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({
        horizonDays: String(horizonDays),
        surgeFactor: String(surgeFactor),
        laborTargetPct: String(laborTargetPct),
      });
      const data = await apiClient(`/api/ai/forecasting?${params.toString()}`);
      if (data) {
        if (data.summary) setSummary(data.summary);
        setDays(Array.isArray(data.days) ? data.days : []);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to compute pharmacy demand forecast.');
    } finally {
      setLoading(false);
    }
  }, [horizonDays, surgeFactor, laborTargetPct]);

  useEffect(() => {
    fetchForecast();
  }, [fetchForecast]);

  const openModifierModal = (day: ForecastDayRow) => {
    setEditingDay(day);
    setMultiplierInput(String(day.modifierMultiplier ?? 1.0));
    setServiceProfileInput(day.serviceProfile || 'Standard Dispensary');
    setNotesInput(day.modifierNotes || '');
  };

  const handleSaveModifier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDay) return;
    try {
      setSavingModifier(true);
      setFeedback(null);
      const res = await apiClient('/api/ai/forecasting/modifiers', {
        method: 'PUT',
        body: JSON.stringify({
          forecastDate: editingDay.date,
          multiplier: Number(multiplierInput),
          serviceProfile: serviceProfileInput.trim() || 'Standard Dispensary',
          notes: notesInput.trim() || null,
        }),
      });
      setEditingDay(null);
      setFeedback({
        type: 'success',
        text: res?.message || `Updated demand modifier for ${editingDay.date}.`,
      });
      await fetchForecast();
    } catch (err: any) {
      alert(err.message || 'Failed to save demand modifier.');
    } finally {
      setSavingModifier(false);
    }
  };

  const formatKES = (val: number, decimals = 0) =>
    `KES ${Number(val || 0).toLocaleString('en-KE', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })}`;

  const renderAlignmentBadge = (status: ForecastDayRow['alignmentStatus']) => {
    if (status === 'OPTIMAL_ALIGNMENT') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
          OPTIMAL ALIGNMENT
        </span>
      );
    }
    if (status === 'UNDER_ROSTERED') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-rose-50 text-rose-700 border border-rose-200 whitespace-nowrap">
          UNDER-ROSTERED
        </span>
      );
    }
    if (status === 'OVER_ROSTERED') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
          OVER-ROSTERED
        </span>
      );
    }
    return (
      <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase bg-gray-100 text-gray-500 border border-gray-200 whitespace-nowrap">
        UNSCHEDULED
      </span>
    );
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <p className="text-[11px] font-bold text-gray-400 tracking-wide mb-1">
            Enterprise Control <span className="mx-1">&rsaquo;</span> AI Copilot{' '}
            <span className="mx-1">&rsaquo;</span>{' '}
            <span className="text-[#041F56]">Dispensing Demand &amp; Capacity Forecasting</span>
          </p>
          <div className="flex items-center gap-2.5">
            <Activity className="w-6 h-6 text-[#0554F4] shrink-0" />
            <h1 className="text-2xl sm:text-3xl font-black text-[#041F56] tracking-tight">
              Predictive Demand &amp; Dispensary Capacity Planning
            </h1>
          </div>
          <p className="text-[#176E84] text-xs sm:text-sm mt-1">
            Historical dispensing models aligning projected patient sales and refill footfall with counter &amp; stockroom capacity and staffing budgets.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchForecast}
          title="Recalculate demand forecast"
          className="p-3 bg-white hover:bg-gray-50 text-gray-600 border border-gray-200 rounded-2xl transition-all shrink-0"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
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
              PROJECTED SALES
            </span>
            <h2 className="text-2xl font-black text-emerald-600 tracking-tight font-mono mt-2">
              {formatKES(summary.projectedSales, 0)}
            </h2>
            <p className="text-[11px] font-bold text-emerald-600/80 mt-1">
              {horizonDays}-Day Horizon
            </p>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl shrink-0">
            <DollarSign className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              PROJECTED DISPENSATIONS
            </span>
            <h2 className="text-2xl font-black text-[#041F56] tracking-tight font-mono mt-2">
              {summary.projectedDispensations.toLocaleString()}
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">Anticipated Sales &amp; Refills</p>
          </div>
          <div className="p-3 bg-blue-50 text-[#0554F4] rounded-2xl shrink-0">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              LABOR BUDGET CEILING
            </span>
            <h2 className="text-2xl font-black text-purple-700 tracking-tight font-mono mt-2">
              {formatKES(summary.laborBudgetCeiling, 0)}
            </h2>
            <p className="text-[11px] font-bold text-purple-600/80 mt-1">
              Target {laborTargetPct}% Labor Ratio
            </p>
          </div>
          <div className="p-3 bg-purple-50 text-purple-700 rounded-2xl shrink-0">
            <Shield className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              OPTIMAL LABOR HOURS
            </span>
            <h2 className="text-2xl font-black text-amber-600 tracking-tight font-mono mt-2">
              {summary.optimalLaborHours} hrs
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">
              Counter &amp; Stockroom Combined
            </p>
          </div>
          <div className="p-3 bg-amber-50 text-amber-600 rounded-2xl shrink-0">
            <Clock className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Forecast Parameters Strip */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-4 w-full">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <label className="text-xs font-bold text-gray-700 whitespace-nowrap">Horizon:</label>
            <select
              value={horizonDays}
              onChange={(e) => setHorizonDays(Number(e.target.value))}
              className="px-3.5 py-2 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
            >
              <option value={7}>Next 7 Days (Standard Sprint)</option>
              <option value={14}>Next 14 Days (Bi-Weekly Cycle)</option>
              <option value={30}>Next 30 Days (Monthly Plan)</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-bold text-gray-700 whitespace-nowrap">
              Seasonal Demand Factor:
            </label>
            <select
              value={surgeFactor}
              onChange={(e) => setSurgeFactor(Number(e.target.value))}
              className="px-3.5 py-2 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
            >
              <option value={0.85}>Quiet / Off-Peak (0.85x)</option>
              <option value={1.0}>Normal Baseline (1.0x)</option>
              <option value={1.15}>Seasonal / Refill Uptick (1.15x)</option>
              <option value={1.3}>Flu / Clinic Surge (1.30x)</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-xs font-bold text-gray-700 whitespace-nowrap">
              Labor Target %:
            </label>
            <input
              type="number"
              min="1"
              max="80"
              step="1"
              value={laborTargetPct}
              onChange={(e) => setLaborTargetPct(Number(e.target.value || 22))}
              className="w-20 px-3 py-2 border border-gray-200 rounded-xl text-xs font-mono font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
            />
          </div>
        </div>

        <div className="flex items-center gap-1.5 text-xs font-bold text-[#0554F4] whitespace-nowrap">
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>
            {summary.confidencePct !== null
              ? `Model Confidence: ${summary.confidencePct}% (${summary.historicalActiveDays} active days)`
              : 'Baseline Ready (Accumulate sales history to calibrate confidence)'}
          </span>
        </div>
      </div>

      {/* Day-by-Day Forecast Cards Strip */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="bg-white p-5 rounded-3xl border border-gray-100 h-56 animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
          {days.map((day, idx) => {
            const isHighlighted = idx === 1 || day.modifierMultiplier > 1.0;
            return (
              <div
                key={day.date}
                className={`bg-white p-5 rounded-3xl shadow-sm flex flex-col justify-between space-y-4 transition-all ${
                  isHighlighted
                    ? 'border-2 border-[#0554F4]/60'
                    : 'border border-gray-100 hover:border-gray-200'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex justify-between items-center text-[11px] font-mono">
                    <span className="font-black text-[#041F56] uppercase">{day.dayShort}</span>
                    <span className="text-gray-400">{day.cardDateLabel}</span>
                  </div>
                  <p className="text-base font-black text-[#041F56] font-mono">
                    {formatKES(day.projectedSales, 0)}
                  </p>
                  <p className="text-xs font-bold text-[#0554F4]">
                    {day.projectedDispensations} Dispensations
                    {day.modifierMultiplier !== 1.0 ? ` (${day.modifierMultiplier}x)` : ''}
                  </p>
                </div>

                <div className="p-3 rounded-2xl bg-gray-50/90 space-y-1.5 text-[11px]">
                  <div className="flex justify-between">
                    <span className="text-gray-400">Active Staff:</span>
                    <span className="font-bold text-[#041F56]">{day.headcount} Staff</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Labor Needed:</span>
                    <span className="font-mono font-bold text-[#041F56]">
                      {day.totalHoursNeeded} hrs
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Budget:</span>
                    <span className="font-mono font-bold text-purple-700">
                      {formatKES(day.budgetCeiling, 0)}
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="w-full py-1.5 px-3 rounded-xl border border-gray-200 bg-white text-center text-[11px] font-bold text-[#041F56] truncate">
                    {day.serviceProfile}
                  </div>
                  <div className="text-center">
                    <button
                      type="button"
                      onClick={() => openModifierModal(day)}
                      className="text-xs font-bold text-[#0554F4] hover:underline"
                    >
                      Adjust Modifier
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Capacity vs. Scheduled Rota Balance Audit Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="px-6 py-5 border-b border-gray-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div>
            <h2 className="text-xs font-black text-[#041F56] uppercase tracking-wider">
              CAPACITY VS. SCHEDULED ROTA BALANCE AUDIT
            </h2>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Comparing projected pharmacy counter &amp; stockroom labor needs against scheduled staff rosters
            </p>
          </div>

          <Link
            href="/dashboard/staff/planner"
            className="text-xs font-bold text-[#0554F4] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
          >
            Staff Schedule Planner <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[980px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/70">
              <tr>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                  DATE
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                  DAY
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider text-right whitespace-nowrap">
                  PROJECTED SALES
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider text-right whitespace-nowrap">
                  COUNTER / DISPENSARY
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider text-right whitespace-nowrap">
                  STOCKROOM / BACK-OFFICE
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider text-right whitespace-nowrap">
                  TOTAL HOURS NEEDED
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider text-right whitespace-nowrap">
                  SCHEDULED ON ROTA
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider text-right whitespace-nowrap">
                  ROTA ALIGNMENT STATUS
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs font-medium">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-14 text-center text-gray-400 animate-pulse">
                    Auditing projected capacity against scheduled rota...
                  </td>
                </tr>
              ) : days.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-14 text-center text-gray-400">
                    No forecast days generated.
                  </td>
                </tr>
              ) : (
                days.map((row) => (
                  <tr key={row.date} className="hover:bg-gray-50/60 transition-colors">
                    <td className="px-6 py-4 font-mono text-gray-700 whitespace-nowrap">
                      {row.formattedDate}
                    </td>
                    <td className="px-6 py-4 font-black text-[#041F56] uppercase whitespace-nowrap">
                      {row.dayFull}
                    </td>
                    <td className="px-6 py-4 text-right font-mono font-black text-emerald-600 whitespace-nowrap">
                      {formatKES(row.projectedSales, 0)}
                    </td>
                    <td className="px-6 py-4 text-right font-mono text-gray-600 whitespace-nowrap">
                      {row.recommendedCounterHours.toFixed(1)} hrs
                    </td>
                    <td className="px-6 py-4 text-right font-mono text-gray-600 whitespace-nowrap">
                      {row.recommendedStockroomHours.toFixed(1)} hrs
                    </td>
                    <td className="px-6 py-4 text-right font-mono font-black text-[#041F56] whitespace-nowrap">
                      {row.totalHoursNeeded.toFixed(1)} hrs
                    </td>
                    <td className="px-6 py-4 text-right font-mono font-bold text-purple-700 whitespace-nowrap">
                      {row.scheduledRotaHours.toFixed(1)} hrs
                    </td>
                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      {renderAlignmentBadge(row.alignmentStatus)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ADJUST DEMAND MODIFIER MODAL */}
      {editingDay && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-black text-[#041F56]">
                  Adjust Demand Modifier ({editingDay.formattedDate})
                </h2>
                <p className="text-xs text-[#176E84] mt-0.5">
                  {editingDay.dayFull} &bull; Persists custom demand multiplier to PostgreSQL
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingDay(null)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveModifier} className="space-y-4">
              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Demand Multiplier (e.g. 1.00 = baseline, 1.25 = +25% surge) *
                </label>
                <input
                  required
                  type="number"
                  min="0.1"
                  max="10"
                  step="0.05"
                  value={multiplierInput}
                  onChange={(e) => setMultiplierInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-mono font-bold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Dispensary Service Profile *
                </label>
                <input
                  required
                  type="text"
                  value={serviceProfileInput}
                  onChange={(e) => setServiceProfileInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Planning Notes
                </label>
                <input
                  type="text"
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  placeholder="Optional reason for modifier adjustment"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setEditingDay(null)}
                  className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingModifier}
                  className="px-5 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md disabled:opacity-50"
                >
                  {savingModifier ? 'Saving...' : 'Save & Recalculate'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}