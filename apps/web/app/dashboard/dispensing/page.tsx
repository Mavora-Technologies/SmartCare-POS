'use client';

import { useEffect, useState, useCallback, JSX } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, Pencil, Trash2, RefreshCw, FileText, Pill, X } from 'lucide-react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

interface PrescriptionItem {
  id?: number;
  medicineId?: number;
  medicineName?: string;
  prescribedQuantity: number;
  directions?: string;
}

interface Prescription {
  id: number;
  patientId?: number;
  patient_id?: number;
  patientName?: string;
  patient_name?: string;
  prescriberName?: string;
  prescriber_name?: string;
  facility?: string;
  status: string;
  createdAt?: string;
  created_at?: string;
  items?: PrescriptionItem[];
}

export default function PrescriptionDispensingTerminalPage(): JSX.Element {
  const router = useRouter();
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [processingId, setProcessingId] = useState<number | null>(null);

  // View Modal
  const [selectedRx, setSelectedRx] = useState<Prescription | null>(null);

  // Edit Modal
  const [editingRx, setEditingRx] = useState<Prescription | null>(null);
  const [editForm, setEditForm] = useState({
    patientName: '',
    prescriberName: '',
    facility: '',
    status: 'PENDING_VERIFICATION',
  });
  const [savingEdit, setSavingEdit] = useState<boolean>(false);

  const getAuthHeaders = (json = false) => {
    const token =
      typeof window !== 'undefined'
        ? localStorage.getItem('smartcare_token') || localStorage.getItem('token')
        : null;
    const userStr = typeof window !== 'undefined' ? localStorage.getItem('smartcare_user') : null;
    const user = userStr ? JSON.parse(userStr) : {};
    const tenantId = user.tenantId || user.tenant_id;
    const branchId = user.branchId || user.branch_id;

    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
    };
    if (json) headers['Content-Type'] = 'application/json';
    if (tenantId) headers['x-tenant-id'] = String(tenantId);
    if (branchId) headers['x-branch-id'] = String(branchId);
    return headers;
  };

  const fetchQueue = useCallback(async () => {
    try {
      setLoading(true);
      const response = await fetch(`${API_URL}/api/prescriptions`, {
        headers: getAuthHeaders(),
      });
      if (!response.ok) throw new Error('Failed to load dispensing queue.');
      const data = await response.json();
      const list = Array.isArray(data) ? data : data.data || data.prescriptions || [];
      setPrescriptions(list);
    } catch (error) {
      console.error('Dispensing queue fetch error:', error);
      setPrescriptions([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchQueue();
  }, [fetchQueue]);

  const openEditModal = (rx: Prescription) => {
    setEditingRx(rx);
    setEditForm({
      patientName: rx.patientName || rx.patient_name || '',
      prescriberName: rx.prescriberName || rx.prescriber_name || '',
      facility: rx.facility || '',
      status: (rx.status || 'PENDING_VERIFICATION').toUpperCase(),
    });
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRx) return;
    try {
      setSavingEdit(true);
      const res = await fetch(`${API_URL}/api/prescriptions/${editingRx.id}`, {
        method: 'PUT',
        headers: getAuthHeaders(true),
        body: JSON.stringify(editForm),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to update prescription.');
      }
      setEditingRx(null);
      await fetchQueue();
    } catch (err: any) {
      alert(err.message || 'Failed to save changes.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (rx: Prescription) => {
    const patient = rx.patientName || rx.patient_name || `RX-${rx.id}`;
    if (!window.confirm(`Delete RX-${rx.id} for ${patient}? This action cannot be undone.`)) {
      return;
    }
    try {
      setProcessingId(rx.id);
      const res = await fetch(`${API_URL}/api/prescriptions/${rx.id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Failed to delete prescription.');
      }
      if (selectedRx?.id === rx.id) setSelectedRx(null);
      await fetchQueue();
    } catch (err: any) {
      alert(err.message || 'Could not delete prescription.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleSendToPos = (id: number) => {
    setSelectedRx(null);
    router.push(`/dashboard/pos?rxId=${id}`);
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100">
        <div>
          <p className="text-[11px] font-bold text-[#0554F4] uppercase tracking-wider flex items-center gap-2 mb-1">
            <span className="w-2 h-2 rounded-full bg-[#0554F4]"></span>
            PHARMACY OPERATIONS <span className="text-gray-300">&rsaquo;</span>{' '}
            <span className="text-gray-500">DISPENSING &amp; FULFILLMENT QUEUE</span>
          </p>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">
            Prescription Dispensing Terminal
          </h1>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">
            Verify professional sign-offs, allocate FEFO inventory batches, and manage patient fulfillment.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/dashboard/prescriptions"
            className="px-4 py-2.5 bg-white hover:bg-gray-50 text-gray-800 border border-gray-200 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 shadow-sm"
          >
            <FileText className="w-4 h-4 text-gray-500" /> All Prescriptions
          </Link>
          <button
            type="button"
            onClick={fetchQueue}
            title="Refresh queue"
            className="p-2.5 bg-white hover:bg-gray-50 text-gray-600 border border-gray-200 rounded-xl shadow-sm"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Queue Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="text-sm font-black text-gray-900 flex items-center gap-2">
            <Pill className="w-4 h-4 text-[#0554F4]" />
            Awaiting Fulfillment Queue ({prescriptions.length})
          </h2>
          <span className="text-xs font-medium text-gray-400">
            Enforcing First-Expiry-First-Out (FEFO) Batch Selection
          </span>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[960px] text-left border-collapse">
            <thead>
              <tr className="bg-gray-50/70 border-b border-gray-100">
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider">
                  SCRIPT REF #
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider">
                  PATIENT NAME
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider">
                  PRESCRIBED MEDICINE
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider">
                  DOSAGE INSTRUCTIONS
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider">
                  PRESCRIBER
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider">
                  STATUS
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider text-right">
                  ACTIONS
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs font-medium">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-16 text-center text-gray-400 animate-pulse">
                    Loading fulfillment queue...
                  </td>
                </tr>
              ) : prescriptions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-16 text-center text-gray-400">
                    No prescriptions found in the fulfillment queue.
                  </td>
                </tr>
              ) : (
                prescriptions.map((rx) => {
                  const patientName =
                    rx.patientName || rx.patient_name || `Patient #${rx.patientId || rx.patient_id || 'N/A'}`;
                  const prescriber = rx.prescriberName || rx.prescriber_name || 'System / Unassigned';
                  const upperStatus = (rx.status || 'PENDING_VERIFICATION').toUpperCase();
                  const firstItem = rx.items && rx.items.length > 0 ? rx.items[0] : null;
                  const extraCount = rx.items && rx.items.length > 1 ? rx.items.length - 1 : 0;

                  const medicineLabel = firstItem
                    ? `${firstItem.medicineName || 'Medicine'} (x${firstItem.prescribedQuantity})${
                        extraCount > 0 ? ` +${extraCount} more` : ''
                      }`
                    : 'No items attached';

                  const instructionsLabel = firstItem?.directions || 'As directed by clinician';

                  let badgeClass = 'bg-amber-50 text-amber-700 border border-amber-200';
                  if (upperStatus === 'VERIFIED') {
                    badgeClass = 'bg-emerald-50 text-emerald-700 border border-emerald-200';
                  } else if (upperStatus === 'DISPENSED') {
                    badgeClass = 'bg-blue-50 text-blue-700 border border-blue-200';
                  }

                  return (
                    <tr key={rx.id} className="hover:bg-gray-50/60 transition-colors">
                      <td className="px-6 py-4 font-mono font-bold text-gray-900 whitespace-nowrap">
                        RX-{rx.id}
                      </td>
                      <td className="px-6 py-4 font-bold text-gray-900">{patientName}</td>
                      <td className="px-6 py-4 font-bold text-[#0554F4]">{medicineLabel}</td>
                      <td className="px-6 py-4 text-gray-600 max-w-[240px] truncate">{instructionsLabel}</td>
                      <td className="px-6 py-4 text-gray-700">{prescriber}</td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${badgeClass}`}>
                          {upperStatus}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedRx(rx)}
                            className="px-3 py-1.5 bg-white text-[#0554F4] hover:bg-[#0554F4] hover:text-white border border-blue-200 rounded-xl text-xs font-bold transition-all inline-flex items-center gap-1"
                          >
                            <Eye className="w-3.5 h-3.5" /> View
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(rx)}
                            className="px-3 py-1.5 bg-white text-amber-700 hover:bg-amber-600 hover:text-white border border-amber-200 rounded-xl text-xs font-bold transition-all inline-flex items-center gap-1"
                          >
                            <Pencil className="w-3.5 h-3.5" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(rx)}
                            disabled={processingId === rx.id}
                            className="px-3 py-1.5 bg-white text-rose-600 hover:bg-rose-600 hover:text-white border border-rose-200 rounded-xl text-xs font-bold transition-all inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            {processingId === rx.id ? '...' : 'Delete'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* VIEW MODAL */}
      {selectedRx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden p-6 sm:p-8 space-y-6">
            <div className="flex justify-between items-center pb-4 border-b border-gray-100">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-[#0554F4]">
                  Prescription Details
                </span>
                <h3 className="text-xl font-black text-gray-900 mt-0.5">RX-{selectedRx.id}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRx(null)}
                className="text-gray-400 hover:text-gray-700 p-2 rounded-full hover:bg-gray-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-5 max-h-[60vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-4 p-4 bg-gray-50 rounded-2xl border border-gray-100 text-sm">
                <div>
                  <p className="text-[11px] font-bold text-gray-400 uppercase">Patient Name</p>
                  <p className="font-bold text-gray-900 mt-0.5">
                    {selectedRx.patientName || selectedRx.patient_name || 'Unknown Patient'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-bold text-gray-400 uppercase">Prescriber</p>
                  <p className="font-bold text-gray-900 mt-0.5">
                    {selectedRx.prescriberName || selectedRx.prescriber_name || 'System / Unassigned'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-bold text-gray-400 uppercase">Facility</p>
                  <p className="font-medium text-gray-800 mt-0.5">
                    {selectedRx.facility || 'Internal Clinic'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-bold text-gray-400 uppercase">Status</p>
                  <p className="font-bold text-[#0554F4] mt-0.5">
                    {(selectedRx.status || 'PENDING_VERIFICATION').replace(/_/g, ' ')}
                  </p>
                </div>
              </div>

              <div>
                <h4 className="text-sm font-bold text-gray-900 mb-3">Prescribed Medications</h4>
                <div className="space-y-2.5">
                  {selectedRx.items && selectedRx.items.length > 0 ? (
                    selectedRx.items.map((item, idx) => (
                      <div
                        key={idx}
                        className="p-4 rounded-2xl border border-gray-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div>
                          <p className="font-bold text-gray-900">{item.medicineName || 'Medicine'}</p>
                          <p className="text-xs text-gray-500 mt-0.5 italic">
                            {item.directions || 'As directed by clinician'}
                          </p>
                        </div>
                        <span className="px-3 py-1 bg-blue-50 text-[#0554F4] rounded-xl text-xs font-bold border border-blue-200 self-start sm:self-center">
                          Qty: {item.prescribedQuantity}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="p-6 text-center bg-gray-50 rounded-2xl text-gray-400 text-xs">
                      No medication items attached to this prescription.
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-gray-100 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setSelectedRx(null)}
                className="px-5 py-2.5 text-sm font-bold text-gray-600 hover:bg-gray-100 rounded-xl"
              >
                Close
              </button>
              {(selectedRx.status || '').toUpperCase() !== 'DISPENSED' && (
                <button
                  type="button"
                  onClick={() => handleSendToPos(selectedRx.id)}
                  className="px-6 py-2.5 bg-[#62C02A] hover:bg-[#57ad25] text-white text-sm font-bold rounded-xl shadow-md"
                >
                  Send to POS &amp; Pay &rarr;
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* EDIT MODAL */}
      {editingRx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden p-6 sm:p-8 space-y-5">
            <div className="flex justify-between items-center pb-3 border-b border-gray-100">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-amber-600">
                  Edit Record
                </span>
                <h3 className="text-xl font-black text-gray-900 mt-0.5">Edit RX-{editingRx.id}</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingRx(null)}
                className="text-gray-400 hover:text-gray-700 p-2 rounded-full hover:bg-gray-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                  Patient Name *
                </label>
                <input
                  required
                  type="text"
                  value={editForm.patientName}
                  onChange={(e) => setEditForm({ ...editForm, patientName: e.target.value })}
                  className="w-full border border-gray-200 rounded-xl p-3 text-sm font-medium text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                  Prescriber Name *
                </label>
                <input
                  required
                  type="text"
                  value={editForm.prescriberName}
                  onChange={(e) => setEditForm({ ...editForm, prescriberName: e.target.value })}
                  className="w-full border border-gray-200 rounded-xl p-3 text-sm font-medium text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                  Facility *
                </label>
                <input
                  required
                  type="text"
                  value={editForm.facility}
                  onChange={(e) => setEditForm({ ...editForm, facility: e.target.value })}
                  className="w-full border border-gray-200 rounded-xl p-3 text-sm font-medium text-gray-900 outline-none focus:ring-2 focus:ring-[#0554F4]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                  Status *
                </label>
                <select
                  value={editForm.status}
                  onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                  className="w-full border border-gray-200 rounded-xl p-3 text-sm font-bold text-gray-900 bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
                >
                  <option value="PENDING_VERIFICATION">PENDING VERIFICATION</option>
                  <option value="VERIFIED">VERIFIED</option>
                  <option value="DISPENSED">DISPENSED</option>
                </select>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setEditingRx(null)}
                  className="px-5 py-2.5 text-sm font-bold text-gray-600 hover:bg-gray-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-6 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white text-sm font-bold rounded-xl shadow-md disabled:opacity-50"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}