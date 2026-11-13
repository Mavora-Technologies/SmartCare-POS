'use client';

import { useEffect, useState, JSX } from 'react';
import { CalendarClock, Plus, Search, Trash2, Clock, Calendar as CalendarIcon } from 'lucide-react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

interface Schedule {
  id: number;
  employeeId: number;
  shiftDate: string;
  startTime: string;
  endTime: string;
  status: string;
  notes: string;
  firstName: string;
  lastName: string;
  jobTitle: string;
}

interface Employee {
  id: number;
  firstName: string;
  lastName: string;
  jobTitle: string;
}

export default function ShiftPlannerPage(): JSX.Element {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [formData, setFormData] = useState({
    employeeId: '',
    shiftDate: new Date().toISOString().split('T')[0],
    startTime: '',
    endTime: '',
    notes: ''
  });

  const getHeaders = () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') : null;
    const user = typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('smartcare_user') || '{}') : {};
    return {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      'x-tenant-id': String(user.tenantId || '1'),
      'x-branch-id': String(user.branchId || '1')
    };
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const headers = getHeaders();
      const [schedRes, empRes] = await Promise.all([
        fetch(`${API_URL}/api/shift-planner`, { headers }),
        fetch(`${API_URL}/api/employees`, { headers })
      ]);
      
      const schedData = await schedRes.json();
      const empData = await empRes.json();

      setSchedules(schedData.schedules || []);
      setEmployees(empData.employees || []);
    } catch (error) {
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const startDateTime = `${formData.shiftDate}T${formData.startTime}:00Z`;
      const endDateTime = `${formData.shiftDate}T${formData.endTime}:00Z`;

      await fetch(`${API_URL}/api/shift-planner`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          ...formData,
          employeeId: Number(formData.employeeId),
          startTime: startDateTime,
          endTime: endDateTime
        })
      });
      await fetchData();
      setIsModalOpen(false);
      setFormData({ employeeId: '', shiftDate: '', startTime: '', endTime: '', notes: '' });
    } catch (error) {
      alert('Error creating schedule');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Remove this shift assignment?')) return;
    await fetch(`${API_URL}/api/shift-planner/${id}`, { method: 'DELETE', headers: getHeaders() });
    fetchData();
  };

  const filtered = schedules.filter(s => 
    `${s.firstName} ${s.lastName}`.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="p-6 space-y-6 bg-slate-50 min-h-screen">
      <div className="flex justify-between items-center bg-white p-6 rounded-3xl shadow-sm border border-slate-100">
        <div>
          <h1 className="text-2xl font-black text-slate-900 flex items-center gap-3"><CalendarClock className="text-[#366498]"/> Weekly Shift Planner</h1>
          <p className="text-sm text-slate-500 mt-1">Assign operating shifts, prevent conflicts, and manage branch coverage.</p>
        </div>
        <button onClick={() => setIsModalOpen(true)} className="bg-[#0066FF] text-white px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-md">
          <Plus className="w-4 h-4"/> Schedule Shift
        </button>
      </div>

      <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100">
        <div className="flex justify-between items-center mb-6">
          <div className="flex items-center gap-2 bg-slate-50 px-4 py-2 rounded-xl border border-slate-200 w-96">
            <Search className="w-4 h-4 text-slate-400" />
            <input type="text" placeholder="Search employee..." value={searchQuery} onChange={e => setSearchQuery(e.target.value)} className="bg-transparent outline-none text-sm w-full font-medium text-slate-700"/>
          </div>
        </div>

        <table className="min-w-full text-left">
          <thead className="bg-slate-50 text-xs font-black text-slate-400 uppercase tracking-wide">
            <tr>
              <th className="px-6 py-4 rounded-tl-xl">Employee</th>
              <th className="px-6 py-4">Shift Date</th>
              <th className="px-6 py-4">Time Window</th>
              <th className="px-6 py-4">Status</th>
              <th className="px-6 py-4 rounded-tr-xl text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm font-medium text-slate-700">
            {loading ? <tr><td colSpan={5} className="p-8 text-center animate-pulse">Loading schedules...</td></tr> :
              filtered.length === 0 ? <tr><td colSpan={5} className="p-8 text-center text-slate-500">No shifts scheduled yet.</td></tr> :
              filtered.map(s => (
              <tr key={s.id} className="hover:bg-slate-50/50">
                <td className="px-6 py-4"><span className="font-bold text-slate-900">{s.firstName} {s.lastName}</span><br/><span className="text-xs text-slate-400">{s.jobTitle}</span></td>
                <td className="px-6 py-4 flex items-center gap-2 pt-6"><CalendarIcon className="w-4 h-4 text-slate-400"/> {new Date(s.shiftDate).toLocaleDateString()}</td>
                <td className="px-6 py-4"><span className="flex items-center gap-2"><Clock className="w-4 h-4 text-emerald-500"/> {new Date(s.startTime).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})} - {new Date(s.endTime).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</span></td>
                <td className="px-6 py-4"><span className="px-3 py-1 bg-emerald-50 text-emerald-700 text-xs font-bold rounded-full">{s.status}</span></td>
                <td className="px-6 py-4 text-right"><button onClick={() => handleDelete(s.id)} className="text-rose-500 p-2 hover:bg-rose-50 rounded-lg"><Trash2 className="w-4 h-4"/></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm">
          <form onSubmit={handleCreate} className="bg-white p-8 rounded-3xl w-full max-w-md shadow-xl space-y-5">
            <h2 className="text-xl font-black text-slate-900">Assign New Shift</h2>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Employee</label>
              <select required value={formData.employeeId} onChange={e=>setFormData({...formData, employeeId: e.target.value})} className="w-full border border-slate-200 p-3 rounded-xl text-sm outline-none font-medium">
                <option value="">Select Employee...</option>
                {employees.map(emp => <option key={emp.id} value={emp.id}>{emp.firstName} {emp.lastName} ({emp.jobTitle})</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Shift Date</label>
              <input required type="date" value={formData.shiftDate} onChange={e=>setFormData({...formData, shiftDate: e.target.value})} className="w-full border border-slate-200 p-3 rounded-xl text-sm outline-none"/>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Start Time</label>
                <input required type="time" value={formData.startTime} onChange={e=>setFormData({...formData, startTime: e.target.value})} className="w-full border border-slate-200 p-3 rounded-xl text-sm outline-none"/>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">End Time</label>
                <input required type="time" value={formData.endTime} onChange={e=>setFormData({...formData, endTime: e.target.value})} className="w-full border border-slate-200 p-3 rounded-xl text-sm outline-none"/>
              </div>
            </div>
            <div className="pt-4 flex gap-3">
              <button type="button" onClick={()=>setIsModalOpen(false)} className="flex-1 p-3 bg-slate-100 text-slate-700 rounded-xl font-bold text-sm">Cancel</button>
              <button type="submit" disabled={saving} className="flex-1 p-3 bg-[#0066FF] text-white rounded-xl font-bold text-sm">{saving ? 'Saving...' : 'Save Shift'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}