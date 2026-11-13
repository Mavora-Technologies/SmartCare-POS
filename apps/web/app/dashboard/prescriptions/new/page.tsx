'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

interface Patient {
  id: number;
  name?: string;
  fullName?: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
}

interface Medicine {
  id: number;
  medicineName?: string;
  name?: string;
}

interface Prescriber {
  id: number;
  name: string;
  license_number?: string;
  facility?: string;
}

interface Facility {
  id: number;
  name: string;
}

export default function NewPrescriptionPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  
  const [patients, setPatients] = useState<Patient[]>([]);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [prescribers, setPrescribers] = useState<Prescriber[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [isNewPatient, setIsNewPatient] = useState(false);

  const [formData, setFormData] = useState({
    patientId: '',
    patientName: '',
    prescriberName: '',
    facility: '',
    medicineId: '',
    prescribedQuantity: '',
    directions: ''
  });

  const getHeaders = () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') || localStorage.getItem('token') : null;
    const user = typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('smartcare_user') || '{}') : {};
    return {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      'x-tenant-id': String(user.tenantId || '1'),
      'x-branch-id': String(user.branchId || '1')
    };
  };

  useEffect(() => {
    const fetchSystemData = async () => {
      try {
        const [patRes, medRes, presRes, facRes] = await Promise.all([
          fetch(`${API_URL}/api/patients`, { headers: getHeaders() }).catch(() => null),
          fetch(`${API_URL}/api/medicines`, { headers: getHeaders() }).catch(() => null),
          fetch(`${API_URL}/api/prescribers`, { headers: getHeaders() }).catch(() => null),
          fetch(`${API_URL}/api/facilities`, { headers: getHeaders() }).catch(() => null),
        ]);

        if (patRes && patRes.ok) {
          const patData = await patRes.json();
          setPatients(Array.isArray(patData) ? patData : patData.data || []);
        }

        if (medRes && medRes.ok) {
          const medData = await medRes.json();
          setMedicines(Array.isArray(medData) ? medData : medData.data || []);
        }

        if (presRes && presRes.ok) {
          const presData = await presRes.json();
          setPrescribers(Array.isArray(presData) ? presData : presData.data || []);
        }

        if (facRes && facRes.ok) {
          const facData = await facRes.json();
          setFacilities(Array.isArray(facData) ? facData : facData.data || []);
        }
      } catch (err) {
        console.warn('Fetch failed. Backend might be unreachable.');
      }
    };
    fetchSystemData();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const payload = {
      patientId: isNewPatient ? null : parseInt(formData.patientId),
      patientName: formData.patientName,
      isNewPatient,
      prescriberName: formData.prescriberName,
      facility: formData.facility,
      items: [
        {
          medicineId: parseInt(formData.medicineId),
          prescribedQuantity: parseInt(formData.prescribedQuantity),
          directions: formData.directions
        }
      ]
    };

    try {
      const response = await fetch(`${API_URL}/api/prescriptions`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const text = await response.text();
        let errorMessage = 'Failed to capture prescription';
        try {
          const errObj = JSON.parse(text);
          errorMessage = errObj.error || errorMessage;
        } catch {
          errorMessage = `Server returned an error (${response.status}).`;
        }
        throw new Error(errorMessage);
      }
      
      router.push('/dashboard/prescriptions');
      router.refresh();
    } catch (error: any) {
      alert(`Error: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    if (name === 'patientSelect') {
      if (value === 'NEW') {
        setIsNewPatient(true);
        setFormData({ ...formData, patientName: '', patientId: '' });
      } else {
        setIsNewPatient(false);
        const selected = patients.find(p => String(p.id) === value);
        if (selected) {
          const resolvedName = selected.name || selected.fullName || `${selected.firstName || ''} ${selected.lastName || ''}`.trim() || 'Patient';
          setFormData({ ...formData, patientId: String(selected.id), patientName: resolvedName });
        }
      }
    } else if (name === 'prescriberSelect') {
      const selectedDoc = prescribers.find(doc => String(doc.id) === value);
      if (selectedDoc) {
        setFormData({
          ...formData,
          prescriberName: selectedDoc.name,
          facility: selectedDoc.facility || formData.facility
        });
      } else {
        setFormData({ ...formData, prescriberName: '' });
      }
    } else {
      setFormData({ ...formData, [name]: value });
    }
  };

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 max-w-3xl mx-auto animate-fadeIn">
      <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100">
        <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Capture Prescription</h1>
        <p className="text-sm text-gray-500 mt-1">Record patient details, prescriber credentials, and prescribed medication items.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          
          <div className="md:col-span-2">
            <div className="flex justify-between items-center mb-2">
              <label className="block text-xs font-bold text-gray-700 uppercase">Patient / Customer *</label>
              <button type="button" onClick={() => setIsNewPatient(!isNewPatient)} className="text-xs font-bold text-[#366498] hover:underline">
                {isNewPatient ? '← Pick Existing Patient' : '+ Add New Patient'}
              </button>
            </div>

            {!isNewPatient ? (
              <select name="patientSelect" onChange={handleChange} required className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-[#366498] outline-none">
                <option value="">-- Select Existing Patient or Customer --</option>
                {patients.map(p => {
                  const displayName = p.name || p.fullName || `${p.firstName || ''} ${p.lastName || ''}`.trim() || `Patient #${p.id}`;
                  return (
                    <option key={p.id} value={p.id}>
                      {displayName} {p.phone ? `(${p.phone})` : ''}
                    </option>
                  );
                })}
              </select>
            ) : (
              <div className="p-4 bg-gray-50 rounded-2xl border border-gray-200">
                <label className="block text-[11px] font-bold text-gray-500 uppercase mb-1">Full Name *</label>
                <input required type="text" name="patientName" placeholder="Enter full name" value={formData.patientName} onChange={handleChange} className="w-full border border-gray-200 rounded-xl p-3 text-sm font-medium bg-white outline-none" />
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Prescriber Name *</label>
            <select name="prescriberSelect" onChange={handleChange} required className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-[#366498] outline-none">
              <option value="">-- Select Prescriber --</option>
              {prescribers.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.name} {doc.license_number ? `(${doc.license_number})` : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Clinic / Facility *</label>
            <select name="facility" value={formData.facility} onChange={handleChange} required className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-[#366498] outline-none">
              <option value="">-- Select Clinic / Facility --</option>
              {facilities.map((fac) => (
                <option key={fac.id} value={fac.name}>
                  {fac.name}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 pt-2 border-t border-gray-100">
            <h3 className="text-sm font-black text-gray-900 mb-4">Medication Item Details</h3>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Medicine Name *</label>
            <select required name="medicineId" value={formData.medicineId} onChange={handleChange} className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-[#366498] outline-none">
              <option value="">-- Select Medicine from Inventory --</option>
              {medicines.map((med) => (
                <option key={med.id} value={med.id}>{med.medicineName || med.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Prescribed Quantity *</label>
            <input required type="number" min="1" name="prescribedQuantity" value={formData.prescribedQuantity} onChange={handleChange} className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium focus:ring-2 focus:ring-[#366498] outline-none" />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Directions & Dosage Instructions *</label>
            <textarea required rows={2} name="directions" placeholder="e.g. Take 1 capsule 3 times daily" value={formData.directions} onChange={handleChange} className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium focus:ring-2 focus:ring-[#366498] outline-none" />
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
          <button type="button" onClick={() => router.push('/dashboard/prescriptions')} className="px-6 py-3 text-sm font-bold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors">Cancel</button>
          <button type="submit" disabled={loading} className="px-8 py-3 text-sm font-bold text-white bg-[#366498] hover:bg-[#23456b] rounded-xl shadow-md transition-all disabled:opacity-50">
            {loading ? 'Saving...' : 'Save Prescription'}
          </button>
        </div>
      </form>
    </div>
  );
}