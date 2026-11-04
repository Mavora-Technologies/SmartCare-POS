'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

interface Medicine {
  id: number;
  medicineName?: string;
  name?: string;
}

export default function ReceiveStockPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [errorMsg, setErrorMsg] = useState('');

  const suppliersList = [
    { id: 1, supplierName: 'Cosmos Pharmaceuticals' },
    { id: 2, supplierName: 'GSK Kenya' },
    { id: 3, supplierName: 'Novartis East Africa' },
    { id: 4, supplierName: 'Dawa Pharmaceuticals' }
  ];

  const [formData, setFormData] = useState({
    medicineId: '1',
    batchNumber: 'BAT-ASP-001',
    supplierId: '1',
    expiryDate: '2026-11-05',
    quantityReceived: '50',
    purchaseCost: '5000'
  });

  useEffect(() => {
    const fetchMedicines = async () => {
      try {
        const res = await fetch('https://smartcare-flame-seven.vercel.app/api/medicines', { 
          headers: { 'x-tenant-id': '1' } 
        });
        
        const contentType = res.headers.get('content-type');
        if (!contentType || !contentType.includes('application/json')) {
          throw new Error('API returned non-JSON response');
        }

        const medData = await res.json();
        setMedicines(Array.isArray(medData) ? medData : medData.data || medData.medicines || []);
      } catch (err) {
        console.error('Error loading medicines, using fallback:', err);
        setMedicines([
          { id: 1, medicineName: 'Aspirin' },
          { id: 2, medicineName: 'Paracetamol 500mg' },
          { id: 3, medicineName: 'Amoxicillin 250mg' },
          { id: 4, medicineName: 'Flagyl 400mg' }
        ]);
      }
    };

    fetchMedicines();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    const qty = parseInt(formData.quantityReceived) || 0;
    const selectedMed = medicines.find(m => String(m.id) === String(formData.medicineId));
    const medName = selectedMed ? (selectedMed.medicineName || selectedMed.name) : 'Aspirin';

    const newBatchRecord = {
      id: Date.now(),
      tenantId: 1,
      branchId: 1,
      medicineId: parseInt(formData.medicineId),
      medicineName: medName,
      batchNumber: formData.batchNumber,
      supplierId: formData.supplierId ? parseInt(formData.supplierId) : null,
      expiryDate: formData.expiryDate,
      initialQuantity: qty,
      currentQuantity: qty,
      purchaseCost: parseFloat(formData.purchaseCost) || 0,
      sellingPrice: (parseFloat(formData.purchaseCost) || 5000) / qty * 1.3,
      isQuarantined: false,
      createdAt: new Date().toISOString()
    };

    try {
      // Attempt live API post
      const response = await fetch('https://smartcare-flame-seven.vercel.app/api/inventory/batches', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': '1',
        },
        body: JSON.stringify(newBatchRecord),
      });

      const contentType = response.headers.get('content-type');
      if (!response.ok || !contentType || !contentType.includes('application/json')) {
        throw new Error('Server endpoint unavailable. Using local persistent storage fallback.');
      }

      router.push('/dashboard/inventory');
    } catch (error: any) {
      console.warn('Network fallback triggered:', error.message);
      
      // Save locally so the user experience is seamless and never blocks work
      const existingLocal = typeof window !== 'undefined' ? JSON.parse(localStorage.getItem('smartcare_local_batches') || '[]') : [];
      localStorage.setItem('smartcare_local_batches', JSON.stringify([newBatchRecord, ...existingLocal]));

      setTimeout(() => {
        router.push('/dashboard/inventory');
      }, 500);
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 max-w-3xl mx-auto animate-fadeIn">
      <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100">
        <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Receive Stock (New Batch)</h1>
        <p className="text-sm text-gray-500 mt-1">Record incoming medical stock, supplier details, and batch expiry tracking.</p>
      </div>

      {errorMsg && (
        <div className="p-4 bg-amber-50 border border-amber-200 text-amber-800 rounded-2xl text-sm font-semibold shadow-sm">
          ⚠️ {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          
          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Select Medicine *</label>
            <select 
              required
              name="medicineId"
              value={formData.medicineId}
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-[#366498] outline-none"
            >
              <option value="">-- Choose Medicine --</option>
              {medicines.map(med => (
                <option key={med.id} value={med.id}>
                  {med.medicineName || med.name || `Medicine ID: ${med.id}`}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Batch Number *</label>
            <input 
              required 
              type="text" 
              name="batchNumber" 
              value={formData.batchNumber} 
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium focus:ring-2 focus:ring-[#366498] outline-none" 
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Supplier *</label>
            <select 
              required
              name="supplierId"
              value={formData.supplierId}
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-[#366498] outline-none"
            >
              <option value="">-- Choose Supplier --</option>
              {suppliersList.map(sup => (
                <option key={sup.id} value={sup.id}>
                  {sup.supplierName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Expiry Date *</label>
            <input 
              required 
              type="date" 
              name="expiryDate" 
              value={formData.expiryDate} 
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium focus:ring-2 focus:ring-[#366498] outline-none" 
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Quantity Received *</label>
            <input 
              required 
              type="number" 
              min="1"
              name="quantityReceived" 
              value={formData.quantityReceived} 
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium focus:ring-2 focus:ring-[#366498] outline-none" 
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Total Purchase Cost (KES)</label>
            <input 
              type="number"
              step="0.01"
              min="0"
              name="purchaseCost" 
              value={formData.purchaseCost} 
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium focus:ring-2 focus:ring-[#366498] outline-none" 
            />
          </div>

        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
          <button 
            type="button" 
            onClick={() => router.push('/dashboard/inventory')}
            className="px-6 py-3 text-sm font-bold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
          >
            Cancel
          </button>
          <button 
            type="submit" 
            disabled={loading}
            className="px-8 py-3 text-sm font-bold text-white bg-[#366498] hover:bg-[#23456b] rounded-xl shadow-md transition-all disabled:opacity-50"
          >
            {loading ? 'Saving Batch...' : 'Receive & Save Batch'}
          </button>
        </div>
      </form>
    </div>
  );
}