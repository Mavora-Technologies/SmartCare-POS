'use client';

import { useState, useEffect, useCallback, JSX } from 'react';
import { apiClient } from '@/lib/apiClient';
import {
  Calendar,
  Plus,
  RefreshCw,
  Copy,
  Send,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';

function getMondayOfWeek(baseDate: Date): Date {
  const d = new Date(baseDate);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export default function ShiftPlannerGridPage(): JSX.Element {
  const [weekStart, setWeekStart] = useState<Date>(() => getMondayOfWeek(new Date()));
  const [staff, setStaff] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [shifts, setShifts] = useState<any[]>([]);
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    staffUserId: '',
    branchId: '',
    shiftDate: toIsoDate(new Date()),
    startTime: '08:00',
    endTime: '17:00',
    scheduledHours: '8',
    stationZone: 'Dispensing Counter',
    status: 'DRAFT',
  });

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const data = await apiClient('/api/shift-planner/shifts');
      if (data) {
        const sList = Array.isArray(data.staff) ? data.staff : [];
        const bList = Array.isArray(data.branches) ? data.branches : [];
        setStaff(sList);
        setBranches(bList);
        setShifts(Array.isArray(data.shifts) ? data.shifts : []);
        setForm((prev) => ({
          ...prev,
          staffUserId: prev.staffUserId || (sList[0] ? String(sList[0].id) : ''),
          branchId: prev.branchId || (bList[0] ? String(bList[0].id) : ''),
        }));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const dt = new Date(weekStart);
    dt.setDate(weekStart.getDate() + i);
    return {
      iso: toIsoDate(dt),
      dayLabel: dt.toLocaleDateString('en-US', { weekday: 'short' }),
      dateLabel: dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    };
  });

  const weekStartIso = weekDays[0].iso;
  const weekEndIso = weekDays[6].iso;

  const visibleShifts = shifts.filter((s) => {
    if (s.shiftDate < weekStartIso || s.shiftDate > weekEndIso) return false;
    if (branchFilter !== 'ALL' && String(s.branchId) !== branchFilter) return false;
    return true;
  });

  const totalHours = visibleShifts.reduce((sum, s) => sum + Number(s.scheduledHours || 0), 0);
  const publishedCount = visibleShifts.filter((s) => s.status === 'PUBLISHED').length;
  const draftCount = visibleShifts.filter((s) => s.status !== 'PUBLISHED').length;

  const handleAddShift = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      await apiClient('/api/shift-planner/shifts', {
        method: 'POST',
        body: JSON.stringify({
          staffUserId: Number(form.staffUserId),
          branchId: form.branchId ? Number(form.branchId) : null,
          shiftDate: form.shiftDate,
          startTime: form.startTime,
          endTime: form.endTime,
          scheduledHours: Number(form.scheduledHours),
          stationZone: form.stationZone,
          status: form.status,
        }),
      });
      setIsAddOpen(false);
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to add shift.');
    } finally {
      setSaving(false);
    }
  };

  const handlePublishWeek = async () => {
    try {
      await apiClient('/api/shift-planner/shifts/publish-week', {
        method: 'POST',
        body: JSON.stringify({ weekStart: weekStartIso, weekEnd: weekEndIso }),
      });
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to publish week.');
    }
  };

  const handleCopyPriorWeek = async () => {
    try {
      await apiClient('/api/shift-planner/shifts/copy-prior-week', {
        method: 'POST',
        body: JSON.stringify({ weekStart: weekStartIso, weekEnd: weekEndIso }),
      });
      await loadData();
    } catch (err: any) {
      alert(err.message || 'Failed to copy prior week.');
    }
  };

  const shiftWeek = (deltaWeeks: number) => {
    const next = new Date(weekStart);
    next.setDate(weekStart.getDate() + deltaWeeks * 7);
    setWeekStart(next);
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100">
        <div>
          <p className="text-[11px] font-bold text-gray-400 mb-1">
            Staff Directory &rsaquo; <span className="text-[#041F56]">Weekly Rota &amp; Scheduling</span>
          </p>
          <div className="flex items-center gap-2.5">
            <Calendar className="w-6 h-6 text-[#0554F4]" />
            <h1 className="text-2xl sm:text-3xl font-black text-[#041F56] tracking-tight">
              Workforce Shift Schedule &amp; Rota Planner
            </h1>
          </div>
          <p className="text-[#176E84] text-xs sm:text-sm mt-1">
            Plan pharmacy counter &amp; stockroom coverage, monitor weekly hours, and publish shift allocations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleCopyPriorWeek}
            className="px-4 py-2.5 bg-white hover:bg-gray-50 text-[#041F56] border border-gray-200 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Copy className="w-3.5 h-3.5 text-[#0554F4]" /> Copy Prior Week
          </button>
          <button
            type="button"
            onClick={handlePublishWeek}
            className="px-4 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" /> Publish Week ({draftCount} Drafts)
          </button>
          <button
            type="button"
            onClick={() => setIsAddOpen(true)}
            className="px-5 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Add Shift
          </button>
          <button
            type="button"
            onClick={loadData}
            className="p-2.5 bg-white hover:bg-gray-50 text-gray-600 border border-gray-200 rounded-xl"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black text-gray-400 uppercase">TOTAL HOURS</span>
          <h2 className="text-2xl font-black text-[#041F56] font-mono mt-1.5">{totalHours} hrs</h2>
        </div>
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black text-purple-600 uppercase">TOTAL SHIFTS</span>
          <h2 className="text-2xl font-black text-purple-700 font-mono mt-1.5">{visibleShifts.length}</h2>
        </div>
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black text-emerald-600 uppercase">PUBLISHED SHIFTS</span>
          <h2 className="text-2xl font-black text-emerald-600 font-mono mt-1.5">{publishedCount}</h2>
        </div>
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black text-amber-600 uppercase">UNPUBLISHED DRAFTS</span>
          <h2 className="text-2xl font-black text-amber-600 font-mono mt-1.5">{draftCount}</h2>
        </div>
      </div>

      <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100 flex flex-wrap justify-between items-center gap-3">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => shiftWeek(-1)} className="p-2 border border-gray-200 rounded-xl hover:bg-gray-50">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setWeekStart(getMondayOfWeek(new Date()))}
            className="px-3 py-1.5 border border-gray-200 rounded-xl text-xs font-bold hover:bg-gray-50"
          >
            Today
          </button>
          <button type="button" onClick={() => shiftWeek(1)} className="p-2 border border-gray-200 rounded-xl hover:bg-gray-50">
            <ChevronRight className="w-4 h-4" />
          </button>
          <span className="text-xs font-black text-[#041F56] ml-2">
            Week of {weekDays[0].dateLabel} – {weekDays[6].dateLabel}
          </span>
        </div>

        <select
          value={branchFilter}
          onChange={(e) => setBranchFilter(e.target.value)}
          className="px-4 py-2 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white"
        >
          <option value="ALL">All Branch Locations ({branches.length})</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-x-auto">
        <table className="w-full min-w-[980px] divide-y divide-gray-100 text-left">
          <thead className="bg-gray-50/70">
            <tr>
              <th className="px-5 py-3.5 text-[10px] font-black text-gray-400 uppercase w-56">STAFF MEMBER &amp; ROLE</th>
              {weekDays.map((wd) => (
                <th key={wd.iso} className="px-3 py-3.5 text-[10px] font-black text-gray-500 uppercase text-center">
                  <div>{wd.dayLabel}</div>
                  <div className="text-gray-400 font-mono">{wd.dateLabel}</div>
                </th>
              ))}
              <th className="px-5 py-3.5 text-[10px] font-black text-gray-400 uppercase text-right">WEEKLY TOTAL</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 text-xs">
            {staff.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-6 py-12 text-center text-gray-400">
                  No active staff members found in tenant directory.
                </td>
              </tr>
            ) : (
              staff.map((member) => {
                const memberShifts = visibleShifts.filter((s) => Number(s.staffUserId) === Number(member.id));
                const memberHrs = memberShifts.reduce((sum, s) => sum + Number(s.scheduledHours || 0), 0);
                const initials = member.fullName
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((p: string) => p.charAt(0).toUpperCase())
                  .join('');

                return (
                  <tr key={member.id} className="hover:bg-gray-50/40">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <span className="w-8 h-8 rounded-full bg-blue-50 text-[#0554F4] font-black text-xs flex items-center justify-center shrink-0">
                          {initials}
                        </span>
                        <div>
                          <p className="font-bold text-[#041F56]">{member.fullName}</p>
                          <p className="text-[10px] font-mono text-gray-400">{member.role}</p>
                        </div>
                      </div>
                    </td>

                    {weekDays.map((wd) => {
                      const dayHits = memberShifts.filter((s) => s.shiftDate === wd.iso);
                      return (
                        <td
                          key={wd.iso}
                          onClick={() => {
                            setForm((prev) => ({
                              ...prev,
                              staffUserId: String(member.id),
                              shiftDate: wd.iso,
                            }));
                            setIsAddOpen(true);
                          }}
                          className="px-2 py-3 text-center cursor-pointer hover:bg-blue-50/40 align-top"
                        >
                          {dayHits.map((sh) => (
                            <div
                              key={sh.id}
                              className="p-1.5 rounded-lg bg-[#F5F8FE] border border-blue-200 text-[10px] font-mono font-bold text-[#041F56] mb-1"
                            >
                              {sh.startTime}–{sh.endTime} ({sh.scheduledHours}h)
                            </div>
                          ))}
                        </td>
                      );
                    })}

                    <td className="px-5 py-4 text-right font-mono font-black text-[#041F56]">
                      {memberHrs} hrs
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {isAddOpen && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-4">
            <div className="flex justify-between items-start pb-3 border-b border-gray-100">
              <h2 className="text-lg font-black text-[#041F56]">Add Shift Allocation</h2>
              <button type="button" onClick={() => setIsAddOpen(false)} className="text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddShift} className="space-y-3.5">
              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1">Staff Member *</label>
                <select
                  required
                  value={form.staffUserId}
                  onChange={(e) => setForm({ ...form, staffUserId: e.target.value })}
                  className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white"
                >
                  {staff.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.fullName} ({m.role})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1">Shift Date *</label>
                  <input
                    required
                    type="date"
                    value={form.shiftDate}
                    onChange={(e) => setForm({ ...form, shiftDate: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-mono text-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1">Branch</label>
                  <select
                    value={form.branchId}
                    onChange={(e) => setForm({ ...form, branchId: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1">Start</label>
                  <input
                    type="time"
                    value={form.startTime}
                    onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                    className="w-full px-2.5 py-2 border border-gray-200 rounded-xl text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1">End</label>
                  <input
                    type="time"
                    value={form.endTime}
                    onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                    className="w-full px-2.5 py-2 border border-gray-200 rounded-xl text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1">Hours</label>
                  <input
                    type="number"
                    step="0.5"
                    value={form.scheduledHours}
                    onChange={(e) => setForm({ ...form, scheduledHours: e.target.value })}
                    className="w-full px-2.5 py-2 border border-gray-200 rounded-xl text-xs font-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2.5 pt-3 border-t border-gray-100">
                <button type="button" onClick={() => setIsAddOpen(false)} className="px-4 py-2 bg-gray-100 rounded-xl text-xs font-bold">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="px-5 py-2 bg-[#0554F4] text-white rounded-xl text-xs font-bold">
                  {saving ? 'Saving...' : 'Save Shift'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}