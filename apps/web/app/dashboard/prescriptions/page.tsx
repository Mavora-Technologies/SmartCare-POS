'use client';

import { useEffect, useState, JSX } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, Pencil, Trash2 } from 'lucide-react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

interface PrescriptionItem {
  medicineName: string;
  prescribedQuantity: number;
  directions: string;
}

interface Prescription {
  id: number;
  patientId?: number;
  patient_id?: number;
  patientName?: string;
  patient_name?: string;
  prescriberName?: string;
  prescriber_name?: string;
  facility: string;
  status: string;
  createdAt?: string;
  created_at?: string;
  items?: PrescriptionItem[];
}

export default function PrescriptionsPage(): JSX.Element {
  const router = useRouter();
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<string>('all');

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
  const [savingEdit, setSavingEdit] = useState(false);

  const [processingId, setProcessingId] = useState<number | null>(null);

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

  const fetchPrescriptions = async () => {
    try {
      setLoading(true);
      const response = await fetch(`${API_URL}/api/prescriptions`, {
        headers: getAuthHeaders(),
      });

      if (!response.ok) {
        throw new Error('Failed to fetch prescriptions.');
      }

      const data = await response.json();
      const actualList = Array.isArray(data) ? data : data.data || data.prescriptions || [];
      setPrescriptions(actualList);
    } catch (error) {
      console.error('Prescriptions fetch failed:', error);
      setPrescriptions([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPrescriptions();
  }, []);

  const handleSendToPos = (id: number) => {
    setSelectedRx(null);
    router.push(`/dashboard/pos?rxId=${id}`);
  };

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
      await fetchPrescriptions();
    } catch (err: any) {
      alert(err.message || 'Failed to save changes.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDelete = async (rx: Prescription) => {
    const patient = rx.patientName || rx.patient_name || `RX #${rx.id}`;
    if (!window.confirm(`Delete Prescription #${rx.id} for ${patient}? This cannot be undone.`)) {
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
      await fetchPrescriptions();
    } catch (err: any) {
      alert(err.message || 'Could not delete prescription.');
    } finally {
      setProcessingId(null);
    }
  };

  const safePrescriptions = Array.isArray(prescriptions) ? prescriptions : [];

  const filteredPrescriptions = safePrescriptions.filter((rx) => {
    const st = (rx.status || '').toUpperCase();
    if (activeTab === 'pending') return st === 'PENDING_VERIFICATION' || st === 'PENDING';
    if (activeTab === 'verified') return st === 'VERIFIED';
    if (activeTab === 'dispensed') return st === 'DISPENSED';
    return true;
  });

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 sm:space-y-8 bg-gray-50 min-h-screen">
      {/* Header Section */}
      <div className="bg-white p-6 sm:p-8 lg:p-10 rounded-3xl shadow-sm border border-gray-100 w-full flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">
            Prescription Management
          </h1>
          <p className="text-sm sm:text-base text-gray-500 mt-1.5">
            View, edit, delete, and send active clinical prescriptions directly to the POS terminal for payment and dispensing.
          </p>
        </div>
        <Link
          href="/dashboard/prescriptions/new"
          className="w-full md:w-auto px-6 py-3.5 bg-[#366498] hover:bg-[#23456b] text-white text-sm sm:text-base font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-2 flex-shrink-0"
        >
          <span>+</span> Register New Prescription
        </Link>
      </div>

      {/* Tabs */}
      <div className="flex overflow-x-auto custom-scrollbar gap-2 pb-2 w-full">
        {['all', 'pending', 'verified', 'dispensed'].map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-6 py-2.5 rounded-full text-sm font-bold capitalize whitespace-nowrap transition-all shadow-sm ${
              activeTab === tab
                ? 'bg-[#366498] text-white shadow-md'
                : 'bg-white text-gray-600 hover:bg-gray-50 border border-gray-200'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Prescriptions Table Container */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        {loading ? (
          <div className="p-16 text-center text-gray-400 font-bold animate-pulse">
            Loading prescription records...
          </div>
        ) : filteredPrescriptions.length === 0 ? (
          <div className="p-12 sm:p-20 text-center flex flex-col items-center justify-center">
            <span className="text-5xl opacity-50 mb-4">📋</span>
            <h3 className="text-xl font-bold text-gray-900">No prescriptions found</h3>
            <p className="text-sm text-gray-500 mt-2">
              There are no authentic records matching this filter for your branch.
            </p>
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[920px]">
              <thead>
                <tr className="bg-gray-50/80 border-b border-gray-100">
                  <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">
                    Date &amp; Time
                  </th>
                  <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">
                    Patient Name
                  </th>
                  <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">
                    Prescriber
                  </th>
                  <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">
                    Facility
                  </th>
                  <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-sm">
                {filteredPrescriptions.map((rx) => {
                  const date = rx.createdAt || rx.created_at;
                  const patientName =
                    rx.patientName ||
                    rx.patient_name ||
                    `Patient #${rx.patientId || rx.patient_id || 'Unknown'}`;
                  const prescriber = rx.prescriberName || rx.prescriber_name || 'System / Unassigned';
                  const upperStatus = (rx.status || 'PENDING').toUpperCase();
                  const isDispensed = upperStatus === 'DISPENSED';

                  let badgeClass = 'bg-yellow-50 text-yellow-800 border border-yellow-200';
                  if (isDispensed) {
                    badgeClass = 'bg-emerald-50 text-emerald-700 border border-emerald-200';
                  } else if (upperStatus === 'VERIFIED') {
                    badgeClass = 'bg-blue-50 text-blue-700 border border-blue-200';
                  }

                  return (
                    <tr key={rx.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-6 py-4 text-gray-600 font-medium whitespace-nowrap">
                        {date
                          ? new Date(date).toLocaleString([], {
                              dateStyle: 'short',
                              timeStyle: 'short',
                            })
                          : 'Unknown Date'}
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-bold text-gray-900">{patientName}</p>
                        <p className="text-xs text-gray-400 font-mono">
                          RX #{rx.id} &bull; ID: {rx.patientId || rx.patient_id || 'N/A'}
                        </p>
                      </td>
                      <td className="px-6 py-4 font-semibold text-gray-800">{prescriber}</td>
                      <td className="px-6 py-4 text-gray-600">{rx.facility || 'Internal Clinic'}</td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-3 py-1 text-xs font-bold rounded-full ${badgeClass}`}
                        >
                          {upperStatus.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedRx(rx)}
                            className="px-3 py-1.5 bg-white text-[#366498] hover:bg-[#366498] hover:text-white border border-[#366498]/30 rounded-xl text-xs font-bold transition-all inline-flex items-center gap-1"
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
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* VIEW MODAL */}
      {selectedRx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden p-6 sm:p-8 space-y-6">
            <div className="flex justify-between items-center pb-4 border-b border-gray-100">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-[#366498]">
                  Prescription Details
                </span>
                <h3 className="text-xl font-black text-gray-900 mt-0.5">
                  Prescription #{selectedRx.id}
                </h3>
              </div>
              <button
                onClick={() => setSelectedRx(null)}
                className="text-gray-400 hover:text-gray-700 p-2 rounded-full hover:bg-gray-100 font-bold"
              >
                ✕
              </button>
            </div>

            <div className="space-y-6 max-h-[60vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-4 p-4 bg-gray-50 rounded-2xl border border-gray-100 text-sm">
                <div>
                  <p className="text-xs font-bold text-gray-400 uppercase">Patient Name</p>
                  <p className="font-bold text-gray-900 mt-0.5">
                    {selectedRx.patientName || selectedRx.patient_name || 'Unknown Patient'}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-bold text-gray-400 uppercase">Prescribing Doctor</p>
                  <p className="font-bold text-gray-900 mt-0.5">
                    {selectedRx.prescriberName || selectedRx.prescriber_name || 'System Default'}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-bold text-gray-400 uppercase">Health Facility</p>
                  <p className="font-medium text-gray-800 mt-0.5">
                    {selectedRx.facility || 'Internal Clinic'}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-bold text-gray-400 uppercase">Current Status</p>
                  <p className="font-bold text-[#366498] mt-0.5">
                    {(selectedRx.status || 'PENDING').replace(/_/g, ' ')}
                  </p>
                </div>
              </div>

              <div>
                <h4 className="text-sm font-bold text-gray-900 mb-3">
                  Prescribed Medications &amp; Quantity Controls
                </h4>
                <div className="space-y-3">
                  {selectedRx.items && selectedRx.items.length > 0 ? (
                    selectedRx.items.map((item, index) => (
                      <div
                        key={index}
                        className="p-4 rounded-2xl border border-gray-200/80 bg-white shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <p className="font-bold text-gray-900 text-base">{item.medicineName}</p>
                          <p className="text-xs text-gray-500 mt-1 italic">
                            Instructions: {item.directions || 'As directed'}
                          </p>
                        </div>
                        <span className="px-3 py-1.5 bg-blue-50 text-blue-700 rounded-xl text-xs font-bold self-start sm:self-center border border-blue-200">
                          Qty: {item.prescribedQuantity}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div className="p-6 text-center bg-gray-50 rounded-2xl text-gray-500 text-sm italic border border-gray-100">
                      No medication items found attached to this prescription.
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-gray-100 flex flex-wrap justify-end gap-3">
              <button
                type="button"
                onClick={() => setSelectedRx(null)}
                className="px-5 py-3 text-sm font-bold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
              >
                Close
              </button>
              {(selectedRx.status || '').toUpperCase() !== 'DISPENSED' && (
                <button
                  type="button"
                  onClick={() => handleSendToPos(selectedRx.id)}
                  className="px-6 py-3 bg-[#62C02A] hover:bg-[#57ad25] text-white text-sm font-bold rounded-xl shadow-md transition-all"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden p-6 sm:p-8 space-y-5">
            <div className="flex justify-between items-center pb-3 border-b border-gray-100">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-amber-600">
                  Edit Record
                </span>
                <h3 className="text-xl font-black text-gray-900 mt-0.5">
                  Edit Prescription #{editingRx.id}
                </h3>
              </div>
              <button
                onClick={() => setEditingRx(null)}
                className="text-gray-400 hover:text-gray-700 p-2 rounded-full hover:bg-gray-100 font-bold"
              >
                ✕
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
                  className="w-full border border-gray-200 rounded-xl p-3 text-sm font-medium text-gray-900 outline-none focus:ring-2 focus:ring-[#366498]"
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
                  className="w-full border border-gray-200 rounded-xl p-3 text-sm font-medium text-gray-900 outline-none focus:ring-2 focus:ring-[#366498]"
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
                  className="w-full border border-gray-200 rounded-xl p-3 text-sm font-medium text-gray-900 outline-none focus:ring-2 focus:ring-[#366498]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase mb-1">
                  Status *
                </label>
                <select
                  value={editForm.status}
                  onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                  className="w-full border border-gray-200 rounded-xl p-3 text-sm font-bold text-gray-900 bg-white outline-none focus:ring-2 focus:ring-[#366498]"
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
                  className="px-6 py-2.5 bg-[#366498] hover:bg-[#23456b] text-white text-sm font-bold rounded-xl shadow-md disabled:opacity-50"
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