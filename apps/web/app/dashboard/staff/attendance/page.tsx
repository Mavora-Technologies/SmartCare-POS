'use client';
import { useEffect, useState, JSX } from 'react';
import { Fingerprint, Search, LogIn, LogOut as LogOutIcon, Clock } from 'lucide-react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

export default function AttendancePage(): JSX.Element {
  const [logs, setLogs] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedEmp, setSelectedEmp] = useState('');
  
  const getHeaders = () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') : null;
    const user = typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('smartcare_user') || '{}') : {};
    return { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json', 'x-tenant-id': String(user.tenantId || '1'), 'x-branch-id': String(user.branchId || '1') };
  };

  const fetchData = async () => {
    setLoading(true);
    const [attRes, empRes] = await Promise.all([
      fetch(`${API_URL}/api/attendance`, { headers: getHeaders() }),
      fetch(`${API_URL}/api/employees`, { headers: getHeaders() })
    ]);
    const attData = await attRes.json();
    const empData = await empRes.json();
    setLogs(attData.logs || []);
    setEmployees(empData.employees || []);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const handleClockIn = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch(`${API_URL}/api/attendance/clock-in`, {
      method: 'POST', headers: getHeaders(), body: JSON.stringify({ employeeId: Number(selectedEmp) })
    });
    setIsModalOpen(false);
    fetchData();
  };

  const handleClockOut = async (id: number) => {
    if(!confirm('Clock out this employee?')) return;
    await fetch(`${API_URL}/api/attendance/clock-out/${id}`, { method: 'PUT', headers: getHeaders() });
    fetchData();
  };

  const filtered = logs.filter(l => `${l.firstName} ${l.lastName}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="p-6 space-y-6 bg-slate-50 min-h-screen">
      <div className="flex justify-between items-center bg-white p-6 rounded-3xl shadow-sm border border-slate-100">
        <div>
          <h1 className="text-2xl font-black text-slate-900 flex items-center gap-3"><Fingerprint className="text-purple-600"/> Clock-In & Attendance</h1>
          <p className="text-sm text-slate-500 mt-1">Track shift attendance, biometric validations, and real-time active duty staff.</p>
        </div>
        <button onClick={() => setIsModalOpen(true)} className="bg-purple-600 text-white px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-md">
          <LogIn className="w-4 h-4"/> Manual Clock-In Override
        </button>
      </div>

      <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100">
        <div className="flex items-center gap-2 bg-slate-50 px-4 py-2 rounded-xl border border-slate-200 w-96 mb-6">
          <Search className="w-4 h-4 text-slate-400" />
          <input type="text" placeholder="Search staff records..." value={search} onChange={e => setSearch(e.target.value)} className="bg-transparent outline-none text-sm w-full font-medium"/>
        </div>
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-black text-slate-400 uppercase">
            <tr>
              <th className="px-6 py-4 rounded-tl-xl">Staff Member</th>
              <th className="px-6 py-4">Clock-In Time</th>
              <th className="px-6 py-4">Clock-Out Time</th>
              <th className="px-6 py-4">Status Flags</th>
              <th className="px-6 py-4 rounded-tr-xl text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-medium">
            {loading ? <tr><td colSpan={5} className="p-8 text-center animate-pulse">Loading attendance...</td></tr> : 
             filtered.map(l => (
              <tr key={l.id} className="hover:bg-slate-50/50">
                <td className="px-6 py-4"><span className="font-bold text-slate-900">{l.firstName} {l.lastName}</span><br/><span className="text-xs text-slate-400">{l.employeeIdentifier}</span></td>
                <td className="px-6 py-4 flex items-center gap-2 pt-6"><Clock className="w-4 h-4 text-emerald-500"/> {new Date(l.clockInTime).toLocaleString()}</td>
                <td className="px-6 py-4">{l.clockOutTime ? new Date(l.clockOutTime).toLocaleString() : <span className="text-amber-500 font-bold">Active Shift</span>}</td>
                <td className="px-6 py-4">
                  {l.isLate && <span className="px-2 py-1 bg-rose-50 text-rose-700 text-xs rounded-full mr-2">Late In</span>}
                  {l.isEarlyLeave && <span className="px-2 py-1 bg-amber-50 text-amber-700 text-xs rounded-full">Early Out</span>}
                  {!l.isLate && !l.isEarlyLeave && <span className="px-2 py-1 bg-emerald-50 text-emerald-700 text-xs rounded-full">On Time</span>}
                </td>
                <td className="px-6 py-4 text-right">
                  {!l.clockOutTime && <button onClick={() => handleClockOut(l.id)} className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 ml-auto"><LogOutIcon className="w-3 h-3"/> End Shift</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm">
          <form onSubmit={handleClockIn} className="bg-white p-8 rounded-3xl w-full max-w-md shadow-xl space-y-5">
            <h2 className="text-xl font-black text-slate-900">Manual Staff Clock-In</h2>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Select Employee</label>
              <select required value={selectedEmp} onChange={e=>setSelectedEmp(e.target.value)} className="w-full border border-slate-200 p-3 rounded-xl text-sm outline-none">
                <option value="">Choose...</option>
                {employees.map(emp => <option key={emp.id} value={emp.id}>{emp.firstName} {emp.lastName}</option>)}
              </select>
            </div>
            <div className="pt-4 flex gap-3">
              <button type="button" onClick={()=>setIsModalOpen(false)} className="flex-1 p-3 bg-slate-100 text-slate-700 rounded-xl font-bold text-sm">Cancel</button>
              <button type="submit" className="flex-1 p-3 bg-purple-600 text-white rounded-xl font-bold text-sm">Clock In</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}