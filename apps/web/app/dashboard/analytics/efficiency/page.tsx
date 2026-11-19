'use client';

import { useState, useEffect, useCallback, JSX } from 'react';
import { apiClient } from '@/lib/apiClient';
import {
  Users,
  Download,
  RefreshCw,
  Award,
  Star,
  Search,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  UserCheck,
  X,
} from 'lucide-react';

interface BranchOption {
  id: number;
  name: string;
}

interface EfficiencyKpis {
  laborSalesProduced: number;
  activeStaffCount: number;
  totalHoursLogged: number;
  laborEfficiencyPerHour: number;
  shiftCompliancePct: number | null;
  avgAppraisalRating: number | null;
  ratedStaffCount: number;
}

interface StaffLeagueRow {
  userId: number;
  fullName: string;
  email: string | null;
  role: string;
  branchId: number | null;
  branchName: string;
  salesProduced: number;
  ordersCount: number;
  voidedCount: number;
  avgTicket: number;
  hoursClocked: number;
  totalShifts: number;
  revenuePerHour: number;
  shiftCompliancePct: number | null;
  rating: number | null;
  reviewNotes: string | null;
  reviewerName: string | null;
  talentTier: 'TOP_PERFORMER' | 'MEETING_TARGET' | 'NEEDS_COACHING' | 'UNRATED';
}

interface RoleBenchmarkRow {
  role: string;
  staffCount: number;
  totalRevenue: number;
  revenuePerHour: number;
  avgRating: number | null;
}

type SortKey = 'SALES' | 'ORDERS' | 'EFFICIENCY' | 'RATING';

function getDefaultDateRange() {
  const now = new Date();
  const end = now.toISOString().slice(0, 10);
  const startDt = new Date(now.getFullYear(), now.getMonth(), 1);
  const start = startDt.toISOString().slice(0, 10);
  return { start, end };
}

