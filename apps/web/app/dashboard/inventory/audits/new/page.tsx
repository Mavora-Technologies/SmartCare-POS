'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

interface AuditItem {
  id: number;
  medicineName: string;
  batchNumber: string;
  systemQuantity: number;
  physicalQuantity: number | '';
  unitCost: number;
  remarks: string;
}

export default function StartAuditPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<AuditItem[]>([]);

  useEffect(() => {
    // Populate with items fetched from the backend inventory balance
    setItems([
      { id: 1, medicineName: 'Amoxicillin 250mg', batchNumber: 'BAT-101', systemQuantity: 150, physicalQuantity: '', unitCost: 150, remarks: '' },
      { id: 2, medicineName: 'Paracetamol 500mg', batchNumber: 'BAT-102', systemQuantity: 80, physicalQuantity: '', unitCost: 50, remarks: '' },
      { id: 3, medicineName: 'Flagyl 400mg', batchNumber: 'BAT-103', systemQuantity: 45, physicalQuantity: '', unitCost: 120, remarks: '' },
    ]);
  }, []);

  const handlePhysicalCountChange = (id: number, val: string) => {
    setItems(items.map(item => item.id === id ? { ...item, physicalQuantity: val === '' ? '' : Number(val) } : item));
  };

  const handleRemarksChange = (id: number, val: string) => {
    setItems(items.map(item => item.id === id ? { ...item, remarks: val } : item));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    
    // Simulate API submission
    setTimeout(() => {
      setLoading(false);
      router.push('/dashboard/inventory/audits');
    }, 800);
  };

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 max-w-6xl mx-auto animate-fadeIn">
      
      <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Active Stocktake Session</h1>
          <p className="text-sm text-gray-500 mt-1">Count physical stock, identify discrepancies, and submit for manager approval.</p>
        </div>
        <div className="px-4 py-2 bg-blue-50 text-blue-700 rounded-xl text-sm font-bold border border-blue-200">
          Branch: Central Pharmacy Store
        </div>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden flex flex-col">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[900px] text-left">
            <thead className="bg-gray-50/80 border-b border-gray-100">
              <tr>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Medicine & Batch</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">System Qty</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Physical Count *</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Variance</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Remarks / Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {items.map((item) => {
                const variance = item.physicalQuantity === '' ? 0 : (item.physicalQuantity as number) - item.systemQuantity;
                const varianceValue = variance * item.unitCost;

                return (
                  <tr key={item.id} className="hover:bg-gray-50/30">
                    <td className="px-6 py-4">
                      <p className="font-bold text-gray-900">{item.medicineName}</p>
                      <p className="text-xs text-gray-400 font-mono mt-0.5">{item.batchNumber}</p>
                    </td>
                    <td className="px-6 py-4 font-black text-gray-500">{item.systemQuantity}</td>
                    <td className="px-6 py-4">
                      <input 
                        required
                        type="number" 
                        min="0"
                        value={item.physicalQuantity} 
                        onChange={(e) => handlePhysicalCountChange(item.id, e.target.value)}
                        placeholder="Enter count"
                        className="w-32 border border-gray-200 rounded-xl p-2.5 text-sm font-black focus:ring-2 focus:ring-[#366498] outline-none bg-white shadow-sm" 
                      />
                    </td>
                    <td className="px-6 py-4 font-black">
                      {item.physicalQuantity !== '' ? (
                        <div className={variance < 0 ? 'text-red-600' : variance > 0 ? 'text-amber-600' : 'text-emerald-600'}>
                          <p>{variance > 0 ? '+' : ''}{variance} units</p>
                          <p className="text-[10px] uppercase font-bold opacity-80 mt-0.5">
                            {varianceValue < 0 ? '' : '+'}{varianceValue.toLocaleString('en-KE', { style: 'currency', currency: 'KES' })}
                          </p>
                        </div>
                      ) : <span className="text-gray-300">-</span>}
                    </td>
                    <td className="px-6 py-4">
                      <input 
                        type="text" 
                        value={item.remarks} 
                        onChange={(e) => handleRemarksChange(item.id, e.target.value)}
                        placeholder={variance !== 0 ? "Required for variance..." : "Optional"}
                        required={variance !== 0}
                        className={`w-full border rounded-xl p-2.5 text-xs font-medium outline-none shadow-sm ${variance !== 0 && !item.remarks ? 'border-red-300 bg-red-50 focus:ring-red-500' : 'border-gray-200 bg-white focus:ring-[#366498]'}`}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        
        <div className="p-6 border-t border-gray-100 bg-gray-50/50 flex justify-end gap-3">
          <Link 
            href="/dashboard/inventory/audits"
            className="px-6 py-3 text-sm font-bold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
          >
            Cancel Session
          </Link>
          <button 
            type="submit" 
            disabled={loading}
            className="px-8 py-3 text-sm font-bold text-white bg-[#366498] hover:bg-[#23456b] rounded-xl shadow-md transition-all disabled:opacity-50"
          >
            {loading ? 'Submitting...' : 'Submit Audit for Approval'}
          </button>
        </div>
      </form>
    </div>
  );
}