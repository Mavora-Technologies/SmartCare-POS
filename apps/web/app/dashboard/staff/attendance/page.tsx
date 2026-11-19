'use client';

import { useState, useEffect, useCallback, JSX } from 'react';
import { apiClient } from '@/lib/apiClient';
import { Fingerprint, LogIn, RefreshCw, Search } from 'lucide-react';

export default function WorkforceAttendanceLedgerPage(): JSX.Element {
  const [shifts, setShifts] = useState<any[]>([]);
  const [branches, setBranches] = useState<any[]>([]);
  const [tab, setTab] = useState<'ALL' | 'ON_DUTY'>('ALL');
  const [branchFilter, setBranchFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAttendance = useCallback(async () => {
    try {
      setLoading(true);
      const q = search.trim() ? `?q=${encodeURIComponent(search.trim())}` : '';
      const data = await apiClient(`/api/shift-planner/shifts${q}`);
      if (data) {
        setShifts(Array.isArray(data.shifts) ? data.shifts : []);
        setBranches(Array.isArray(data.branches) ? data.branches : []);
      }
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadAttendance();
  }, [loadAttendance]);

  const handleClock = async (shiftId: number, action: 'CLOCK_IN' | 'CLOCK_OUT', isManualOverride = false) => {
    try {
      await apiClient(`/api/shift-planner/shifts/${shiftId}/clock`, {
        method: 'PATCH',
        body: JSON.stringify({ action, isManualOverride }),
      });
      await loadAttendance();
    } catch (err: any) {
      alert(err.message || 'Failed to update attendance.');
    }
  };

  const branchFiltered = shifts.filter((s) =>
    branchFilter === 'ALL' ? true : String(s.branchId) === branchFilter
  );
  const onDutyRows = branchFiltered.filter((s) => s.clockInAt && !s.clockOutAt);
  const completedRows = branchFiltered.filter((s) => s.clockOutAt);
  const pendingReviewRows = branchFiltered.filter((s) => s.attendanceFlag === 'MANUAL_OVERRIDE');
  const totalTrackedHours = branchFiltered.reduce(
    (sum, s) => sum + (s.clockInAt ? Number(s.scheduledHours || 0) : 0),
    0
  );

  const rowsToShow = tab === 'ON_DUTY' ? onDutyRows : branchFiltered;

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100">
        <div>
          <p className="text-[11px] font-bold text-gray-400 mb-1">
            Workforce Directory &rsaquo; <span className="text-[#041F56]">Time &amp; Attendance</span>
          </p>
          <div className="flex items-center gap-2.5">
            <Fingerprint className="w-6 h-6 text-[#0554F4]" />
            <h1 className="text-2xl sm:text-3xl font-black text-[#041F56] tracking-tight">
              Workforce Attendance &amp; Time Card Ledger
            </h1>
          </div>
          <p className="text-[#176E84] text-xs sm:text-sm mt-1">
            Audit live on-duty pharmacy staff, verify shift punctuality, and record clock-in/out actions.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              const target = shifts.find((s) => !s.clockInAt);
              if (target) handleClock(target.id, 'CLOCK_IN', true);
              else alert('No unclocked shift available for manual clock-in.');
            }}
            className="px-5 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <LogIn className="w-4 h-4" /> Manual Clock-In
          </button>
          <button
            type="button"
            onClick={loadAttendance}
            className="p-2.5 bg-white hover:bg-gray-50 text-gray-600 border border-gray-200 rounded-xl"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black text-gray-400 uppercase">ON DUTY RIGHT NOW</span>
          <h2 className="text-2xl font-black text-emerald-600 mt-1.5">{onDutyRows.length} Staff</h2>
        </div>
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black text-gray-400 uppercase">TOTAL HOURS TRACKED</span>
          <h2 className="text-2xl font-black text-[#041F56] font-mono mt-1.5">{totalTrackedHours} hrs</h2>
        </div>
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black text-purple-600 uppercase">COMPLETED SHIFTS</span>
          <h2 className="text-2xl font-black text-purple-700 font-mono mt-1.5">{completedRows.length}</h2>
        </div>
        <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
          <span className="text-[10px] font-black text-amber-600 uppercase">MANUAL OVERRIDES</span>
          <h2 className="text-2xl font-black text-amber-600 font-mono mt-1.5">{pendingReviewRows.length}</h2>
        </div>
      </div>

      <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100 flex flex-wrap justify-between items-center gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('ALL')}
            className={`px-4 py-2 rounded-xl text-xs font-bold ${
              tab === 'ALL' ? 'bg-[#041F56] text-white' : 'bg-gray-100 text-gray-600'
            }`}
          >
            Timesheet Ledger ({branchFiltered.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('ON_DUTY')}
            className={`px-4 py-2 rounded-xl text-xs font-bold ${
              tab === 'ON_DUTY' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-gray-100 text-gray-600'
            }`}
          >
            &bull; Live Duty ({onDutyRows.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter employee or branch..."
              className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-xs text-gray-900"
            />
          </div>
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="px-3.5 py-2 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white"
          >
            <option value="ALL">All Branch Locations ({branches.length})</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-x-auto">
        <table className="w-full min-w-[920px] divide-y divide-gray-100 text-left">
          <thead className="bg-gray-50/70">
            <tr>
              <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">EMPLOYEE</th>
              <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">SHIFT DATE &amp; BRANCH</th>
              <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">IN / OUT TIMESTAMPS</th>
              <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">DURATION</th>
              <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">AUDIT STATE</th>
              <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase text-right">ACTION</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 text-xs font-medium">
            {rowsToShow.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-6 py-14 text-center text-gray-400">
                  No time card records found.
                </td>
              </tr>
            ) : (
              rowsToShow.map((s) => {
                const isOnDuty = Boolean(s.clockInAt && !s.clockOutAt);
                return (
                  <tr key={s.id} className="hover:bg-gray-50/60">
                    <td className="px-6 py-4">
                      <p className="font-bold text-[#041F56]">{s.staffName}</p>
                      <p className="text-[10px] font-mono text-gray-400">{s.staffRole || 'STAFF'}</p>
                    </td>
                    <td className="px-6 py-4">
                      <p className="font-mono font-bold text-gray-800">{s.shiftDate}</p>
                      <p className="text-[10px] text-gray-400">{s.branchName || 'Main Dispensary'}</p>
                    </td>
                    <td className="px-6 py-4 font-mono text-[11px]">
                      <div className="text-emerald-700">
                        In: {s.clockInAt ? new Date(s.clockInAt).toLocaleTimeString('en-KE') : '—'}
                      </div>
                      <div className="text-gray-500">
                        Out: {s.clockOutAt ? new Date(s.clockOutAt).toLocaleTimeString('en-KE') : isOnDuty ? '(Active)' : '—'}
                      </div>
                    </td>
                    <td className="px-6 py-4 font-mono font-bold text-[#041F56]">{s.scheduledHours} hrs</td>
                    <td className="px-6 py-4">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                          isOnDuty
                            ? 'bg-blue-50 text-[#0554F4] border-blue-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {isOnDuty ? 'On Duty' : s.attendanceFlag}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      {!s.clockInAt ? (
                        <button
                          type="button"
                          onClick={() => handleClock(s.id, 'CLOCK_IN')}
                          className="px-3 py-1.5 bg-[#0554F4] text-white rounded-xl text-[11px] font-bold"
                        >
                          Clock In
                        </button>
                      ) : !s.clockOutAt ? (
                        <button
                          type="button"
                          onClick={() => handleClock(s.id, 'CLOCK_OUT')}
                          className="px-3 py-1.5 bg-emerald-600 text-white rounded-xl text-[11px] font-bold"
                        >
                          Clock Out
                        </button>
                      ) : (
                        <span className="text-gray-400 text-[11px]">Closed</span>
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
  );
}