export default function StaffEfficiencyAnalyticsPage(): JSX.Element {
  const defaults = getDefaultDateRange();

  const [startDate, setStartDate] = useState(defaults.start);
  const [endDate, setEndDate] = useState(defaults.end);
  const [tierFilter, setTierFilter] = useState('ALL');
  const [branchId, setBranchId] = useState('ALL');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [kpis, setKpis] = useState<EfficiencyKpis>({
    laborSalesProduced: 0,
    activeStaffCount: 0,
    totalHoursLogged: 0,
    laborEfficiencyPerHour: 0,
    shiftCompliancePct: null,
    avgAppraisalRating: null,
    ratedStaffCount: 0,
  });
  const [topProducer, setTopProducer] = useState<StaffLeagueRow | null>(null);
  const [roleBenchmarks, setRoleBenchmarks] = useState<RoleBenchmarkRow[]>([]);
  const [league, setLeague] = useState<StaffLeagueRow[]>([]);

  // League Table Sort & Search
  const [sortBy, setSortBy] = useState<SortKey>('SALES');
  const [searchTerm, setSearchTerm] = useState('');

  // Appraisal Modal State
  const [appraisingStaff, setAppraisingStaff] = useState<StaffLeagueRow | null>(null);
  const [ratingInput, setRatingInput] = useState('4.0');
  const [reviewNotesInput, setReviewNotesInput] = useState('');
  const [savingAppraisal, setSavingAppraisal] = useState(false);

  const fetchEfficiencyData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({
        startDate,
        endDate,
        branchId,
        tier: tierFilter,
      });
      const data = await apiClient(`/api/reports/analytics/efficiency?${params.toString()}`);
      if (data) {
        setBranches(Array.isArray(data.branches) ? data.branches : []);
        if (data.kpis) setKpis(data.kpis);
        setTopProducer(data.topProducer || null);
        setRoleBenchmarks(Array.isArray(data.roleBenchmarks) ? data.roleBenchmarks : []);
        setLeague(Array.isArray(data.league) ? data.league : []);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load staff performance & productivity analytics.');
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, branchId, tierFilter]);

  useEffect(() => {
    fetchEfficiencyData();
  }, [fetchEfficiencyData]);

  const triggerCsvExport = async (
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
      await apiClient('/api/reports/analytics/efficiency/export-audit', {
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

  const handleExportLeagueCsv = () => {
    triggerCsvExport(
      `SmartCare_Staff_Productivity_League_${startDate}_to_${endDate}.csv`,
      'Pharmacy Staff Productivity & Efficiency League',
      [
        'Employee Name',
        'Email',
        'Role',
        'Branch',
        'Sales Produced (KES)',
        'Sales Count',
        'Avg Ticket (KES)',
        'Hours Clocked',
        'Revenue/Hr (KES)',
        'Shift Compliance %',
        'Appraisal Rating',
        'Talent Tier',
      ],
      visibleLeague.map((s) => [
        s.fullName,
        s.email || '',
        s.role,
        s.branchName,
        s.salesProduced.toFixed(2),
        s.ordersCount,
        s.avgTicket.toFixed(2),
        s.hoursClocked.toFixed(1),
        s.revenuePerHour.toFixed(2),
        s.shiftCompliancePct !== null ? `${s.shiftCompliancePct}%` : 'N/A',
        s.rating !== null ? s.rating.toFixed(1) : 'Unrated',
        s.talentTier,
      ])
    );
  };

  const handleExportBenchmarksCsv = () => {
    triggerCsvExport(
      `SmartCare_Role_Productivity_Benchmarks_${startDate}_to_${endDate}.csv`,
      'Pharmacy Role Group Productivity Benchmarks',
      ['Role', 'Staff Count', 'Total Revenue (KES)', 'Revenue/Hr (KES)', 'Avg Appraisal Rating'],
      roleBenchmarks.map((r) => [
        r.role,
        r.staffCount,
        r.totalRevenue.toFixed(2),
        r.revenuePerHour.toFixed(2),
        r.avgRating !== null ? r.avgRating.toFixed(1) : 'Unrated',
      ])
    );
  };

  const openAppraisalModal = (member: StaffLeagueRow) => {
    setAppraisingStaff(member);
    setRatingInput(member.rating !== null ? String(member.rating) : '4.0');
    setReviewNotesInput(member.reviewNotes || '');
  };

  const handleSaveAppraisal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!appraisingStaff) return;
    try {
      setSavingAppraisal(true);
      setFeedback(null);
      const res = await apiClient('/api/reports/analytics/efficiency/appraisals', {
        method: 'POST',
        body: JSON.stringify({
          staffUserId: appraisingStaff.userId,
          rating: Number(ratingInput),
          reviewNotes: reviewNotesInput.trim() || null,
          startDate,
          endDate,
        }),
      });
      setAppraisingStaff(null);
      setFeedback({ type: 'success', text: res?.message || 'Appraisal saved.' });
      await fetchEfficiencyData();
    } catch (err: any) {
      alert(err.message || 'Failed to save appraisal rating.');
    } finally {
      setSavingAppraisal(false);
    }
  };

  const visibleLeague = league
    .filter((member) => {
      const q = searchTerm.trim().toLowerCase();
      if (!q) return true;
      return (
        member.fullName.toLowerCase().includes(q) ||
        (member.email || '').toLowerCase().includes(q) ||
        member.role.toLowerCase().includes(q) ||
        member.branchName.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      if (sortBy === 'ORDERS') return b.ordersCount - a.ordersCount;
      if (sortBy === 'EFFICIENCY') return b.revenuePerHour - a.revenuePerHour;
      if (sortBy === 'RATING') return (b.rating ?? -1) - (a.rating ?? -1);
      return b.salesProduced - a.salesProduced;
    });

  const maxRoleRevenue = Math.max(...roleBenchmarks.map((r) => r.totalRevenue), 1);

  const formatKES = (val: number, decimals = 2) =>
    `KES ${Number(val || 0).toLocaleString('en-KE', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })}`;

  const renderTierBadge = (tier: StaffLeagueRow['talentTier']) => {
    if (tier === 'TOP_PERFORMER') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1 whitespace-nowrap">
          <Star className="w-3 h-3" /> Top Performer
        </span>
      );
    }
    if (tier === 'MEETING_TARGET') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-blue-50 text-[#0554F4] border border-blue-200 inline-flex items-center gap-1 whitespace-nowrap">
          <UserCheck className="w-3 h-3" /> Meeting Target
        </span>
      );
    }
    if (tier === 'NEEDS_COACHING') {
      return (
        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200 inline-flex items-center gap-1 whitespace-nowrap">
          <AlertCircle className="w-3 h-3" /> Needs Coaching
        </span>
      );
    }
    return (
      <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-gray-100 text-gray-500 border border-gray-200 whitespace-nowrap">
        Unrated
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
            <span className="text-[#041F56]">Workforce &amp; Dispensary Efficiency</span>
          </p>
          <div className="flex items-center gap-2.5">
            <Users className="w-6 h-6 text-[#0554F4] shrink-0" />
            <h1 className="text-2xl sm:text-3xl font-black text-[#041F56] tracking-tight">
              Employee Performance &amp; Labor Productivity
            </h1>
          </div>
          <p className="text-[#176E84] text-xs sm:text-sm mt-1">
            Audit individual dispensing revenue productivity, labor efficiency per shift hour, Z-report till compliance, and supervisor appraisals.
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full lg:w-auto">
          <button
            type="button"
            disabled={visibleLeague.length === 0 || loading}
            onClick={handleExportLeagueCsv}
            className="flex-1 lg:flex-none px-4 py-2.5 bg-white hover:bg-gray-50 text-[#041F56] border border-gray-200 rounded-xl text-xs font-bold shadow-sm transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-[#0554F4]" /> Export League (CSV)
          </button>

          <button
            type="button"
            onClick={fetchEfficiencyData}
            title="Refresh productivity analytics"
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
          value={tierFilter}
          onChange={(e) => setTierFilter(e.target.value)}
          className="px-4 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
        >
          <option value="ALL">All Performance Tiers</option>
          <option value="TOP_PERFORMER">Top Performers (4.5+)</option>
          <option value="MEETING_TARGET">Meeting Target (3.5 – 4.4)</option>
          <option value="NEEDS_COACHING">Needs Coaching (&lt; 3.5)</option>
          <option value="UNRATED">Unrated Staff</option>
        </select>

        <select
          value={branchId}
          onChange={(e) => setBranchId(e.target.value)}
          className="px-4 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
        >
          <option value="ALL">All Pharmacy Branches ({branches.length})</option>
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
            LABOR SALES PRODUCED
          </span>
          <h2 className="text-xl font-black text-[#041F56] tracking-tight font-mono mt-1.5 truncate">
            {formatKES(kpis.laborSalesProduced, 0)}
          </h2>
          <p className="text-[11px] font-bold text-gray-400 mt-1">
            {kpis.activeStaffCount} Active Staff Members
          </p>
        </div>

        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
            TOTAL HOURS LOGGED
          </span>
          <h2 className="text-xl font-black text-[#0554F4] tracking-tight font-mono mt-1.5">
            {kpis.totalHoursLogged} Hrs
          </h2>
          <p className="text-[11px] font-bold text-gray-400 mt-1">Clocked Till Shift Work</p>
        </div>

        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
            LABOR EFFICIENCY
          </span>
          <h2 className="text-xl font-black text-emerald-600 tracking-tight font-mono mt-1.5 truncate">
            {formatKES(kpis.laborEfficiencyPerHour, 0)}/hr
          </h2>
          <p className="text-[11px] font-bold text-emerald-600/80 mt-1">Revenue per Shift Hour</p>
        </div>

        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
            SHIFT COMPLIANCE
          </span>
          <h2 className="text-xl font-black text-indigo-700 tracking-tight font-mono mt-1.5">
            {kpis.shiftCompliancePct !== null ? `${kpis.shiftCompliancePct}%` : '—'}
          </h2>
          <p className="text-[11px] font-bold text-emerald-600 mt-1 inline-flex items-center gap-1">
            <ShieldCheck className="w-3 h-3" /> Balanced Z-Report Tills
          </p>
        </div>

        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
            APPRAISAL RATING
          </span>
          <h2 className="text-xl font-black text-amber-600 tracking-tight font-mono mt-1.5 inline-flex items-center gap-1">
            {kpis.avgAppraisalRating !== null ? (
              <>
                {kpis.avgAppraisalRating.toFixed(1)}
                <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
              </>
            ) : (
              '—'
            )}
          </h2>
          <p className="text-[11px] font-bold text-gray-400 mt-1">
            {kpis.ratedStaffCount > 0
              ? `Scale: 1.0 – 5.0 (${kpis.ratedStaffCount} rated)`
              : 'No appraisals logged yet'}
          </p>
        </div>
      </div>

      {/* Middle Row: Top Sales Producer + Role Group Productivity Benchmarks */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 w-full">
        {/* Left: Top Sales Producer */}
        <div className="xl:col-span-4 bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col justify-between space-y-4">
          <div className="flex justify-between items-start">
            <div>
              <h2 className="text-sm font-black text-[#041F56]">Top Sales Producer</h2>
              <p className="text-[11px] text-gray-400 mt-0.5">
                Leading operator by closed pharmacy revenue
              </p>
            </div>
            <Award className="w-4 h-4 text-[#0554F4] shrink-0" />
          </div>

          {topProducer ? (
            <div className="p-4 rounded-2xl bg-[#F5F8FE] border border-blue-100 flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-2xl bg-[#0554F4] text-white font-black text-sm flex items-center justify-center shrink-0">
                {topProducer.fullName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-black text-[#041F56] truncate">{topProducer.fullName}</p>
                <p className="text-[10px] font-black text-[#0554F4] uppercase tracking-wider mt-0.5">
                  {topProducer.role} &bull; {formatKES(topProducer.salesProduced, 0)}
                </p>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-2xl bg-gray-50 border border-gray-100 text-xs text-gray-400 text-center">
              No closed staff sales recorded in this timeframe.
            </div>
          )}

          <p className="text-[11px] text-gray-400 leading-relaxed">
            Recognized based on combined closed checkout velocity, low void frequency, and balanced Z-report till reliability.
          </p>
        </div>

        {/* Right: Role Group Productivity Benchmarks */}
        <div className="xl:col-span-8 bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col space-y-5">
          <div className="flex justify-between items-start gap-3">
            <div>
              <h2 className="text-sm font-black text-[#041F56]">
                Role Group Productivity Benchmarks
              </h2>
              <p className="text-[11px] text-gray-400 mt-0.5">
                Revenue generation &amp; labor efficiency grouped by operational pharmacy role
              </p>
            </div>
            <button
              type="button"
              disabled={roleBenchmarks.length === 0}
              onClick={handleExportBenchmarksCsv}
              className="text-xs font-bold text-[#0554F4] hover:underline whitespace-nowrap disabled:opacity-40"
            >
              Export Benchmarks
            </button>
          </div>

          {loading ? (
            <div className="py-10 text-center text-xs text-gray-400 animate-pulse">
              Computing role group benchmarks...
            </div>
          ) : roleBenchmarks.length === 0 ? (
            <div className="py-10 text-center text-xs text-gray-400">
              No active staff roles found for the selected filter.
            </div>
          ) : (
            <div className="space-y-4">
              {roleBenchmarks.map((group) => {
                const widthPct =
                  group.totalRevenue > 0
                    ? Math.max(4, Math.round((group.totalRevenue / maxRoleRevenue) * 100))
                    : 4;
                return (
                  <div key={group.role} className="space-y-1.5">
                    <div className="flex flex-wrap justify-between items-center gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-black text-[#041F56] uppercase">{group.role}</span>
                        <span className="text-[11px] font-mono text-gray-400 whitespace-nowrap">
                          ({group.staffCount} staff &bull; {formatKES(group.revenuePerHour, 0)}/hr)
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        {group.avgRating !== null && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 text-[10px] font-mono font-black inline-flex items-center gap-0.5">
                            <Star className="w-2.5 h-2.5 fill-amber-500 text-amber-500" />
                            {group.avgRating.toFixed(1)}
                          </span>
                        )}
                        <span className="font-mono font-black text-[#041F56] whitespace-nowrap">
                          {formatKES(group.totalRevenue, 0)}
                        </span>
                      </div>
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

      {/* Staff Productivity & Attendance League Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-gray-100 flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-4">
          <div>
            <h2 className="text-xs font-black text-[#041F56] uppercase tracking-wider">
              STAFF PRODUCTIVITY &amp; COMPLIANCE LEAGUE TABLE ({visibleLeague.length} STAFF)
            </h2>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Auditable operational performance, shift efficiency indices, and appraisal ratings
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className="px-3.5 py-2 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
            >
              <option value="SALES">Highest Sales Produced</option>
              <option value="ORDERS">Highest Sales Volume</option>
              <option value="EFFICIENCY">Highest Revenue / Hr</option>
              <option value="RATING">Highest Appraisal Rating</option>
            </select>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search employee..."
                className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-xs font-medium text-gray-900 bg-gray-50/50 outline-none focus:ring-2 focus:ring-[#0554F4]"
              />
            </div>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[1160px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/70">
              <tr>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  EMPLOYEE
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider whitespace-nowrap">
                  ROLE &amp; BRANCH
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  SALES PRODUCED
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  SALES
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  AVG TICKET
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  HOURS CLOCKED
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  REVENUE/HR
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  SHIFT COMPLIANCE
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  RATING
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-500 uppercase tracking-wider text-right whitespace-nowrap">
                  TALENT TIER
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs font-medium">
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-6 py-16 text-center text-gray-400 animate-pulse">
                    Auditing pharmacy staff productivity and shift logs...
                  </td>
                </tr>
              ) : visibleLeague.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-6 py-16 text-center text-gray-400">
                    No staff members match your active filter criteria.
                  </td>
                </tr>
              ) : (
                visibleLeague.map((member) => (
                  <tr key={member.userId} className="hover:bg-gray-50/60 transition-colors">
                    <td className="px-6 py-4">
                      <p className="font-bold text-[#041F56]">{member.fullName}</p>
                      <p className="text-[10px] text-gray-400 mt-0.5">{member.email || '—'}</p>
                    </td>

                    <td className="px-6 py-4 whitespace-nowrap">
                      <p className="font-black text-[#041F56] uppercase text-[11px]">
                        {member.role}
                      </p>
                      <p className="text-[10px] text-gray-400 mt-0.5">{member.branchName}</p>
                    </td>

                    <td className="px-6 py-4 text-right font-mono font-black text-[#0554F4] whitespace-nowrap">
                      {formatKES(member.salesProduced)}
                    </td>

                    <td className="px-6 py-4 text-right font-mono font-bold text-[#041F56] whitespace-nowrap">
                      {member.ordersCount}
                    </td>

                    <td className="px-6 py-4 text-right font-mono text-gray-600 whitespace-nowrap">
                      {formatKES(member.avgTicket)}
                    </td>

                    <td className="px-6 py-4 text-right font-mono text-gray-700 whitespace-nowrap">
                      {member.hoursClocked.toFixed(1)} hrs
                    </td>

                    <td className="px-6 py-4 text-right font-mono font-bold text-emerald-600 whitespace-nowrap">
                      {formatKES(member.revenuePerHour)}
                    </td>

                    <td className="px-6 py-4 text-right font-mono font-bold text-gray-800 whitespace-nowrap">
                      {member.shiftCompliancePct !== null ? `${member.shiftCompliancePct}%` : '—'}
                    </td>

                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openAppraisalModal(member)}
                        title="Record or update supervisor appraisal"
                        className="inline-flex items-center gap-1 font-mono font-black text-amber-600 hover:text-amber-800 hover:underline"
                      >
                        {member.rating !== null ? (
                          <>
                            <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                            {member.rating.toFixed(1)}
                          </>
                        ) : (
                          <span className="text-[11px] font-sans font-bold text-[#0554F4]">
                            Rate Staff
                          </span>
                        )}
                      </button>
                    </td>

                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      {renderTierBadge(member.talentTier)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* SUPERVISOR APPRAISAL RATING MODAL */}
      {appraisingStaff && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-black text-[#041F56]">Record Staff Appraisal</h2>
                <p className="text-xs text-[#176E84] mt-0.5">
                  {appraisingStaff.fullName} &bull; {appraisingStaff.role}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAppraisingStaff(null)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAppraisal} className="space-y-4">
              <div className="p-4 bg-[#F5F8FE] border border-blue-100 rounded-2xl space-y-1.5 text-xs">
                <div className="flex justify-between text-gray-600">
                  <span>Sales Produced ({startDate} – {endDate})</span>
                  <span className="font-mono font-bold text-[#041F56]">
                    {formatKES(appraisingStaff.salesProduced)}
                  </span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>Clocked Shift Hours</span>
                  <span className="font-mono font-bold">
                    {appraisingStaff.hoursClocked.toFixed(1)} hrs ({appraisingStaff.totalShifts} shifts)
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Appraisal Score (1.0 – 5.0) *
                </label>
                <input
                  required
                  type="number"
                  min="1.0"
                  max="5.0"
                  step="0.1"
                  value={ratingInput}
                  onChange={(e) => setRatingInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-mono font-bold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Performance Review Notes
                </label>
                <input
                  type="text"
                  value={reviewNotesInput}
                  onChange={(e) => setReviewNotesInput(e.target.value)}
                  placeholder="Optional supervisor review comment"
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setAppraisingStaff(null)}
                  className="px-4 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingAppraisal}
                  className="px-5 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md disabled:opacity-50"
                >
                  {savingAppraisal ? 'Saving...' : 'Save Appraisal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}