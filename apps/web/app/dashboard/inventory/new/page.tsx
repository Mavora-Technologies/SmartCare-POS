'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

interface Medicine {
  id: number;
  medicineName?: string;
  name?: string;
}

interface Supplier {
  id: number;
  supplierName?: string;
  name?: string;
}

export default function ReceiveStockPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [errorMsg, setErrorMsg] = useState('');

  const [formData, setFormData] = useState({
    medicineId: '',
    batchNumber: '',
    supplierId: '',
    expiryDate: '',
    quantityReceived: '',
    purchaseCost: ''
  });

  useEffect(() => {
    // Fetch Medicines and Suppliers concurrently
    const fetchData = async () => {
      try {
        const [medRes, supRes] = await Promise.all([
          fetch('https://smartcare-flame-seven.vercel.app/api/medicines', { headers: { 'x-tenant-id': '1' } }),
          fetch('https://smartcare-flame-seven.vercel.app/api/suppliers', { headers: { 'x-tenant-id': '1' } }).catch(() => ({ ok: false, json: () => [] }))
        ]);

        if (medRes.ok) {
          const medData = await medRes.json();
          setMedicines(Array.isArray(medData) ? medData : medData.data || medData.medicines || []);
        }

        if ('ok' in supRes && supRes.ok) {
          const supData = await supRes.json();
          setSuppliers(Array.isArray(supData) ? supData : supData.data || supData.suppliers || []);
        } else {
          // Fallback mock suppliers if endpoint isn't wired yet
          setSuppliers([
            { id: 1, supplierName: 'Cosmos Pharmaceuticals' },
            { id: 2, supplierName: 'GSK Kenya' },
            { id: 3, supplierName: 'Novartis East Africa' },
            { id: 4, supplierName: 'Dawa Pharmaceuticals' }
          ]);
        }
      } catch (err) {
        console.error('Error loading form dependencies:', err);
      }
    };

    fetchData();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    const qty = parseInt(formData.quantityReceived) || 0;

    const payload = {
      tenantId: 1,
      branchId: 1, // Default Nairobi Branch context
      medicineId: parseInt(formData.medicineId),
      batchNumber: formData.batchNumber,
      supplierId: formData.supplierId ? parseInt(formData.supplierId) : null,
      expiryDate: formData.expiryDate,
      initialQuantity: qty,
      currentQuantity: qty,
      purchaseCost: parseFloat(formData.purchaseCost) || 0,
      isQuarantined: false
    };

    try {
      const response = await fetch('https://smartcare-flame-seven.vercel.app/api/inventory/batches', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': '1',
        },
        body: JSON.stringify(payload),
      });

      const resJson = await response.json();
      if (!response.ok) throw new Error(resJson.error || 'Failed to receive stock batch');
      
      router.push('/dashboard/inventory');
    } catch (error: any) {
      console.error('Error:', error);
      setErrorMsg(error.message || 'Failed to record stock batch.');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  return (
    <div className="p-6 max-w-2xl mx-auto animate-fadeIn">
      <div className="mb-6">
        <h1 className="text-2xl font-black text-gray-900 tracking-tight">Receive Stock (New Batch)</h1>
        <p className="text-sm text-gray-500 mt-1">Record incoming medical stock, supplier details, and batch expiry tracking.</p>
      </div>

      {errorMsg && (
        <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm font-semibold">
          ⚠️ {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white p-6 sm:p-8 rounded-2xl shadow-sm border border-gray-100 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          
          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Select Medicine *</label>
            <select 
              required
              name="medicineId"
              value={formData.medicineId}
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-xl p-3 text-sm font-medium bg-white focus:ring-2 focus:ring-[#366498] outline-none"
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
              placeholder="e.g. BAT-9821"
              value={formData.batchNumber} 
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-xl p-3 text-sm font-medium focus:ring-2 focus:ring-[#366498] outline-none" 
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Supplier *</label>
            <select 
              required
              name="supplierId"
              value={formData.supplierId}
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-xl p-3 text-sm font-medium bg-white focus:ring-2 focus:ring-[#366498] outline-none"
            >
              <option value="">-- Choose Supplier --</option>
              {suppliers.map(sup => (
                <option key={sup.id} value={sup.id}>
                  {sup.supplierName || sup.name || `Supplier #${sup.id}`}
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
              className="w-full border border-gray-200 rounded-xl p-3 text-sm font-medium focus:ring-2 focus:ring-[#366498] outline-none" 
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Quantity Received *</label>
            <input 
              required 
              type="number" 
              min="1"
              name="quantityReceived" 
              placeholder="e.g. 500"
              value={formData.quantityReceived} 
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-xl p-3 text-sm font-medium focus:ring-2 focus:ring-[#366498] outline-none" 
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Total Purchase Cost (KES)</label>
            <input 
              type="number"
              step="0.01"
              min="0"
              name="purchaseCost" 
              placeholder="e.g. 50000"
              value={formData.purchaseCost} 
              onChange={handleChange}
              className="w-full border border-gray-200 rounded-xl p-3 text-sm font-medium focus:ring-2 focus:ring-[#366498] outline-none" 
            />
          </div>

        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
          <button 
            type="button" 
            onClick={() => router.push('/dashboard/inventory')}
            className="px-5 py-2.5 text-sm font-bold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors"
          >
            Cancel
          </button>
          <button 
            type="submit" 
            disabled={loading}
            className="px-6 py-2.5 text-sm font-bold text-white bg-[#366498] hover:bg-[#23456b] rounded-xl shadow-md transition-all disabled:opacity-50"
          >
            {loading ? 'Saving Batch...' : 'Receive & Save Batch'}
          </button>
        </div>
      </form>
    </div>
  );
}