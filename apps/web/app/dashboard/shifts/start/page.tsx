'use client';

import { useEffect, useState } from 'react';
import { Clock, Plus, Loader2, CheckCircle2, User, Mail, DollarSign, Calendar, X } from 'lucide-react';

interface Shift {
  id: number;
  userId: number | string;
  userName: string;
  email?: string;
  startTime: string;
  endTime: string | null;
  openingCash: string;
  expectedClosingCash?: string;
  expectedCash?: string | null;
  actualCash?: string | null;
  variance?: string | null;
  status: string;
}

export default function ShiftsPage() {
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Modals State
  const [isStartModalOpen, setStartModalOpen] = useState(false);
  const [isEndModalOpen, setEndModalOpen] = useState(false);
  const [activeShift, setActiveShift] = useState<Shift | null>(null);
  
  // Start Shift Form State
  const [openingCash, setOpeningCash] = useState('');
  const [closingCash, setClosingCash] = useState('');
  const [clockInTime, setClockInTime] = useState('');
  const [clockOutTime, setClockOutTime] = useState('');

  // End Shift Form State
  const [actualCash, setActualCash] = useState('');
  const [reconciliationNotes, setReconciliationNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Dynamic Current Logged-in User State
  const [currentUser, setCurrentUser] = useState<{ id: number | string; name: string; email: string; role: string }>({ 
    id: 1, 
    name: 'Valary Cheptei',
    email: 'valary@mavoratech.com',
    role: 'staff'
  });

  const fetchShifts = async () => {
    try {
      setLoading(true);
      const response = await fetch('https://smartcare-flame-seven.vercel.app/api/shifts', {
        headers: { 'x-tenant-id': '1' },
      });
      if (!response.ok) throw new Error('Failed to fetch shifts');
      const data = await response.json();
      setShifts(Array.isArray(data) ? data : data.data || data.shifts || []);
    } catch (err) {
      setError('Could not load shifts. Please check your connection.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const storedUser = typeof window !== 'undefined' ? localStorage.getItem('smartcare_user') : null;
    const now = new Date();
    const formattedNow = now.toISOString().slice(0, 16);
    const defaultOut = new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 16);

    setClockInTime(formattedNow);
    setClockOutTime(defaultOut);

    if (storedUser) {
      try {
        const userObj = JSON.parse(storedUser);
        const fullName = userObj.firstName && userObj.lastName 
          ? `${userObj.firstName} ${userObj.lastName}` 
          : (userObj.name || 'Valary Cheptei');
        
        setCurrentUser({
          id: userObj.id || 1,
          name: fullName,
          email: userObj.email || 'valary@mavoratech.com',
          role: (userObj.role || 'staff').toLowerCase()
        });
      } catch (e) {}
    }
    
    fetchShifts();
  }, []);

  const handleStartShift = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError('');

    try {
      const response = await fetch('https://smartcare-flame-seven.vercel.app/api/shifts/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-tenant-id': '1' },
        body: JSON.stringify({ 
          userId: currentUser.id, 
          userName: currentUser.name,
          email: currentUser.email,
          clockInTime,
          expectedClockOutTime: clockOutTime,
          openingCash: parseFloat(openingCash) || 0,
          closingCash: parseFloat(closingCash) || 0
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to start shift');

      setStartModalOpen(false);
      setOpeningCash('');
      setClosingCash('');
      fetchShifts();
    } catch (err: any) {
      setError(err.message || 'Failed to start shift');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEndShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShift) return;
    setIsSubmitting(true);
    setError('');

    try {
      const response = await fetch(`https://smartcare-flame-seven.vercel.app/api/shifts/${activeShift.id}/end`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-tenant-id': '1' },
        body: JSON.stringify({ 
          userId: currentUser.id, 
          actualCash: parseFloat(actualCash) || 0,
          notes: reconciliationNotes
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to end shift');

      setEndModalOpen(false);
      setActualCash('');
      setReconciliationNotes('');
      setActiveShift(null);
      fetchShifts();
    } catch (err: any) {
      setError(err.message || 'Failed to end shift');
    } finally {
      setIsSubmitting(false);
    }
  };

  const safeShifts = Array.isArray(shifts) ? shifts : [];
  const simulatedExpectedCash = activeShift ? parseFloat(activeShift.openingCash) + 15000 : 0;
  const currentVariance = actualCash ? parseFloat(actualCash) - simulatedExpectedCash : 0;

  return (
    <div className="w-full min-h-[100dvh] bg-slate-50 overflow-x-hidden">
      <div className="max-w-[1920px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 sm:py-8 lg:py-10 space-y-6 sm:space-y-8 lg:space-y-10">
        
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-6 sm:p-8 lg:p-10 rounded-2xl lg:rounded-3xl shadow-sm border border-slate-100">
          <div className="flex-1 min-w-0">
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-slate-900 flex items-center gap-3 truncate">
              <div className="p-2.5 sm:p-3 bg-blue-100 rounded-xl sm:rounded-2xl text-blue-600 shrink-0">
                <Clock className="h-6 w-6 sm:h-7 sm:w-7 lg:h-8 lg:w-8" />
              </div>
              <span className="truncate">Shift Management</span>
            </h2>
            <p className="mt-2 text-sm sm:text-base lg:text-lg text-slate-500 font-medium max-w-3xl">
              Track cashier shift schedules, active hours, opening/closing cash targets, and reconciliation summaries.
            </p>
          </div>
          <div className="shrink-0 mt-2 sm:mt-0 w-full sm:w-auto">
            <button 
              onClick={() => { setError(''); setStartModalOpen(true); }}
              className="flex items-center justify-center w-full sm:w-auto rounded-xl sm:rounded-2xl bg-blue-600 px-5 sm:px-6 py-3.5 sm:py-4 text-sm sm:text-base font-bold text-white shadow-sm hover:bg-blue-500 hover:shadow-md transition-all active:scale-[0.98]"
            >
              <Plus className="mr-2 h-5 w-5" /> Start New Shift
            </button>
          </div>
        </div>

        {error && (
          <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded-xl shadow-sm">
            <p className="text-sm font-bold text-red-700">{error}</p>
          </div>
        )}

        {/* Content Area */}
        {loading ? (
          <div className="flex justify-center items-center h-[50vh] w-full bg-white rounded-2xl lg:rounded-3xl shadow-sm ring-1 ring-slate-200">
            <Loader2 className="h-10 w-10 lg:h-12 lg:w-12 animate-spin text-blue-600" />
          </div>
        ) : safeShifts.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-[50vh] bg-white rounded-2xl lg:rounded-3xl shadow-sm ring-1 ring-slate-200 text-slate-500 p-6 text-center">
            <div className="h-20 w-20 lg:h-24 lg:w-24 bg-slate-50 rounded-full flex items-center justify-center mb-4 lg:mb-6 shadow-inner border border-slate-100">
              <Clock className="h-10 w-10 lg:h-12 lg:w-12 text-slate-300" />
            </div>
            <p className="text-lg lg:text-xl font-bold text-slate-700">No shifts recorded yet</p>
            <p className="mt-2 text-sm lg:text-base text-slate-400">Start a new shift using the button above!</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6 lg:gap-8 w-full">
            {safeShifts.map((shift) => (
              <div key={shift.id} className="bg-white rounded-2xl lg:rounded-3xl shadow-sm ring-1 ring-slate-200 overflow-hidden hover:shadow-lg transition-all flex flex-col h-full">
                <div className="p-5 sm:p-6 lg:p-8 flex-1">
                  <div className="flex justify-between items-start mb-5 sm:mb-6">
                    <div className="p-3 sm:p-4 bg-blue-50 text-blue-600 rounded-xl lg:rounded-2xl shrink-0">
                      <User className="h-6 w-6 lg:h-7 lg:w-7" />
                    </div>
                    <span className={`inline-flex items-center rounded-lg px-2.5 sm:px-3 py-1 sm:py-1.5 text-xs sm:text-sm font-bold ring-1 ring-inset ${
                      shift.status === 'active' ? 'bg-green-50 text-green-700 ring-green-600/20' : 'bg-slate-100 text-slate-600 ring-slate-500/20'
                    }`}>
                      {shift.status === 'active' ? '🟢 Active' : '⚪ Closed'}
                    </span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-bold text-slate-900 mb-0.5 truncate">{shift.userName}</h3>
                  <p className="text-xs text-slate-400 mb-4 truncate">{shift.email || currentUser.email}</p>
                  
                  <div className="space-y-3 text-xs sm:text-sm text-slate-600 pt-3 border-t border-slate-100">
                    <div className="flex justify-between items-center">
                      <span className="font-semibold text-slate-500">Clock-In:</span>
                      <span className="font-bold text-slate-900">
                        {new Date(shift.startTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="font-semibold text-slate-500">Opening Cash:</span>
                      <span className="font-black text-blue-600">KES {parseFloat(shift.openingCash).toLocaleString()}</span>
                    </div>
                    {shift.status === 'closed' && (
                      <div className="flex justify-between items-center">
                        <span className="font-semibold text-slate-500">Variance:</span>
                        <span className={`font-bold ${parseFloat(shift.variance || '0') < 0 ? 'text-red-600' : 'text-green-600'}`}>
                          KES {parseFloat(shift.variance || '0').toLocaleString()}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="border-t border-slate-100 bg-slate-50/50 p-4 sm:p-5 shrink-0">
                  {shift.status === 'active' && (String(currentUser.id) === String(shift.userId) || currentUser.role.includes('admin')) ? (
                    <button 
                      onClick={() => { setActiveShift(shift); setEndModalOpen(true); }}
                      className="w-full py-3 bg-red-50 text-red-600 hover:bg-red-100 font-bold rounded-xl text-sm transition-colors shadow-sm"
                    >
                      Clock Out / Reconcile
                    </button>
                  ) : (
                    <div className="text-center text-xs sm:text-sm text-slate-400 font-bold py-2">
                      {shift.status === 'active' ? 'Shift In Progress' : 'Shift Completed'}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Start Shift Modal with Name, Email, Times, Opening & Closing Cash */}
        {isStartModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 sm:p-6 overflow-y-auto">
            <div className="bg-white w-full max-w-lg rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col my-auto">
              
              <div className="flex items-center justify-between p-5 sm:p-6 border-b border-slate-100 bg-white sticky top-0 z-10">
                <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 flex items-center gap-3">
                  <Clock className="h-6 w-6 text-blue-600" /> Start Cashier Shift
                </h3>
                <button onClick={() => setStartModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-2 rounded-full">
                  <X className="h-6 w-6" />
                </button>
              </div>

              <form onSubmit={handleStartShift} className="p-5 sm:p-6 lg:p-8 space-y-4">
                
                {/* Cashier Name */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5 text-slate-400" /> Cashier Name
                  </label>
                  <input 
                    type="text" 
                    value={currentUser.name} 
                    disabled 
                    className="w-full rounded-xl border border-slate-200 py-3 px-4 bg-slate-50 text-slate-700 font-bold text-sm" 
                  />
                </div>

                {/* Email */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-slate-400" /> Email Address
                  </label>
                  <input 
                    type="email" 
                    value={currentUser.email} 
                    disabled 
                    className="w-full rounded-xl border border-slate-200 py-3 px-4 bg-slate-50 text-slate-700 font-bold text-sm" 
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Clock In Time */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" /> Clock-In Time
                    </label>
                    <input 
                      required 
                      type="datetime-local" 
                      value={clockInTime} 
                      onChange={e => setClockInTime(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 py-3 px-3 text-slate-900 font-semibold text-xs focus:ring-2 focus:ring-blue-600 outline-none" 
                    />
                  </div>

                  {/* Expected Clock Out Time */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" /> Expected Clock-Out
                    </label>
                    <input 
                      required 
                      type="datetime-local" 
                      value={clockOutTime} 
                      onChange={e => setClockOutTime(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 py-3 px-3 text-slate-900 font-semibold text-xs focus:ring-2 focus:ring-blue-600 outline-none" 
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Opening Cash */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                      <DollarSign className="h-3.5 w-3.5 text-emerald-500" /> Opening Cash (KES)
                    </label>
                    <input 
                      required 
                      type="number" 
                      step="0.01"
                      min="0"
                      value={openingCash} 
                      onChange={e => setOpeningCash(e.target.value)}
                      placeholder="e.g. 5000"
                      className="w-full rounded-xl border border-slate-200 py-3 px-4 text-slate-900 font-bold text-sm focus:ring-2 focus:ring-blue-600 outline-none" 
                    />
                  </div>

                  {/* Estimated Closing Cash */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                      <DollarSign className="h-3.5 w-3.5 text-blue-500" /> Target Closing Cash
                    </label>
                    <input 
                      type="number" 
                      step="0.01"
                      min="0"
                      value={closingCash} 
                      onChange={e => setClosingCash(e.target.value)}
                      placeholder="Optional target"
                      className="w-full rounded-xl border border-slate-200 py-3 px-4 text-slate-900 font-bold text-sm focus:ring-2 focus:ring-blue-600 outline-none" 
                    />
                  </div>
                </div>

                <div className="pt-5 border-t border-slate-100 mt-6 flex justify-end gap-3">
                  <button 
                    type="button" 
                    onClick={() => setStartModalOpen(false)} 
                    className="px-5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button 
                    type="submit" 
                    disabled={isSubmitting}
                    className="px-6 py-2.5 text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl flex items-center justify-center transition-colors shadow-md disabled:opacity-50"
                  >
                    <CheckCircle2 className="mr-2 h-4 w-4" /> {isSubmitting ? 'Starting...' : 'Clock In'}
                  </button>
                </div>
              </form>

            </div>
          </div>
        )}

        {/* End Shift / Reconcile Modal */}
        {isEndModalOpen && activeShift && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 sm:p-6 overflow-y-auto">
            <div className="bg-white w-full max-w-lg rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden flex flex-col my-auto">
              
              <div className="flex items-center justify-between p-5 sm:p-6 border-b border-slate-100 bg-white sticky top-0 z-10">
                <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 flex items-center gap-3">
                  <Clock className="h-6 w-6 text-blue-600" /> Close Register & Reconcile
                </h3>
                <button onClick={() => setEndModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-2 rounded-full">
                  <X className="h-6 w-6" />
                </button>
              </div>

              <div className="p-5 sm:p-6 bg-slate-50 border-b border-slate-100 grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs font-bold text-slate-500 uppercase">Opening Cash</p>
                  <p className="text-lg font-bold text-slate-900">KES {parseFloat(activeShift.openingCash).toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-500 uppercase">Expected Closing Cash</p>
                  <p className="text-lg font-bold text-blue-600">KES {simulatedExpectedCash.toLocaleString()}</p>
                </div>
              </div>

              <form onSubmit={handleEndShift} className="p-5 sm:p-6 lg:p-8 space-y-5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Actual Physical Cash Count (KES)</label>
                  <input 
                    required 
                    type="number" 
                    step="0.01" 
                    value={actualCash} 
                    onChange={(e) => setActualCash(e.target.value)}
                    placeholder="Enter counted physical cash..."
                    className="w-full px-4 py-3 border border-slate-200 rounded-xl text-lg font-bold text-slate-900 focus:ring-2 focus:ring-blue-600 outline-none" 
                  />
                </div>

                {actualCash && (
                  <div className={`p-4 rounded-xl border ${currentVariance < 0 ? 'bg-red-50 border-red-200' : currentVariance > 0 ? 'bg-green-50 border-green-200' : 'bg-slate-50 border-slate-200'}`}>
                    <p className="text-sm font-bold text-slate-700">Variance: 
                      <span className={`ml-2 font-black ${currentVariance < 0 ? 'text-red-600' : 'text-green-600'}`}>
                        KES {currentVariance.toLocaleString()}
                      </span>
                    </p>
                  </div>
                )}

                {currentVariance !== 0 && actualCash && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">Reconciliation Notes (Required for variance)</label>
                    <textarea 
                      required={currentVariance !== 0}
                      value={reconciliationNotes} 
                      onChange={(e) => setReconciliationNotes(e.target.value)}
                      className="w-full px-4 py-3 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:ring-2 focus:ring-blue-600 outline-none" 
                      rows={2} 
                      placeholder="Explain the cash variance..."
                    />
                  </div>
                )}

                <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                  <button type="button" onClick={() => setEndModalOpen(false)} className="px-5 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-100 rounded-xl">Cancel</button>
                  <button type="submit" disabled={isSubmitting} className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold rounded-xl shadow-md disabled:opacity-50">
                    {isSubmitting ? 'Processing...' : 'Confirm & Clock Out'}
                  </button>
                </div>
              </form>

            </div>
          </div>
        )}

      </div>
    </div>
  );
}