'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Pill, CheckCircle2, Clock, AlertTriangle, FileText, ArrowRight, ShieldAlert, RefreshCw } from 'lucide-react';
import { apiClient } from '@/lib/apiClient';

interface DispensingItem {
  id: number;
  prescriptionNumber: string;
  patientName: string;
  medicineName: string;
  prescribedQuantity: number;
  dosageInstructions: string;
  status: string;
  prescribedBy: string;
  createdAt: string;
}

export default function DispensingPage() {
  const [queue, setQueue] = useState<DispensingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchDispensingQueue = async () => {
    try {
      setLoading(true);
      setError(null);
      // Fetch pending and verified prescriptions awaiting dispensing
      const res = await apiClient('/api/prescriptions?status=VERIFIED,PENDING');
      if (res) {
        setQueue(Array.isArray(res) ? res : res.prescriptions || []);
      }
    } catch (err: any) {
      console.error('Failed to load dispensing queue:', err);
      setError('Failed to load active dispensing queue from server.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDispensingQueue();
  }, []);

  const handleDispense = async (prescriptionId: number) => {
    try {
      setProcessingId(prescriptionId);
      // Execute professional dispensing workflow (links FEFO batch, deducts stock, updates status)
      await apiClient(`/api/prescriptions/${prescriptionId}/dispense`, {
        method: 'POST',
        body: JSON.stringify({ action: 'DISPENSE' })
      });
      // Refresh list
      await fetchDispensingQueue();
    } catch (err: any) {
      alert(err.message || 'Failed to complete dispensing workflow.');
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <div className="w-full bg-[#f4f7f9] min-h-screen p-3 sm:p-5 lg:p-6 font-sans antialiased text-slate-800">
      
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 mb-6 bg-white p-5 rounded-2xl shadow-sm border border-slate-200">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-bold text-[#1a56db] uppercase tracking-wider mb-1">
            <span className="w-2 h-2 rounded-full bg-[#1a56db]"></span> PHARMACY OPERATIONS <span className="text-slate-400 mx-1">&gt;</span> <span className="text-slate-600">Dispensing & Fulfillment Queue</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">Prescription Dispensing Terminal</h1>
          <p className="text-xs text-slate-500 mt-0.5 font-medium">Verify professional sign-offs, allocate FEFO inventory batches, and process patient fulfillment.</p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link href="/dashboard/prescriptions" className="bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm">
            <FileText className="w-3.5 h-3.5" /> All Prescriptions
          </Link>
          <button onClick={fetchDispensingQueue} className="p-2 bg-white border border-slate-300 rounded-xl text-slate-600 hover:bg-slate-50 transition-colors shadow-sm">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-5 bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 rounded-xl text-xs font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}

      {/* Main Queue Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex justify-between items-center bg-slate-50/50">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Pill className="w-4 h-4 text-[#1a56db]" /> Awaiting Fulfillment Queue ({queue.length})
          </h2>
          <span className="text-[11px] font-medium text-slate-500">Enforcing First-Expiry-First-Out (FEFO) Batch Selection</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-black text-slate-400 uppercase tracking-wider">
                <th className="py-3 px-4">Script Ref #</th>
                <th className="py-3 px-4">Patient Name</th>
                <th className="py-3 px-4">Prescribed Medicine</th>
                <th className="py-3 px-4">Dosage Instructions</th>
                <th className="py-3 px-4">Prescriber</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs font-medium">
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-slate-400 animate-pulse font-semibold">
                    Loading active dispensing queue...
                  </td>
                </tr>
              ) : queue.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-16 text-slate-400">
                    <div className="flex flex-col items-center justify-center">
                      <CheckCircle2 className="w-10 h-10 text-emerald-400 mb-2 opacity-60" />
                      <p className="font-bold text-slate-700 text-sm">Dispensing queue is fully cleared!</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">No prescriptions currently awaiting verification or fulfillment.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                queue.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4 font-bold text-slate-900">{item.prescriptionNumber || `RX-${item.id}`}</td>
                    <td className="py-3.5 px-4 text-slate-800 font-semibold">{item.patientName || 'Walk-in Patient'}</td>
                    <td className="py-3.5 px-4 text-blue-600 font-bold">{item.medicineName || 'General Pharmaceutical'}</td>
                    <td className="py-3.5 px-4 text-slate-600 max-w-[200px] truncate" title={item.dosageInstructions}>{item.dosageInstructions || 'As directed by clinician'}</td>
                    <td className="py-3.5 px-4 text-slate-600">{item.prescribedBy || 'Licensed Medical Officer'}</td>
                    <td className="py-3.5 px-4">
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold ${
                        item.status === 'VERIFIED' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}>
                        {item.status || 'PENDING'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => handleDispense(item.id)}
                        disabled={processingId === item.id}
                        className="bg-[#1a56db] hover:bg-[#1e40af] text-white px-3.5 py-1.5 rounded-lg text-xs font-bold shadow-sm transition-all inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        {processingId === item.id ? 'Processing...' : 'Dispense & Deduct'} <ArrowRight className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}