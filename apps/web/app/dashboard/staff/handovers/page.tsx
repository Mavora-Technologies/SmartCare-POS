'use client';
import { useEffect, useState, JSX } from 'react';
import { ClipboardList, Plus, ArrowRight } from 'lucide-react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

export default function HandoversPage(): JSX.Element {
  const [handovers, setHandovers] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({ outgoingEmployeeId: '', incomingEmployeeId: '', cashBalanceTransferred: '', operationalNotes: '' });

  const getHeaders = () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') : null;
    const user = typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('smartcare_user') || '{}') : {};
    return { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json', 'x-tenant-id': String(user.tenantId || '1'), 'x-branch-id': String(user.branchId || '1') };
  };

  const fetchData = async () => {
    setLoading(true);
    const [hRes, eRes] = await Promise.all([
      fetch(`${API_URL}/api/handovers`, { headers: getHeaders() }),
      fetch(`${API_URL}/api/employees`, { headers: getHeaders() })
    ]);
    const hData = await hRes.json();
    const eData = await eRes.json();
    setHandovers(hData.handovers || []);
    setEmployees(eData.employees || []);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch(`${API_URL}/api/handovers`, {
      method: 'POST', headers: getHeaders(), 
      body: JSON.stringify({...formData, outgoingEmployeeId: Number(formData.outgoingEmployeeId), incomingEmployeeId: Number(formData.incomingEmployeeId), cashBalanceTransferred: Number(formData.cashBalanceTransferred)})
    });
    setIsModalOpen(false);
    fetchData();
  };

  return (
    <div className="p-6 space-y-6 bg-slate-50 min-h-screen">
      <div className="flex justify-between items-center bg-white p-6 rounded-3xl shadow-sm border border-slate-100">
        <div>
          <h1 className="text-2xl font-black text-slate-900 flex items-center gap-3"><ClipboardList className="text-blue-600"/> Shift Handover Notes</h1>
          <p className="text-sm text-slate-500 mt-1">Formal operational reports and till balances transferred between shift managers.</p>
        </div>
        <button onClick={() => setIsModalOpen(true)} className="bg-blue-600 text-white px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-md"><Plus className="w-4 h-4"/> Record Handover</button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {loading ? <div className="p-8 font-bold animate-pulse text-slate-400">Loading handovers...</div> : 
         handovers.map(h => (
          <div key={h.id} className="bg-white p-6 rounded-3xl border border-slate-100 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-400">{new Date(h.handover_time).toLocaleString()}</span>
              <span className="px-2 py-1 bg-blue-50 text-blue-700 text-[10px] uppercase font-bold rounded-md">{h.status}</span>
            </div>
            <div className="flex items-center gap-3 bg-slate-50 p-3 rounded-xl border border-slate-100">
              <div className="flex-1"><p className="text-[10px] text-slate-400 uppercase font-bold">Outgoing</p><p className="text-sm font-bold text-slate-900">{h.out_first} {h.out_last}</p></div>
              <ArrowRight className="text-slate-300 w-5 h-5 flex-shrink-0" />
              <div className="flex-1 text-right"><p className="text-[10px] text-slate-400 uppercase font-bold">Incoming</p><p className="text-sm font-bold text-slate-900">{h.in_first} {h.in_last}</p></div>
            </div>
            <div className="text-sm font-bold text-emerald-600">Cash Transferred: KSH {Number(h.cash_balance_transferred).toLocaleString()}</div>
            <p className="text-xs text-slate-500 bg-slate-50 p-3 rounded-xl italic">"{h.operational_notes}"</p>
          </div>
        ))}
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm">
          <form onSubmit={handleCreate} className="bg-white p-8 rounded-3xl w-full max-w-lg shadow-xl space-y-4">
            <h2 className="text-xl font-black text-slate-900">Record Shift Handover</h2>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Outgoing Manager</label>
                <select required onChange={e=>setFormData({...formData, outgoingEmployeeId: e.target.value})} className="w-full border border-slate-200 p-3 rounded-xl text-sm outline-none"><option value="">Select...</option>{employees.map(e=><option key={e.id} value={e.id}>{e.firstName} {e.lastName}</option>)}</select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Incoming Manager</label>
                <select required onChange={e=>setFormData({...formData, incomingEmployeeId: e.target.value})} className="w-full border border-slate-200 p-3 rounded-xl text-sm outline-none"><option value="">Select...</option>{employees.map(e=><option key={e.id} value={e.id}>{e.firstName} {e.lastName}</option>)}</select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Cash Balance in Drawer (KSH)</label>
              <input required type="number" onChange={e=>setFormData({...formData, cashBalanceTransferred: e.target.value})} className="w-full border border-slate-200 p-3 rounded-xl text-sm outline-none"/>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Operational Notes & Handover Details</label>
              <textarea required rows={3} onChange={e=>setFormData({...formData, operationalNotes: e.target.value})} className="w-full border border-slate-200 p-3 rounded-xl text-sm outline-none"></textarea>
            </div>
            <div className="pt-4 flex gap-3">
              <button type="button" onClick={()=>setIsModalOpen(false)} className="flex-1 p-3 bg-slate-100 text-slate-700 rounded-xl font-bold text-sm">Cancel</button>
              <button type="submit" className="flex-1 p-3 bg-blue-600 text-white rounded-xl font-bold text-sm">Commit Record</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}