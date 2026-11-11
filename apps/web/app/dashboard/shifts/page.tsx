'use client';

import { useEffect, useState } from 'react';
import { Clock, Loader2, CheckCircle2, UserCheck, X, AlertTriangle, ArrowRight } from 'lucide-react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

interface Shift {
  id: number;
  cashierId: number;
  firstName: string;
  lastName: string;
  branchId: number;
  openedAt: string;
  closedAt: string | null;
  openingCashBalance?: string;
  actualCashAmount?: string | null;
  status: string;
}

export default function AttendanceLedgerPage() {
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [isTerminalModalOpen, setTerminalModalOpen] = useState(false);
  const [isClockOutModalOpen, setClockOutModalOpen] = useState(false);
  const [activeShiftToClose, setActiveShiftToClose] = useState<Shift | null>(null);
  
  const [activeTab, setActiveTab] = useState<'ledger' | 'live'>('ledger');
  const [selectedBranch, setSelectedBranch] = useState('1');
  const [openingCash, setOpeningCash] = useState('');
  const [actualCash, setActualCash] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [currentUser, setCurrentUser] = useState<{ id: number; name: string; role: string }>({ 
    id: 0, name: 'Loading...', role: 'staff'
  });

  const fetchShifts = async () => {
    try {
      setLoading(true);
      const response = await fetch(`${API_URL}/api/shifts`);
      if (!response.ok) throw new Error('Failed to fetch shifts');
      const data = await response.json();
      setShifts(Array.isArray(data) ? data : []);
    } catch (err) {
      setError('Could not load attendance records. Please check your connection.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const storedUser = typeof window !== 'undefined' ? localStorage.getItem('smartcare_user') : null;
    if (storedUser) {
      try {
        const userObj = JSON.parse(storedUser);
        const fullName = userObj.firstName ? `${userObj.firstName} ${userObj.lastName}` : (userObj.name || 'Unknown User');
        setCurrentUser({ id: userObj.id || userObj.userId || 0, name: fullName, role: (userObj.role || 'cashier').toLowerCase() });
      } catch (e) {}
    }
    fetchShifts();
  }, []);

  const handleTerminalClockIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError('');

    try {
      const response = await fetch(`${API_URL}/api/shifts/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          userId: currentUser.id, 
          branchId: selectedBranch,
          openingCash: openingCash ? parseFloat(openingCash) : 0
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to clock in');

      setTerminalModalOpen(false);
      setOpeningCash('');
      fetchShifts();
    } catch (err: any) {
      setError(err.message || 'Failed to clock in');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClockOut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShiftToClose) return;
    setIsSubmitting(true);
    setError('');

    try {
      const response = await fetch(`${API_URL}/api/shifts/${activeShiftToClose.id}/end`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actualCash: actualCash ? parseFloat(actualCash) : 0 }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to close shift');

      setClockOutModalOpen(false);
      setActiveShiftToClose(null);
      setActualCash('');
      fetchShifts();
    } catch (err: any) {
      setError(err.message || 'Failed to close shift');
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeStaffCount = shifts.filter(s => s.status === 'open').length;
  const completedCount = shifts.filter(s => s.status === 'closed').length;

  return (
    <div className="w-full space-y-6 pb-12 font-sans animate-fadeIn">
      
      {/* Header */}
      <div className="flex flex-col mb-2">
        <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
          <span className="text-blue-600">Workforce Directory</span>
          <span className="text-slate-300">›</span>
          <span>Time & Attendance</span>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-[#0a2540] tracking-tight">Workforce Attendance & Time Card</h1>
            <p className="text-sm text-slate-500 mt-1">Audit live on-duty staff, verify shift punctuality, and authorize timesheets.</p>
          </div>
          <button 
            onClick={() => setTerminalModalOpen(true)}
            className="flex items-center px-4 py-2.5 bg-[#0052ff] text-white text-sm font-bold rounded-xl shadow-sm hover:bg-blue-700 transition-colors"
          >
            <Clock className="w-4 h-4 mr-2" /> Clock-In Shift
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 p-3 rounded-xl flex items-center gap-3 text-red-700 text-sm font-bold">
          <AlertTriangle className="w-5 h-5 shrink-0" /> {error}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between relative overflow-hidden">
          <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">On Duty Right Now</h3>
          <div className="flex items-end gap-2">
            <span className="flex items-center gap-2 text-2xl font-black text-emerald-600">
              <span className="w-2.5 h-2.5 bg-emerald-500 rounded-full animate-pulse"></span>
              {activeStaffCount}
            </span>
            <span className="text-sm font-bold text-emerald-600 mb-1">Staff</span>
          </div>
          <div className="absolute top-4 right-4 p-2 bg-emerald-50 rounded-lg text-emerald-500"><UserCheck className="w-5 h-5" /></div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-100 shadow-sm flex flex-col justify-between relative">
          <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Completed Shifts</h3>
          <div className="flex items-end gap-2">
            <span className="text-2xl font-black text-[#9333ea]">{completedCount}</span>
          </div>
          <div className="absolute top-4 right-4 p-2 bg-purple-50 rounded-lg text-purple-500"><CheckCircle2 className="w-5 h-5" /></div>
        </div>
      </div>

      {/* Ledger Section */}
      <div className="bg-white rounded-3xl border border-slate-100 shadow-sm mt-6 overflow-hidden flex flex-col min-h-[500px]">
        
        {/* Tabs */}
        <div className="flex items-center border-b border-slate-100 p-2 gap-2">
          <button 
            onClick={() => setActiveTab('ledger')}
            className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors flex items-center gap-2 ${activeTab === 'ledger' ? 'bg-white shadow border border-gray-200 text-[#0052ff]' : 'text-slate-500 hover:bg-slate-50'}`}
          >
            Timesheet Ledger ({shifts.length})
          </button>
          <button 
            onClick={() => setActiveTab('live')}
            className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors flex items-center gap-2 ${activeTab === 'live' ? 'bg-white shadow border border-gray-200 text-[#0052ff]' : 'text-slate-500 hover:bg-slate-50'}`}
          >
            <span className={`w-2 h-2 rounded-full ${activeStaffCount > 0 ? 'bg-emerald-500' : 'bg-slate-300'}`}></span>
            Live Floor Duty ({activeStaffCount})
          </button>
        </div>

        {/* Data Table */}
        <div className="flex-1 overflow-auto">
          <table className="w-full text-left border-collapse min-w-[800px]">
            <thead className="bg-gray-50/80 sticky top-0 z-10 border-b border-slate-100">
              <tr className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                <th className="px-6 py-4">Employee</th>
                <th className="px-6 py-4">Date & Location</th>
                <th className="px-6 py-4">In / Out Timestamps</th>
                <th className="px-6 py-4">Opening Float</th>
                <th className="px-6 py-4">State</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="text-sm font-medium text-slate-700 divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-slate-400">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-600" />
                    Syncing ledger data...
                  </td>
                </tr>
              ) : shifts.length === 0 || (activeTab === 'live' && activeStaffCount === 0) ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-slate-400 italic">
                    No time-card records match the selected criteria.
                  </td>
                </tr>
              ) : (
                shifts
                  .filter(s => activeTab === 'ledger' || s.status === 'open')
                  .map((shift) => (
                  <tr key={shift.id} className="hover:bg-slate-50/50 transition-colors">
                    <td className="px-6 py-4 font-bold text-[#0a2540]">{shift.firstName} {shift.lastName}</td>
                    <td className="px-6 py-4">
                      <div className="flex flex-col">
                        <span>{new Date(shift.openedAt).toLocaleDateString()}</span>
                        <span className="text-[10px] text-slate-400 uppercase">Branch #{shift.branchId}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 font-mono text-xs">
                      <div className="flex items-center gap-2">
                        <span className="text-emerald-600 bg-emerald-50 px-2 py-1 rounded font-bold">{new Date(shift.openedAt).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</span>
                        <ArrowRight className="w-3 h-3 text-slate-300" />
                        {shift.status === 'closed' && shift.closedAt ? (
                          <span className="text-slate-600 bg-slate-100 px-2 py-1 rounded font-bold">{new Date(shift.closedAt).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</span>
                        ) : (
                          <span className="text-blue-600 text-[10px] font-black animate-pulse px-2 py-1 rounded bg-blue-50">ACTIVE ON FLOOR</span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4 text-slate-600 font-bold">KSh {Number(shift.openingCashBalance || 0).toLocaleString()}</td>
                    <td className="px-6 py-4">
                      {shift.status === 'closed' ? (
                        <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-3 py-1 rounded-full uppercase tracking-wide">Closed</span>
                      ) : (
                        <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-full uppercase tracking-wide">Shift Open</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      {shift.status === 'open' && (
                        <button 
                          onClick={() => { setActiveShiftToClose(shift); setClockOutModalOpen(true); }}
                          className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold rounded-lg transition-colors shadow-sm"
                        >
                          Clock Out
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal: Terminal Clock-In */}
      {isTerminalModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white w-full max-w-[400px] rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95">
            <div className="flex items-start justify-between p-6 border-b border-slate-100 bg-slate-50/50">
              <div>
                <h3 className="text-lg font-black text-[#0a2540]">Start Active Shift</h3>
                <p className="text-xs text-slate-500 mt-0.5">Record opening cash float</p>
              </div>
              <button onClick={() => setTerminalModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleTerminalClockIn} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1.5">Operating Branch *</label>
                <select 
                  required
                  value={selectedBranch}
                  onChange={(e) => setSelectedBranch(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 py-3 px-3 text-sm font-bold text-[#0a2540] focus:ring-2 focus:ring-[#0052ff] outline-none"
                >
                  <option value="1">Main Branch (Nairobi)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1.5">Opening Cash Drawer Float (KSh)</label>
                <input 
                  type="number" 
                  step="0.01"
                  required
                  value={openingCash}
                  onChange={(e) => setOpeningCash(e.target.value)}
                  placeholder="50000"
                  className="w-full rounded-xl border border-slate-200 py-3 px-3 font-bold text-gray-900 focus:ring-2 focus:ring-[#0052ff] outline-none"
                />
              </div>

              <div className="pt-4 flex items-center justify-between gap-3">
                <button type="button" onClick={() => setTerminalModalOpen(false)} className="flex-1 py-3 bg-slate-100 text-slate-700 text-sm font-bold rounded-xl hover:bg-slate-200">
                  Cancel
                </button>
                <button type="submit" disabled={isSubmitting} className="flex-[2] py-3 bg-[#0052ff] text-white text-sm font-bold rounded-xl shadow-md hover:bg-blue-700 disabled:opacity-50">
                  {isSubmitting ? 'Authenticating...' : 'Punch In Now'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Clock Out / End Shift */}
      {isClockOutModalOpen && activeShiftToClose && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white w-full max-w-[400px] rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95">
            <div className="flex items-start justify-between p-6 border-b border-slate-100 bg-slate-50/50">
              <div>
                <h3 className="text-lg font-black text-[#0a2540]">End Active Shift</h3>
                <p className="text-xs text-slate-500 mt-0.5">Closing drawer for {activeShiftToClose.firstName} {activeShiftToClose.lastName}</p>
              </div>
              <button onClick={() => setClockOutModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleClockOut} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-extrabold text-slate-700 mb-1.5">Actual Cash Count in Drawer (KSh)</label>
                <input 
                  type="number" 
                  step="0.01"
                  required
                  value={actualCash}
                  onChange={(e) => setActualCash(e.target.value)}
                  placeholder="Enter physical cash total"
                  className="w-full rounded-xl border border-slate-200 py-3 px-3 font-bold text-gray-900 focus:ring-2 focus:ring-[#0052ff] outline-none"
                />
              </div>

              <div className="pt-4 flex items-center justify-between gap-3">
                <button type="button" onClick={() => setClockOutModalOpen(false)} className="flex-1 py-3 bg-slate-100 text-slate-700 text-sm font-bold rounded-xl hover:bg-slate-200">
                  Cancel
                </button>
                <button type="submit" disabled={isSubmitting} className="flex-[2] py-3 bg-red-600 text-white text-sm font-bold rounded-xl shadow-md hover:bg-red-700 disabled:opacity-50">
                  {isSubmitting ? 'Closing...' : 'Confirm Clock Out'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}