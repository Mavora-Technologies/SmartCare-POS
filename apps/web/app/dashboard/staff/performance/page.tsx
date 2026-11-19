'use client';

import { useState, useEffect, useCallback, JSX } from 'react';
import { apiClient } from '@/lib/apiClient';
import {
  Award,
  Plus,
  RefreshCw,
  TrendingUp,
  UserCheck,
  FileText,
  Trophy,
  Search,
  Target,
  Star,
  X,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';

interface LeaderboardRow {
  rank: number;
  userId: number;
  fullName: string;
  email: string | null;
  role: string;
  branchName: string;
  grossSales: number;
  checksFulfilled: number;
  avgCheckValue: number;
  attendanceReliabilityPct: number | null;
  latestRating: number | null;
  latestCycle: string | null;
  latestNotes: string | null;
}

interface StaffOption {
  userId: number;
  fullName: string;
  role: string;
  grossSales: number;
  avgCheckValue: number;
}

interface AppraisalRecord {
  id: number;
  staffUserId: number;
  staffName: string;
  staffRole: string;
  rating: number;
  reviewCycle: string;
  targetSales: number;
  achievedSales: number;
  avgBasket: number;
  bonusAllocation: number;
  reviewNotes: string | null;
  reviewerName: string | null;
  createdAt: string;
}

interface PerformanceKpis {
  teamScoreRating: number | null;
  appraisalsCount: number;
  associateSalesTotal: number;
  attendanceIndexPct: number | null;
  formalAppraisalsCount: number;
}

interface CompetencyScore {
  key: string;
  label: string;
  score: number;
}

const INITIAL_COMPETENCIES: CompetencyScore[] = [
  { key: 'counseling_accuracy', label: 'Patient Counseling & Dispensing Accuracy', score: 4 },
  { key: 'punctuality_shifts', label: 'Punctuality & Shift Attendance', score: 4 },
  { key: 'counter_velocity', label: 'Prescription & Counter Velocity', score: 4 },
  { key: 'fefo_compliance', label: 'FEFO Stock & Cold-Chain Discipline', score: 4 },
];

export default function StaffPerformancePage(): JSX.Element {
  const [kpis, setKpis] = useState<PerformanceKpis>({
    teamScoreRating: null,
    appraisalsCount: 0,
    associateSalesTotal: 0,
    attendanceIndexPct: null,
    formalAppraisalsCount: 0,
  });
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [staffOptions, setStaffOptions] = useState<StaffOption[]>([]);
  const [appraisals, setAppraisals] = useState<AppraisalRecord[]>([]);

  const [activeTab, setActiveTab] = useState<'LEADERBOARD' | 'APPRAISALS'>('LEADERBOARD');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Conduct Staff Performance Appraisal Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [competencies, setCompetencies] = useState<CompetencyScore[]>(INITIAL_COMPETENCIES);
  const [formData, setFormData] = useState({
    staffUserId: '',
    reviewCycle: 'Monthly Review',
    rating: '4.0',
    targetSales: '',
    achievedSales: '',
    avgBasket: '',
    bonusAllocation: '',
    reviewNotes: '',
  });

  const fetchPerformanceTower = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({ q: searchTerm.trim() });
      const data = await apiClient(`/api/shift-planner/performance?${params.toString()}`);
      if (data) {
        if (data.kpis) setKpis(data.kpis);
        setLeaderboard(Array.isArray(data.leaderboard) ? data.leaderboard : []);
        setStaffOptions(Array.isArray(data.allStaffOptions) ? data.allStaffOptions : []);
        setAppraisals(Array.isArray(data.appraisals) ? data.appraisals : []);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load staff performance & appraisal tower.');
    } finally {
      setLoading(false);
    }
  }, [searchTerm]);

  useEffect(() => {
    fetchPerformanceTower();
  }, [fetchPerformanceTower]);

  const computeAverageFromCompetencies = (list: CompetencyScore[]) => {
    if (list.length === 0) return 4.0;
    const avg = list.reduce((sum, c) => sum + c.score, 0) / list.length;
    return Number(avg.toFixed(1));
  };

  const openAppraisalModal = (prefillStaff?: LeaderboardRow) => {
    const target =
      prefillStaff ||
      (staffOptions[0]
        ? {
            rank: 1,
            userId: staffOptions[0].userId,
            fullName: staffOptions[0].fullName,
            email: null,
            role: staffOptions[0].role,
            branchName: '',
            grossSales: staffOptions[0].grossSales,
            checksFulfilled: 0,
            avgCheckValue: staffOptions[0].avgCheckValue,
            attendanceReliabilityPct: null,
            latestRating: null,
            latestCycle: null,
            latestNotes: null,
          }
        : null);

    const freshComp = INITIAL_COMPETENCIES.map((c) => ({ ...c, score: 4 }));
    setCompetencies(freshComp);
    setFormData({
      staffUserId: target ? String(target.userId) : '',
      reviewCycle: 'Monthly Review',
      rating: target?.latestRating ? String(target.latestRating) : '4.0',
      targetSales: '',
      achievedSales: target ? String(target.grossSales) : '',
      avgBasket: target ? String(target.avgCheckValue) : '',
      bonusAllocation: '',
      reviewNotes: '',
    });
    setIsModalOpen(true);
  };

  const handleSelectStaffInModal = (uidStr: string) => {
    const found = staffOptions.find((s) => String(s.userId) === uidStr);
    setFormData((prev) => ({
      ...prev,
      staffUserId: uidStr,
      achievedSales: found ? String(found.grossSales) : prev.achievedSales,
      avgBasket: found ? String(found.avgCheckValue) : prev.avgBasket,
    }));
  };

  const handleSetCompetencyStar = (compKey: string, starValue: number) => {
    const nextComp = competencies.map((c) =>
      c.key === compKey ? { ...c, score: starValue } : c
    );
    setCompetencies(nextComp);
    const derivedAvg = computeAverageFromCompetencies(nextComp);
    setFormData((prev) => ({ ...prev, rating: String(derivedAvg) }));
  };

  const handleSubmitAppraisal = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      setFeedback(null);
      const res = await apiClient('/api/shift-planner/performance/appraisals', {
        method: 'POST',
        body: JSON.stringify({
          staffUserId: Number(formData.staffUserId),
          reviewCycle: formData.reviewCycle,
          rating: Number(formData.rating),
          targetSales: Number(formData.targetSales || 0),
          achievedSales: Number(formData.achievedSales || 0),
          avgBasket: Number(formData.avgBasket || 0),
          bonusAllocation: Number(formData.bonusAllocation || 0),
          competencies,
          reviewNotes: formData.reviewNotes.trim(),
        }),
      });
      setIsModalOpen(false);
      setFeedback({ type: 'success', text: res?.message || 'Appraisal recorded.' });
      await fetchPerformanceTower();
    } catch (err: any) {
      alert(err.message || 'Failed to submit appraisal.');
    } finally {
      setSubmitting(false);
    }
  };

  const formatKES = (val: number, decimals = 0) =>
    `KES ${Number(val || 0).toLocaleString('en-KE', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    })}`;

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <p className="text-[11px] font-bold text-gray-400 tracking-wide mb-1">
            Staff Directory <span className="mx-1">&rsaquo;</span>{' '}
            <span className="text-[#041F56]">Talent &amp; Workforce Performance</span>
          </p>
          <div className="flex items-center gap-2.5">
            <Award className="w-6 h-6 text-[#0554F4] shrink-0" />
            <h1 className="text-2xl sm:text-3xl font-black text-[#041F56] tracking-tight">
              Workforce Performance &amp; KPI Evaluation Tower
            </h1>
          </div>
          <p className="text-[#176E84] text-xs sm:text-sm mt-1">
            Monitor real-time pharmacy dispensing throughput, average basket values, till reliability, and conduct structured periodic appraisals.
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full lg:w-auto">
          <button
            type="button"
            onClick={() => openAppraisalModal()}
            className="flex-1 lg:flex-none bg-[#0554F4] hover:bg-blue-700 text-white px-5 py-3 rounded-2xl text-xs font-bold shadow-md shadow-blue-500/20 transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> New Appraisal
          </button>

          <button
            type="button"
            onClick={fetchPerformanceTower}
            title="Refresh workforce performance"
            className="p-3 bg-white hover:bg-gray-50 text-gray-600 border border-gray-200 rounded-2xl transition-all shrink-0"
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
              TEAM SCORE RATING
            </span>
            <h2 className="text-2xl font-black text-[#041F56] tracking-tight font-mono mt-2 inline-flex items-center gap-1.5">
              {kpis.teamScoreRating !== null ? (
                <>
                  <Star className="w-5 h-5 fill-amber-400 text-amber-400" />
                  <span>{kpis.teamScoreRating.toFixed(1)}</span>
                  <span className="text-xs font-bold text-gray-400 font-sans">/ 5.0</span>
                </>
              ) : (
                '—'
              )}
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">
              {kpis.appraisalsCount > 0
                ? `${kpis.appraisalsCount} Appraisal(s) Recorded`
                : 'No appraisals logged yet'}
            </p>
          </div>
          <div className="p-3 bg-amber-50 text-amber-600 rounded-2xl shrink-0">
            <Award className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              ASSOCIATE SALES TOTAL
            </span>
            <h2 className="text-2xl font-black text-[#041F56] tracking-tight font-mono mt-2 truncate">
              {formatKES(kpis.associateSalesTotal, 0)}
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">Attributed Pharmacy Sales</p>
          </div>
          <div className="p-3 bg-blue-50 text-[#0554F4] rounded-2xl shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              ATTENDANCE INDEX
            </span>
            <h2 className="text-2xl font-black text-emerald-600 tracking-tight font-mono mt-2">
              {kpis.attendanceIndexPct !== null ? `${kpis.attendanceIndexPct}%` : '—'}
            </h2>
            <p className="text-[11px] font-bold text-emerald-600 mt-1">
              {kpis.attendanceIndexPct !== null ? 'Balanced Shift Record' : 'Awaiting Shift Closures'}
            </p>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl shrink-0">
            <UserCheck className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black tracking-wider text-gray-400 uppercase">
              FORMAL APPRAISALS
            </span>
            <h2 className="text-2xl font-black text-purple-700 tracking-tight font-mono mt-2">
              {kpis.formalAppraisalsCount}
            </h2>
            <p className="text-[11px] font-bold text-gray-400 mt-1">Completed Reviews</p>
          </div>
          <div className="p-3 bg-purple-50 text-purple-700 rounded-2xl shrink-0">
            <FileText className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Main Content Card: Tabs + Search + Leaderboard / Appraisal Records */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-gray-100 flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('LEADERBOARD')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all inline-flex items-center gap-2 whitespace-nowrap ${
                activeTab === 'LEADERBOARD'
                  ? 'bg-[#041F56] text-white shadow-sm'
                  : 'bg-gray-100/80 text-gray-600 hover:bg-gray-200/70'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" /> Live Sales &amp; Efficiency Leaderboard
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('APPRAISALS')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all inline-flex items-center gap-2 whitespace-nowrap ${
                activeTab === 'APPRAISALS'
                  ? 'bg-[#041F56] text-white shadow-sm'
                  : 'bg-gray-100/80 text-gray-600 hover:bg-gray-200/70'
              }`}
            >
              <FileText className="w-3.5 h-3.5" /> Formal Appraisal Records ({appraisals.length})
            </button>
          </div>

          <div className="relative w-full lg:w-80">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search associate or role..."
              className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-xl text-xs font-medium text-gray-900 bg-gray-50/50 outline-none focus:ring-2 focus:ring-[#0554F4]"
            />
          </div>
        </div>

        {activeTab === 'LEADERBOARD' ? (
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[1060px] divide-y divide-gray-100 text-left">
              <thead className="bg-gray-50/70">
                <tr>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                    RANK &amp; ASSOCIATE
                  </th>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                    OPERATIONAL ROLE
                  </th>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                    BASE BRANCH
                  </th>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                    GROSS SALES GENERATED
                  </th>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                    SALES FULFILLED
                  </th>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                    AVG BASKET VALUE
                  </th>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                    ATTENDANCE RELIABILITY
                  </th>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider text-right whitespace-nowrap">
                    ACTIONS
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-xs font-medium">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-16 text-center text-gray-400 animate-pulse">
                      Loading pharmacy staff leaderboard...
                    </td>
                  </tr>
                ) : leaderboard.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-16 text-center text-gray-400">
                      No staff members match your search filter.
                    </td>
                  </tr>
                ) : (
                  leaderboard.map((row) => (
                    <tr key={row.userId} className="hover:bg-gray-50/60 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <span className="w-6 h-6 rounded-full bg-amber-50 border border-amber-200 text-amber-800 font-mono font-black text-[11px] flex items-center justify-center shrink-0">
                            {row.rank}
                          </span>
                          <div>
                            <p className="font-bold text-[#041F56]">{row.fullName}</p>
                            {row.latestRating !== null && (
                              <p className="text-[10px] font-mono text-amber-600">
                                Rating: {row.latestRating.toFixed(1)} / 5.0
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="px-2.5 py-1 rounded bg-gray-100 text-gray-700 text-[10px] font-mono font-bold uppercase">
                          {row.role}
                        </span>
                      </td>

                      <td className="px-6 py-4 text-gray-600 whitespace-nowrap">{row.branchName}</td>

                      <td className="px-6 py-4 font-mono font-bold text-[#0554F4] whitespace-nowrap">
                        {formatKES(row.grossSales, 0)}
                      </td>

                      <td className="px-6 py-4 font-mono text-gray-700 whitespace-nowrap">
                        {row.checksFulfilled} {row.checksFulfilled === 1 ? 'sale' : 'sales'}
                      </td>

                      <td className="px-6 py-4 font-mono text-gray-700 whitespace-nowrap">
                        {formatKES(row.avgCheckValue, 0)}
                      </td>

                      <td className="px-6 py-4 whitespace-nowrap">
                        {row.attendanceReliabilityPct !== null ? (
                          <div className="flex items-center gap-2.5">
                            <div className="w-16 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                              <div
                                style={{ width: `${row.attendanceReliabilityPct}%` }}
                                className="h-full bg-emerald-500 rounded-full"
                              />
                            </div>
                            <span className="font-mono text-[11px] font-bold text-gray-700">
                              {row.attendanceReliabilityPct}%
                            </span>
                          </div>
                        ) : (
                          <span className="text-[11px] font-mono text-gray-400">—</span>
                        )}
                      </td>

                      <td className="px-6 py-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openAppraisalModal(row)}
                          className="px-3.5 py-1.5 bg-white hover:bg-[#F5F8FE] text-[#0554F4] border border-blue-200 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 transition-all"
                        >
                          <Target className="w-3.5 h-3.5" /> Evaluate
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          /* TAB 2: FORMAL APPRAISAL RECORDS */
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[960px] divide-y divide-gray-100 text-left">
              <thead className="bg-gray-50/70">
                <tr>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                    STAFF MEMBER
                  </th>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                    CYCLE
                  </th>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                    RATING
                  </th>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider text-right whitespace-nowrap">
                    ACHIEVED SALES
                  </th>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider">
                    FEEDBACK &amp; COACHING NOTES
                  </th>
                  <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                    REVIEWED BY
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-xs font-medium">
                {appraisals.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-16 text-center text-gray-400">
                      No formal staff appraisals recorded yet. Click{' '}
                      <strong className="text-gray-600">New Appraisal</strong> to start.
                    </td>
                  </tr>
                ) : (
                  appraisals.map((app) => (
                    <tr key={app.id} className="hover:bg-gray-50/60 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <p className="font-bold text-[#041F56]">{app.staffName}</p>
                        <p className="text-[10px] font-mono text-gray-400">{app.staffRole}</p>
                      </td>
                      <td className="px-6 py-4 font-semibold text-gray-700 whitespace-nowrap">
                        {app.reviewCycle}
                      </td>
                      <td className="px-6 py-4 font-mono font-black text-amber-600 whitespace-nowrap">
                        {app.rating.toFixed(1)} / 5.0
                      </td>
                      <td className="px-6 py-4 text-right font-mono font-bold text-[#0554F4] whitespace-nowrap">
                        {formatKES(app.achievedSales, 0)}
                      </td>
                      <td className="px-6 py-4 max-w-md text-gray-600">
                        {app.reviewNotes || '—'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <p className="font-semibold text-gray-700">{app.reviewerName || '—'}</p>
                        <p className="text-[10px] font-mono text-gray-400">
                          {app.createdAt ? new Date(app.createdAt).toLocaleDateString('en-KE') : ''}
                        </p>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* CONDUCT STAFF PERFORMANCE APPRAISAL MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 max-h-[92vh] overflow-y-auto animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-xl font-black text-[#041F56]">
                  Conduct Staff Performance Appraisal
                </h2>
                <p className="text-xs text-[#176E84] mt-0.5">
                  Evaluate pharmacy competencies, align sales targets, and record coaching goals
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

            <form onSubmit={handleSubmitAppraisal} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Employee *
                  </label>
                  <select
                    required
                    value={formData.staffUserId}
                    onChange={(e) => handleSelectStaffInModal(e.target.value)}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    <option value="">-- Select Staff --</option>
                    {staffOptions.map((s) => (
                      <option key={s.userId} value={s.userId}>
                        {s.fullName} ({s.role})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Cycle *
                  </label>
                  <select
                    required
                    value={formData.reviewCycle}
                    onChange={(e) => setFormData({ ...formData, reviewCycle: e.target.value })}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    <option value="Weekly Check-In">Weekly Check-In</option>
                    <option value="Monthly Review">Monthly Review</option>
                    <option value="Quarterly Appraisal">Quarterly Appraisal</option>
                    <option value="Probation Review">Probation Review</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Overall Rating (1 – 5) *
                  </label>
                  <input
                    required
                    type="number"
                    min="1.0"
                    max="5.0"
                    step="0.1"
                    value={formData.rating}
                    onChange={(e) => setFormData({ ...formData, rating: e.target.value })}
                    className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-xs font-mono font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
                  />
                </div>
              </div>

              {/* Sales Target & Service Metrics */}
              <div className="p-4 rounded-2xl bg-[#F5F8FE] border border-blue-100 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-black text-[#041F56]">
                  <Target className="w-3.5 h-3.5 text-[#0554F4]" />
                  <span>Dispensing Target &amp; Service Metrics</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-[10px] font-bold text-gray-500 mb-1">
                      Target Sales (KES)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={formData.targetSales}
                      onChange={(e) => setFormData({ ...formData, targetSales: e.target.value })}
                      placeholder="0"
                      className="w-full px-2.5 py-2 border border-blue-200 rounded-xl text-xs font-mono font-semibold bg-white text-gray-900 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-gray-500 mb-1">
                      Achieved Sales (KES)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={formData.achievedSales}
                      onChange={(e) => setFormData({ ...formData, achievedSales: e.target.value })}
                      placeholder="0"
                      className="w-full px-2.5 py-2 border border-blue-200 rounded-xl text-xs font-mono font-semibold bg-white text-gray-900 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-gray-500 mb-1">
                      Avg Basket (KES)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={formData.avgBasket}
                      onChange={(e) => setFormData({ ...formData, avgBasket: e.target.value })}
                      placeholder="0"
                      className="w-full px-2.5 py-2 border border-blue-200 rounded-xl text-xs font-mono font-semibold bg-white text-gray-900 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-gray-500 mb-1">
                      Bonus / Allowance (KES)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={formData.bonusAllocation}
                      onChange={(e) =>
                        setFormData({ ...formData, bonusAllocation: e.target.value })
                      }
                      placeholder="0"
                      className="w-full px-2.5 py-2 border border-blue-200 rounded-xl text-xs font-mono font-semibold bg-white text-gray-900 outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* Competency Scoring Matrix */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-black text-[#041F56]">Competency Scoring Matrix</h3>
                <div className="space-y-2">
                  {competencies.map((comp) => (
                    <div
                      key={comp.key}
                      className="px-4 py-3 rounded-2xl border border-gray-200/80 bg-gray-50/40 flex justify-between items-center gap-3"
                    >
                      <span className="text-xs font-bold text-[#041F56]">{comp.label}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        {[1, 2, 3, 4, 5].map((starVal) => {
                          const active = starVal <= comp.score;
                          return (
                            <button
                              key={starVal}
                              type="button"
                              onClick={() => handleSetCompetencyStar(comp.key, starVal)}
                              className="p-0.5 transition-transform hover:scale-110"
                              aria-label={`${comp.label}: ${starVal} stars`}
                            >
                              <Star
                                className={`w-4 h-4 ${
                                  active
                                    ? 'fill-amber-400 text-amber-400'
                                    : 'text-gray-300'
                                }`}
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Manager Appraisal Feedback &amp; Coaching Notes *
                </label>
                <textarea
                  required
                  minLength={5}
                  rows={3}
                  value={formData.reviewNotes}
                  onChange={(e) => setFormData({ ...formData, reviewNotes: e.target.value })}
                  placeholder="Summarize dispensing accuracy, patient care, shift reliability, and coaching goals..."
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-medium text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md disabled:opacity-50"
                >
                  {submitting ? 'Submitting...' : 'Authorize & Submit Review'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}