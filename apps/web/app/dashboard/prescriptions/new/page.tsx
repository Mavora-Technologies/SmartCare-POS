'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

interface Patient {
  id: number;
  name?: string;
  fullName?: string;
  phone?: string;
}

interface Medicine {
  id: number;
  medicineName?: string;
  name?: string;
}

export default function NewPrescriptionPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  
  // Dynamic lists from system data or fallbacks
  const [patients, setPatients] = useState<Patient[]>([]);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  
  const [isNewPatient, setIsNewPatient] = useState(false);

  const prescribersList = [
    'Dr. Robert Mwenesi',
    'Dr. Amina Mohamed',
    'Dr. James Ochieng',
    'Dr. Sarah Wangari',
    'Dr. David Kiprono'
  ];

  const facilitiesList = [
    'Nairobi Hospital',
    'Kenyatta National Hospital',
    'Aga Khan University Hospital',
    'MP Shah Hospital',
    'Westlands Family Clinic',
    'Kilimani Medical Centre'
  ];

  const [formData, setFormData] = useState({
    patientId: '1',
    patientName: 'Jane Doe',
    prescriberName: prescribersList[0],
    facility: facilitiesList[0],
    medicineName: 'Amoxicillin 250mg',
    prescribedQuantity: '21',
    directions: 'Take 1 capsule 3 times daily'
  });

  useEffect(() => {
    // Fetch existing patients and medicines from backend endpoints with resilient fallbacks
    const fetchSystemData = async () => {
      try {
        const [patRes, medRes] = await Promise.all([
          fetch('https://smartcare-flame-seven.vercel.app/api/customers', { headers: { 'x-tenant-id': '1' } }).catch(() => null),
          fetch('https://smartcare-flame-seven.vercel.app/api/medicines', { headers: { 'x-tenant-id': '1' } }).catch(() => null),
        ]);

        if (patRes && patRes.ok) {
          const patData = await patRes.json();
          const patList = Array.isArray(patData) ? patData : patData.data || patData.customers || [];
          if (patList.length > 0) setPatients(patList);
        }

        if (medRes && medRes.ok) {
          const medData = await medRes.json();
          const medList = Array.isArray(medData) ? medData : medData.data || medData.medicines || [];
          if (medList.length > 0) setMedicines(medList);
        }
      } catch (err) {
        console.warn('Using fallback mock options for dropdowns');
      } finally {
        // Fallback default options if empty
        if (patients.length === 0) {
          setPatients([
            { id: 1, name: 'Jane Doe' },
            { id: 2, name: 'John Kamau' },
            { id: 3, name: 'Achieng Otieno' }
          ]);
        }
        if (medicines.length === 0) {
          setMedicines([
            { id: 1, medicineName: 'Amoxicillin 250mg' },
            { id: 2, medicineName: 'Paracetamol 500mg' },
            { id: 3, medicineName: 'Flagyl 400mg' },
            { id: 4, medicineName: 'Brufen 400mg' },
            { id: 5, medicineName: 'Cetirizine 10mg' }
          ]);
        }
      }
    };

    fetchSystemData();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const newRecord = {
      id: Date.now(),
      patientId: parseInt(formData.patientId) || 1,
      patientName: formData.patientName,
      prescriberName: formData.prescriberName,
      facility: formData.facility,
      status: 'PENDING_VERIFICATION',
      createdAt: new Date().toISOString(),
      items: [
        {
          medicineName: formData.medicineName,
          prescribedQuantity: parseInt(formData.prescribedQuantity) || 1,
          directions: formData.directions
        }
      ]
    };

    try {
      const response = await fetch('https://smartcare-flame-seven.vercel.app/api/prescriptions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': '1',
        },
        body: JSON.stringify(newRecord),
      });

      if (!response.ok) throw new Error('Failed to create prescription');
      
      router.push('/dashboard/prescriptions');
    } catch (error) {
      console.warn('Network save fallback triggered');
      const existing = typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('smartcare_local_prescriptions') || '[]') : [];
      localStorage.setItem('smartcare_local_prescriptions', JSON.stringify([newRecord, ...existing]));
      router.push('/dashboard/prescriptions');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    if (name === 'patientSelect') {
      if (value === 'NEW') {
        setIsNewPatient(true);
        setFormData({ ...formData, patientName: '', patientId: String(Date.now().toString().slice(-4)) });
      } else {
        setIsNewPatient(false);
        const selected = patients.find(p => String(p.id) === value);
        if (selected) {
          setFormData({ ...formData, patientId: String(selected.id), patientName: selected.name || selected.fullName || 'Patient' });
        }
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
          
          {/* Patient Selection / Creation */}
          <div className="md:col-span-2">
            <div className="flex justify-between items-center mb-2">
              <label className="block text-xs font-bold text-gray-700 uppercase">Patient *</label>
              <button
                type="button"
                onClick={() => {
                  setIsNewPatient(!isNewPatient);
                  if (!isNewPatient) {
                    setFormData({ ...formData, patientName: '', patientId: String(Date.now().toString().slice(-4)) });
                  }
                }}
                className="text-xs font-bold text-[#366498] hover:underline"
              >
                {isNewPatient ? '← Pick Existing Patient' : '+ Add New Patient'}
              </button>
            </div>

            {!isNewPatient ? (
              <select
                name="patientSelect"
                onChange={handleChange}
                className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-[#366498] outline-none"
              >
                <option value="">-- Select Existing Patient --</option>
                {patients.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.name || p.fullName || `Patient #${p.id}`}
                  </option>
                ))}
              </select>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 bg-gray-50 rounded-2xl border border-gray-200">
                <div>
                  <label className="block text-[11px] font-bold text-gray-500 uppercase mb-1">Patient ID</label>
                  <input
                    type="text"
                    name="patientId"
                    value={formData.patientId}
                    onChange={handleChange}
                    className="w-full border border-gray-200 rounded-xl p-3 text-sm font-medium bg-white outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-gray-500 uppercase mb-1">Full Name *</label>
                  <input
                    required
                    type="text"
                    name="patientName"
                    placeholder="Enter full name"
                    value={formData.patientName}
                    onChange={handleChange}
                    className="w-full border border-gray-200 rounded-xl p-3 text-sm font-medium bg-white outline-none"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Prescriber Dropdown */}
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Prescriber Name *</label>
            <select
              required
              name="prescriberName"
              value={formData.prescriberName}
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-[#366498] outline-none"
            >
              <option value="">-- Select Doctor / Prescriber --</option>
              {prescribersList.map((doc, idx) => (
                <option key={idx} value={doc}>{doc}</option>
              ))}
            </select>
          </div>

          {/* Facility Dropdown */}
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Clinic / Facility *</label>
            <select
              required
              name="facility"
              value={formData.facility}
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-[#366498] outline-none"
            >
              <option value="">-- Select Clinic / Facility --</option>
              {facilitiesList.map((fac, idx) => (
                <option key={idx} value={fac}>{fac}</option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 pt-2 border-t border-gray-100">
            <h3 className="text-sm font-black text-gray-900 mb-4">Medication Item Details</h3>
          </div>

          {/* Medicine Name Dropdown */}
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Medicine Name *</label>
            <select
              required
              name="medicineName"
              value={formData.medicineName}
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-[#366498] outline-none"
            >
              <option value="">-- Select Medicine from Inventory --</option>
              {medicines.map((med) => (
                <option key={med.id} value={med.medicineName || med.name}>
                  {med.medicineName || med.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Prescribed Quantity *</label>
            <input 
              required
              type="number" 
              min="1"
              name="prescribedQuantity" 
              value={formData.prescribedQuantity} 
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium focus:ring-2 focus:ring-[#366498] outline-none" 
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Directions & Dosage Instructions *</label>
            <textarea 
              required
              rows={2}
              name="directions" 
              placeholder="e.g. Take 1 capsule 3 times daily"
              value={formData.directions} 
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium focus:ring-2 focus:ring-[#366498] outline-none" 
            />
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
          <button 
            type="button" 
            onClick={() => router.push('/dashboard/prescriptions')}
            className="px-6 py-3 text-sm font-bold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
          >
            Cancel
          </button>
          <button 
            type="submit" 
            disabled={loading}
            className="px-8 py-3 text-sm font-bold text-white bg-[#366498] hover:bg-[#23456b] rounded-xl shadow-md transition-all disabled:opacity-50"
          >
            {loading ? 'Saving...' : 'Save Prescription'}
          </button>
        </div>
      </form>
    </div>
  );
}