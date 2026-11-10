'use client';

import { useEffect, useState } from 'react';
import { 
  Clock, Plus, Loader2, CheckCircle2, User, X, 
  Search, ChevronDown, AlertTriangle, FileText, 
  ShieldCheck, ArrowRight, UserCheck, CheckSquare,
  MoreHorizontal, Activity
} from 'lucide-react';

interface Shift {
  id: number;
  userId: number | string;
  userName: string;
  startTime: string;
  endTime: string | null;
  openingCash?: string;
  actualCash?: string | null;
  variance?: string | null;
  status: string;
}

export default function AttendanceLedgerPage() {
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Modals State
  const [isTerminalModalOpen, setTerminalModalOpen] = useState(false);
  const [isManualModalOpen, setManualModalOpen] = useState(false);
  
  // Tab State
  const [activeTab, setActiveTab] = useState<'ledger' | 'live'>('ledger');

  // Fast Terminal Form State
  const [selectedEmployee, setSelectedEmployee] = useState('');
  const [selectedBranch, setSelectedBranch] = useState('1');
  const [posPin, setPosPin] = useState('');
  
  // Manual Time Card Form State
  const [clockInTime, setClockInTime] = useState('');
  const [clockOutTime, setClockOutTime] = useState('');
  const [breakMins, setBreakMins] = useState('30');
  const [auditNote, setAuditNote] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);

  // Dynamic Current Logged-in User
  const [currentUser, setCurrentUser] = useState<{ id: number | string; name: string; role: string }>({ 
    id: 0, name: 'Loading...', role: 'staff'
  });

  const fetchShifts = async () => {
    try {
      setLoading(true);
      const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') || localStorage.getItem('token') : null;
      const tenantId = typeof window !== 'undefined' ? localStorage.getItem('smartcare_tenant_id') || localStorage.getItem('tenant_id') || '1' : '1';

      const response = await fetch('https://smartcare-flame-seven.vercel.app/api/shifts', {
        headers: { 
          'x-tenant-id': tenantId,
          'Authorization': `Bearer ${token}` 
        },
      });
      if (!response.ok) throw new Error('Failed to fetch shifts');
      const data = await response.json();
      setShifts(Array.isArray(data) ? data : data.data || data.shifts || []);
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
        const fullName = userObj.firstName && userObj.lastName ? `${userObj.firstName} ${userObj.lastName}` : (userObj.name || 'Unknown User');
        setCurrentUser({ id: userObj.id || 0, name: fullName, role: (userObj.role || 'staff').toLowerCase() });
      } catch (e) {}
    }
    fetchShifts();
  }, []);

  const handleTerminalClockIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError('');

    try {
      const token = localStorage.getItem('smartcare_token') || localStorage.getItem('token');
      const response = await fetch('https://smartcare-flame-seven.vercel.app/api/shifts/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-tenant-id': '1', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ 
          userId: selectedEmployee || currentUser.id, 
          userName: selectedEmployee ? 'Selected Staff' : currentUser.name, 
          branchId: selectedBranch,
          pin: posPin,
          openingCash: 0 // Fallback for backend compatibility
        }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to clock in');

      setTerminalModalOpen(false);
      setPosPin('');
      fetchShifts();
    } catch (err: any) {
      setError(err.message || 'Failed to clock in');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleManualAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError('');
    
    // Connect to your manual adjustment endpoint here
    setTimeout(() => {
      setManualModalOpen(false);
      setIsSubmitting(false);
      fetchShifts();
    }, 1000);
  };

  const safeShifts = Array.isArray(shifts) ? shifts : [];
  const activeStaffCount = safeShifts.filter(s => s.status === 'active').length;
  const completedCount = safeShifts.filter(s => s.status === 'closed').length;

  return (
    <div className="w-full min-h-[100dvh] bg-[#f8f9fa] overflow-x-hidden font-sans">
      <div className="max-w-[1920px] mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 space-y-4">
        
        {/* Breadcrumbs & Header */}
        <div className="flex flex-col mb-2">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <span className="text-blue-600">Workforce Directory</span>
            <span className="text-slate-300">›</span>
            <span>Time & Attendance</span>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-extrabold text-[#0a2540] tracking-tight">Workforce Attendance & Time Card Ledger</h1>
              <p className="text-sm text-slate-500 mt-1">Audit live on-duty staff, verify shift punctuality, calculate overtime, and authorize timesheets for payroll.</p>
            </div>
            <div className="flex items-center gap-3">
              <button 
                onClick={() => setManualModalOpen(true)}
                className="flex items-center px-4 py-2 bg-white border border-slate-200 text-slate-700 text-sm font-bold rounded-lg shadow-sm hover:bg-slate-50 transition-colors"
              >
                <FileText className="w-4 h-4 mr-2 text-slate-400" /> Manual Time Card
              </button>
              <button 
                onClick={() => setTerminalModalOpen(true)}
                className="flex items-center px-4 py-2 bg-[#0052ff] text-white text-sm font-bold rounded-lg shadow-sm hover:bg-blue-700 transition-colors"
              >
                <Clock className="w-4 h-4 mr-2" /> Terminal Clock-In
              </button>
              <button className="p-2 bg-white border border-slate-200 text-slate-500 rounded-lg shadow-sm hover:bg-slate-50">
                <Activity className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 p-3 rounded-lg flex items-center gap-3 text-red-700 text-sm font-bold">
            <AlertTriangle className="w-5 h-5" /> {error}
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between relative overflow-hidden">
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

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between relative">
            <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Total Hours Tracked</h3>
            <div className="flex items-end gap-2">
              <span className="text-2xl font-black text-[#0a2540]">0</span>
              <span className="text-sm font-bold text-[#0a2540] mb-1">hrs</span>
            </div>
            <div className="absolute top-4 right-4 p-2 bg-blue-50 rounded-lg text-blue-500"><Clock className="w-5 h-5" /></div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-red-100 shadow-sm flex flex-col justify-between relative">
            <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Overtime Accumulated</h3>
            <div className="flex items-end gap-2">
              <span className="flex items-center gap-1 text-2xl font-black text-red-600">
                <span className="text-xl">🔥</span> 0
              </span>
              <span className="text-sm font-bold text-red-600 mb-1">hrs</span>
            </div>
            <div className="absolute top-4 right-4 p-2 bg-red-50 rounded-lg text-red-500"><AlertTriangle className="w-5 h-5" /></div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between relative">
            <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Completed Shifts</h3>
            <div className="flex items-end gap-2">
              <span className="text-2xl font-black text-[#9333ea]">{completedCount}</span>
            </div>
            <div className="absolute top-4 right-4 p-2 bg-purple-50 rounded-lg text-purple-500"><CheckCircle2 className="w-5 h-5" /></div>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-col justify-between relative">
            <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Pending Review</h3>
            <div className="flex items-end gap-2">
              <span className="text-2xl font-black text-amber-600">0</span>
            </div>
            <div className="absolute top-4 right-4 p-2 bg-amber-50 rounded-lg text-amber-500"><FileText className="w-5 h-5" /></div>
          </div>
        </div>

        {/* Ledger Section */}
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm mt-6 overflow-hidden flex flex-col min-h-[500px]">
          
          {/* Tabs */}
          <div className="flex items-center border-b border-slate-100 p-2 gap-2">
            <button 
              onClick={() => setActiveTab('ledger')}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors flex items-center gap-2 ${activeTab === 'ledger' ? 'bg-[#0a2540] text-white' : 'text-slate-500 hover:bg-slate-50'}`}
            >
              Timesheet Ledger ({safeShifts.length})
            </button>
            <button 
              onClick={() => setActiveTab('live')}
              className={`px-4 py-2 text-xs font-bold rounded-lg transition-colors flex items-center gap-2 ${activeTab === 'live' ? 'bg-[#0a2540] text-white' : 'text-slate-500 hover:bg-slate-50'}`}
            >
              <span className={`w-2 h-2 rounded-full ${activeStaffCount > 0 ? 'bg-emerald-500' : 'bg-slate-300'}`}></span>
              Live Floor Duty ({activeStaffCount})
            </button>
          </div>

          {/* Filters */}
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input 
                type="text" 
                placeholder="Filter employee or branch..." 
                className="w-full pl-9 pr-4 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <select className="px-3 py-2 text-sm font-bold text-[#0a2540] border border-slate-200 rounded-lg outline-none cursor-pointer bg-white">
              <option>All Branch Outlets</option>
              <option>Main Branch</option>
            </select>
            <select className="px-3 py-2 text-sm font-bold text-[#0a2540] border border-slate-200 rounded-lg outline-none cursor-pointer bg-white">
              <option>All Statuses</option>
              <option>Active</option>
              <option>Completed</option>
            </select>
          </div>

          {/* Data Table */}
          <div className="flex-1 overflow-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-white sticky top-0 z-10 border-b border-slate-200">
                <tr className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                  <th className="px-4 py-4 w-10"><CheckSquare className="w-4 h-4 text-slate-300" /></th>
                  <th className="px-4 py-4">Employee</th>
                  <th className="px-4 py-4">Shift Date & Branch</th>
                  <th className="px-4 py-4">In / Out Timestamps</th>
                  <th className="px-4 py-4 text-center">Break</th>
                  <th className="px-4 py-4 text-center">Duration (Reg / OT)</th>
                  <th className="px-4 py-4">Punctuality Verification</th>
                  <th className="px-4 py-4">Audit State</th>
                  <th className="px-4 py-4"></th>
                </tr>
              </thead>
              <tbody className="text-sm font-medium text-slate-700">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-12 text-center text-slate-400">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-blue-600" />
                      Syncing ledger data...
                    </td>
                  </tr>
                ) : safeShifts.length === 0 || (activeTab === 'live' && activeStaffCount === 0) ? (
                  <tr>
                    <td colSpan={9} className="px-4 py-12 text-center text-slate-400 italic">
                      No time-card records match the selected criteria.
                    </td>
                  </tr>
                ) : (
                  safeShifts
                    .filter(s => activeTab === 'ledger' || s.status === 'active')
                    .map((shift) => (
                    <tr key={shift.id} className="border-b border-slate-50 hover:bg-slate-50/50 transition-colors group">
                      <td className="px-4 py-4"><input type="checkbox" className="rounded border-slate-300 text-blue-600 focus:ring-blue-500" /></td>
                      <td className="px-4 py-4 font-bold text-[#0a2540]">{shift.userName}</td>
                      <td className="px-4 py-4">
                        <div className="flex flex-col">
                          <span>{new Date(shift.startTime).toLocaleDateString()}</span>
                          <span className="text-[10px] text-slate-400 uppercase">Main Branch</span>
                        </div>
                      </td>
                      <td className="px-4 py-4 font-mono text-xs">
                        <div className="flex items-center gap-2">
                          <span className="text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">{new Date(shift.startTime).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</span>
                          <ArrowRight className="w-3 h-3 text-slate-300" />
                          {shift.status === 'closed' && shift.endTime ? (
                            <span className="text-slate-600 bg-slate-100 px-1.5 py-0.5 rounded">{new Date(shift.endTime).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</span>
                          ) : (
                            <span className="text-blue-600 text-[10px] font-bold animate-pulse">ACTIVE</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-4 text-center text-slate-500">-</td>
                      <td className="px-4 py-4 text-center">-</td>
                      <td className="px-4 py-4">
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded bg-emerald-50 text-emerald-700">
                          <CheckCircle2 className="w-3 h-3" /> On Time
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        {shift.status === 'closed' ? (
                          <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-1 rounded">Closed</span>
                        ) : (
                          <span className="text-[10px] font-bold text-amber-600 bg-amber-50 px-2 py-1 rounded">Pending Out</span>
                        )}
                      </td>
                      <td className="px-4 py-4 text-right">
                        <button className="p-1.5 text-slate-400 hover:text-[#0a2540] hover:bg-slate-100 rounded opacity-0 group-hover:opacity-100 transition-all">
                          <MoreHorizontal className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Modal: Fast Terminal Clock-In */}
        {isTerminalModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0a2540]/40 backdrop-blur-sm p-4">
            <div className="bg-white w-full max-w-[400px] rounded-2xl shadow-2xl overflow-hidden flex flex-col">
              
              <div className="flex items-start justify-between p-5 border-b border-slate-100">
                <div>
                  <h3 className="text-lg font-extrabold text-[#0a2540]">Fast Terminal Clock-In</h3>
                  <p className="text-xs text-slate-400 mt-0.5">Record duty shift authentication</p>
                </div>
                <button onClick={() => setTerminalModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleTerminalClockIn} className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-[#0a2540] mb-1.5">Employee Profile <span className="text-red-500">*</span></label>
                  <select 
                    required
                    value={selectedEmployee}
                    onChange={(e) => setSelectedEmployee(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 py-2.5 px-3 text-sm font-bold text-[#0a2540] focus:ring-2 focus:ring-[#0052ff] outline-none bg-white"
                  >
                    <option value="" disabled>Select Employee...</option>
                    <option value={currentUser.id}>{currentUser.name}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0a2540] mb-1.5">Operating Branch <span className="text-red-500">*</span></label>
                  <select 
                    required
                    value={selectedBranch}
                    onChange={(e) => setSelectedBranch(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 py-2.5 px-3 text-sm font-bold text-[#0a2540] focus:ring-2 focus:ring-[#0052ff] outline-none bg-white"
                  >
                    <option value="" disabled>Select Location...</option>
                    <option value="1">Main Branch (Nairobi)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0a2540] mb-1.5">POS PIN (Optional)</label>
                  <input 
                    type="password" 
                    value={posPin}
                    onChange={(e) => setPosPin(e.target.value)}
                    placeholder="• • • •"
                    className="w-full rounded-lg border border-slate-200 py-2.5 px-3 text-center tracking-[0.5em] font-bold focus:ring-2 focus:ring-[#0052ff] outline-none"
                    maxLength={4}
                  />
                </div>

                <div className="pt-4 flex items-center justify-between gap-3">
                  <button type="button" onClick={() => setTerminalModalOpen(false)} className="flex-1 py-2.5 bg-slate-100 text-slate-700 text-sm font-bold rounded-lg hover:bg-slate-200 transition-colors">
                    Cancel
                  </button>
                  <button type="submit" disabled={isSubmitting} className="flex-1 py-2.5 bg-[#0052ff] text-white text-sm font-bold rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50">
                    {isSubmitting ? 'Verifying...' : 'Clock In Now'}
                  </button>
                </div>
              </form>

            </div>
          </div>
        )}

        {/* Modal: Manual Time Card */}
        {isManualModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0a2540]/40 backdrop-blur-sm p-4">
            <div className="bg-white w-full max-w-[450px] rounded-2xl shadow-2xl overflow-hidden flex flex-col">
              
              <div className="flex items-start justify-between p-5 border-b border-slate-100">
                <div>
                  <h3 className="text-lg font-extrabold text-[#0a2540]">Manual Time Card Regularization</h3>
                  <p className="text-xs text-slate-400 mt-0.5">Enterprise manager audit authorization</p>
                </div>
                <button onClick={() => setManualModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleManualAdjustment} className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-[#0a2540] mb-1.5">Employee <span className="text-red-500">*</span></label>
                  <select required className="w-full rounded-lg border border-slate-200 py-2.5 px-3 text-sm font-bold text-[#0a2540] focus:ring-2 focus:ring-[#0052ff] outline-none bg-white">
                    <option value="">Select Employee...</option>
                    <option value={currentUser.id}>{currentUser.name}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0a2540] mb-1.5">Operating Branch <span className="text-red-500">*</span></label>
                  <select required className="w-full rounded-lg border border-slate-200 py-2.5 px-3 text-sm font-bold text-[#0a2540] focus:ring-2 focus:ring-[#0052ff] outline-none bg-white">
                    <option value="">Select Location...</option>
                    <option value="1">Main Branch</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[#0a2540] mb-1.5">Clock In <span className="text-red-500">*</span></label>
                    <input type="datetime-local" required value={clockInTime} onChange={e => setClockInTime(e.target.value)} className="w-full rounded-lg border border-slate-200 py-2.5 px-3 text-xs font-bold text-[#0a2540] focus:ring-2 focus:ring-[#0052ff] outline-none" />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#0a2540] mb-1.5">Clock Out <span className="text-red-500">*</span></label>
                    <input type="datetime-local" required value={clockOutTime} onChange={e => setClockOutTime(e.target.value)} className="w-full rounded-lg border border-slate-200 py-2.5 px-3 text-xs font-bold text-[#0a2540] focus:ring-2 focus:ring-[#0052ff] outline-none" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0a2540] mb-1.5">Break Deducted (Mins)</label>
                  <input type="number" min="0" value={breakMins} onChange={e => setBreakMins(e.target.value)} className="w-full rounded-lg border border-slate-200 py-2.5 px-3 text-sm font-bold text-[#0a2540] focus:ring-2 focus:ring-[#0052ff] outline-none" />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0a2540] mb-1.5">Mandatory Audit Note <span className="text-red-500">*</span></label>
                  <textarea 
                    required 
                    value={auditNote}
                    onChange={(e) => setAuditNote(e.target.value)}
                    placeholder="State reason for manual time adjustment (e.g. biometric terminal offline during morning shift)"
                    className="w-full rounded-lg border border-slate-200 py-2.5 px-3 text-xs font-medium text-slate-700 focus:ring-2 focus:ring-[#0052ff] outline-none resize-none"
                    rows={3}
                  />
                </div>

                <div className="pt-4 flex items-center justify-between gap-3">
                  <button type="button" onClick={() => setManualModalOpen(false)} className="flex-1 py-2.5 bg-slate-100 text-slate-700 text-sm font-bold rounded-lg hover:bg-slate-200 transition-colors">
                    Cancel
                  </button>
                  <button type="submit" disabled={isSubmitting} className="flex-[2] py-2.5 bg-[#0052ff] text-white text-sm font-bold rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50">
                    {isSubmitting ? 'Authorizing...' : 'Authorize Adjustment'}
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