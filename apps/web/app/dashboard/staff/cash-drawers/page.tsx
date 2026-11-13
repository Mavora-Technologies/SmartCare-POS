'use client';
import { useEffect, useState, JSX } from 'react';
import { Wallet, CheckSquare, Plus } from 'lucide-react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

export default function CashDrawersPage(): JSX.Element {
  const [drawers, setDrawers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isCloseModalOpen, setIsCloseModalOpen] = useState(false);
  const [selectedId, setSelectedId] = useState(0);
  const [formData, setFormData] = useState({ terminalId: 1, openingCashBalance: 0 });
  const [closeData, setCloseData] = useState({ expectedCashAmount: 0, actualCashAmount: 0, reconciliationNotes: '' });

  const getHeaders = () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') : null;
    const user = typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('smartcare_user') || '{}') : {};
    return { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json', 'x-tenant-id': String(user.tenantId || '1'), 'x-branch-id': String(user.branchId || '1') };
  };

  const fetchData = async () => {
    setLoading(true);
    const res = await fetch(`${API_URL}/api/cash-drawers`, { headers: getHeaders() });
    const data = await res.json();
    setDrawers(data.drawers || []);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const handleOpen = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch(`${API_URL}/api/cash-drawers/open`, { method: 'POST', headers: getHeaders(), body: JSON.stringify({ terminalId: formData.terminalId, openingCashBalance: Number(formData.openingCashBalance) }) });
    setIsModalOpen(false); fetchData();
  };

  const handleClose = async (e: React.FormEvent) => {
    e.preventDefault();
    await fetch(`${API_URL}/api/cash-drawers/close/${selectedId}`, { method: 'PUT', headers: getHeaders(), body: JSON.stringify({ ...closeData, actualCashAmount: Number(closeData.actualCashAmount), expectedCashAmount: Number(closeData.expectedCashAmount) }) });
    setIsCloseModalOpen(false); fetchData();
  };

  return (
    <div className="p-6 space-y-6 bg-slate-50 min-h-screen">
      <div className="flex justify-between items-center bg-white p-6 rounded-3xl shadow-sm border border-slate-100">
        <div>
          <h1 className="text-2xl font-black text-slate-900 flex items-center gap-3"><Wallet className="text-[#62C02A]"/> Cash Drawer Reconciliation</h1>
          <p className="text-sm text-slate-500 mt-1">Manage POS till allocations, opening floats, and end-of-day z-out variances.</p>
        </div>
        <button onClick={() => setIsModalOpen(true)} className="bg-[#62C02A] hover:bg-[#57ad25] text-white px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 shadow-md"><Plus className="w-4 h-4"/> Open Till Float</button>
      </div>

      <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-100">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-black text-slate-400 uppercase">
            <tr>
              <th className="px-6 py-4 rounded-tl-xl">Terminal & Cashier</th>
              <th className="px-6 py-4">Status</th>
              <th className="px-6 py-4">Opening Balance</th>
              <th className="px-6 py-4">Closing / Variance</th>
              <th className="px-6 py-4 rounded-tr-xl text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-medium">
            {loading ? <tr><td colSpan={5} className="p-8 text-center animate-pulse">Loading drawers...</td></tr> : 
             drawers.map(d => (
              <tr key={d.id} className="hover:bg-slate-50/50">
                <td className="px-6 py-4"><span className="font-bold text-slate-900">{d.terminalName}</span><br/><span className="text-xs text-slate-500">{d.firstName} {d.lastName}</span></td>
                <td className="px-6 py-4">{d.status === 'open' ? <span className="px-3 py-1 bg-emerald-50 text-emerald-700 rounded-full font-bold text-xs">Active Shift</span> : <span className="px-3 py-1 bg-slate-100 text-slate-600 rounded-full font-bold text-xs">Z-Out Complete</span>}</td>
                <td className="px-6 py-4">KSH {Number(d.openingBalance).toLocaleString()}</td>
                <td className="px-6 py-4">
                  {d.status === 'closed' ? (
                    <div>
                      <span className="font-bold">KSH {Number(d.actualBalance).toLocaleString()}</span>
                      <div className={`text-xs font-bold mt-1 ${Number(d.variance) < 0 ? 'text-rose-600' : 'text-emerald-600'}`}>Var: KSH {Number(d.variance).toLocaleString()}</div>
                    </div>
                  ) : <span className="text-slate-400 text-xs italic">Pending Close</span>}
                </td>
                <td className="px-6 py-4 text-right">
                  {d.status === 'open' && <button onClick={() => {setSelectedId(d.id); setIsCloseModalOpen(true);}} className="bg-slate-900 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 ml-auto"><CheckSquare className="w-3 h-3"/> Z-Out</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm">
          <form onSubmit={handleOpen} className="bg-white p-8 rounded-3xl w-full max-w-sm shadow-xl space-y-5">
            <h2 className="text-xl font-black text-slate-900">Open Till Float</h2>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Terminal ID</label>
              <input required type="number" onChange={e=>setFormData({...formData, terminalId: Number(e.target.value)})} className="w-full border p-3 rounded-xl text-sm outline-none" defaultValue={1}/>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Opening Cash (KSH)</label>
              <input required type="number" onChange={e=>setFormData({...formData, openingCashBalance: Number(e.target.value)})} className="w-full border p-3 rounded-xl text-sm outline-none"/>
            </div>
            <div className="flex gap-3">
              <button type="button" onClick={()=>setIsModalOpen(false)} className="flex-1 p-3 bg-slate-100 rounded-xl font-bold">Cancel</button>
              <button type="submit" className="flex-1 p-3 bg-[#62C02A] text-white rounded-xl font-bold">Open Drawer</button>
            </div>
          </form>
        </div>
      )}

      {isCloseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm">
          <form onSubmit={handleClose} className="bg-white p-8 rounded-3xl w-full max-w-md shadow-xl space-y-5">
            <h2 className="text-xl font-black text-slate-900">Z-Out Reconciliation</h2>
            <div className="grid grid-cols-2 gap-4">
              <div><label className="block text-xs font-bold text-slate-700 mb-1">System Expected (KSH)</label><input required type="number" onChange={e=>setCloseData({...closeData, expectedCashAmount: Number(e.target.value)})} className="w-full border p-3 rounded-xl text-sm"/></div>
              <div><label className="block text-xs font-bold text-slate-700 mb-1">Actual Counted (KSH)</label><input required type="number" onChange={e=>setCloseData({...closeData, actualCashAmount: Number(e.target.value)})} className="w-full border p-3 rounded-xl text-sm"/></div>
            </div>
            <div><label className="block text-xs font-bold text-slate-700 mb-1">Reconciliation Notes</label><textarea required rows={2} onChange={e=>setCloseData({...closeData, reconciliationNotes: e.target.value})} className="w-full border p-3 rounded-xl text-sm"></textarea></div>
            <div className="flex gap-3">
              <button type="button" onClick={()=>setIsCloseModalOpen(false)} className="flex-1 p-3 bg-slate-100 rounded-xl font-bold">Cancel</button>
              <button type="submit" className="flex-1 p-3 bg-slate-900 text-white rounded-xl font-bold">Complete Z-Out</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}