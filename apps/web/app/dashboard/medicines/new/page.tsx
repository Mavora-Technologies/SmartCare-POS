'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function NewMedicinePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    medicineName: '',
    genericName: '',
    category: '',
    dosageForm: '',
    strength: '',
    manufacturer: '',
    price: '',
    sku: '',
    stockQuantity: ''
  });

  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const payload = {
        medicineName: formData.medicineName,
        genericName: formData.genericName,
        category: formData.category || 'Uncategorized',
        dosageForm: formData.dosageForm,
        strength: formData.strength,
        manufacturer: formData.manufacturer,
        price: parseFloat(formData.price) || 100,
        sku: formData.sku || `MED-${Math.floor(1000 + Math.random() * 9000)}`,
        stockQuantity: parseInt(formData.stockQuantity, 10) || 100
      };

      const response = await fetch(`${API_URL}/api/medicines`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': '1',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(errText || 'Failed to create medicine');
      }
      
      router.push('/dashboard/medicines');
      router.refresh();
    } catch (error) {
      console.error('Error:', error);
      alert('Failed to save medicine. Please check your inputs.');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="mb-6 flex justify-between items-center">
        <h1 className="text-2xl font-bold text-gray-900">Add New Medicine</h1>
        <button 
          type="button" 
          onClick={() => router.push('/dashboard/medicines')}
          className="text-sm text-blue-600 hover:underline font-medium"
        >
          &larr; Back to Catalog
        </button>
      </div>

      <form onSubmit={handleSubmit} className="bg-white p-6 rounded-lg shadow-sm border border-gray-200 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Medicine Name *</label>
            <input 
              required 
              type="text" 
              name="medicineName" 
              value={formData.medicineName} 
              onChange={handleChange}
              placeholder="e.g. Panadol Extra"
              className="w-full border border-gray-300 rounded-md p-2 text-gray-900 focus:ring-blue-500 focus:border-blue-500 outline-none" 
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Generic Name</label>
            <input 
              type="text" 
              name="genericName" 
              value={formData.genericName} 
              onChange={handleChange}
              placeholder="e.g. Paracetamol + Caffeine"
              className="w-full border border-gray-300 rounded-md p-2 text-gray-900 focus:ring-blue-500 focus:border-blue-500 outline-none" 
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
            <input 
              type="text" 
              name="category" 
              value={formData.category} 
              onChange={handleChange}
              placeholder="e.g. Analgesic"
              className="w-full border border-gray-300 rounded-md p-2 text-gray-900 focus:ring-blue-500 focus:border-blue-500 outline-none" 
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Dosage Form</label>
            <input 
              type="text" 
              name="dosageForm" 
              value={formData.dosageForm} 
              onChange={handleChange}
              placeholder="e.g. Tablet, Syrup"
              className="w-full border border-gray-300 rounded-md p-2 text-gray-900 focus:ring-blue-500 focus:border-blue-500 outline-none" 
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Strength</label>
            <input 
              type="text" 
              name="strength" 
              value={formData.strength} 
              onChange={handleChange}
              placeholder="e.g. 500mg"
              className="w-full border border-gray-300 rounded-md p-2 text-gray-900 focus:ring-blue-500 focus:border-blue-500 outline-none" 
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Manufacturer</label>
            <input 
              type="text" 
              name="manufacturer" 
              value={formData.manufacturer} 
              onChange={handleChange}
              placeholder="e.g. GSK"
              className="w-full border border-gray-300 rounded-md p-2 text-gray-900 focus:ring-blue-500 focus:border-blue-500 outline-none" 
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Unit Price (KES) *</label>
            <input 
              required
              type="number" 
              step="0.01"
              name="price" 
              value={formData.price} 
              onChange={handleChange}
              placeholder="e.g. 150.00"
              className="w-full border border-gray-300 rounded-md p-2 text-gray-900 focus:ring-blue-500 focus:border-blue-500 outline-none" 
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Initial Stock Quantity *</label>
            <input 
              required
              type="number" 
              name="stockQuantity" 
              value={formData.stockQuantity} 
              onChange={handleChange}
              placeholder="e.g. 20"
              className="w-full border border-gray-300 rounded-md p-2 text-gray-900 focus:ring-blue-500 focus:border-blue-500 outline-none" 
            />
          </div>
        </div>

        <div className="flex justify-end space-x-3 pt-4 border-t border-gray-100">
          <button 
            type="button" 
            onClick={() => router.push('/dashboard/medicines')}
            className="px-4 py-2 text-sm font-medium text-gray-700 border border-gray-300 rounded-md hover:bg-gray-50"
          >
            Cancel
          </button>
          <button 
            type="submit" 
            disabled={loading}
            className="px-6 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 shadow-sm"
          >
            {loading ? 'Saving Medicine...' : 'Save Medicine'}
          </button>
        </div>
      </form>
    </div>
  );
}