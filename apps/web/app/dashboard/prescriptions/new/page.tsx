'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function NewPrescriptionPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    patientId: '1',
    patientName: 'Jane Doe',
    prescriberName: '',
    facility: '',
    medicineName: 'Amoxicillin 250mg',
    prescribedQuantity: '21',
    directions: 'Take 1 capsule 3 times daily'
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    const newRecord = {
      id: Date.now(),
      patientId: parseInt(formData.patientId),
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

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 max-w-3xl mx-auto animate-fadeIn">
      <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100">
        <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Capture Prescription</h1>
        <p className="text-sm text-gray-500 mt-1">Record patient details, prescriber credentials, and prescribed medication items.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Patient ID *</label>
            <input 
              required 
              type="number" 
              name="patientId" 
              value={formData.patientId} 
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium focus:ring-2 focus:ring-[#366498] outline-none bg-gray-50/50" 
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Patient Name *</label>
            <input 
              required 
              type="text" 
              name="patientName" 
              placeholder="e.g. Jane Doe"
              value={formData.patientName} 
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium focus:ring-2 focus:ring-[#366498] outline-none" 
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Prescriber Name *</label>
            <input 
              required
              type="text" 
              name="prescriberName" 
              placeholder="e.g. Dr. Robert Mwenesi"
              value={formData.prescriberName} 
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium focus:ring-2 focus:ring-[#366498] outline-none" 
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Clinic / Facility</label>
            <input 
              type="text" 
              name="facility" 
              placeholder="e.g. Nairobi Hospital"
              value={formData.facility} 
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium focus:ring-2 focus:ring-[#366498] outline-none" 
            />
          </div>

          <div className="md:col-span-2 pt-2 border-t border-gray-100">
            <h3 className="text-sm font-black text-gray-900 mb-4">Medication Item Details</h3>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Medicine Name *</label>
            <input 
              required
              type="text" 
              name="medicineName" 
              value={formData.medicineName} 
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium focus:ring-2 focus:ring-[#366498] outline-none" 
            />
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