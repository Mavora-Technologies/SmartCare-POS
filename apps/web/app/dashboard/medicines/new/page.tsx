'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

interface MedicineFormData {
  medicineName: string;
  genericName: string;
  category: string;
  sku: string;
  price: string;
  imageUrl: string;
}

export default function NewMedicinePage() {
  const router = useRouter();
  
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  
  const [formData, setFormData] = useState<MedicineFormData>({
    medicineName: '',
    genericName: '',
    category: '',
    sku: '',
    price: '',
    imageUrl: '',
  });

  // Automatically update the image path whenever the product name changes
  useEffect(() => {
    if (formData.medicineName) {
      const autoPath = `/${formData.medicineName.trim()}.jpg`;
      setFormData(prev => ({ ...prev, imageUrl: autoPath }));
    }
  }, [formData.medicineName]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');

    try {
      const response = await fetch(`https://smartcare-flame-seven.vercel.app/api/medicines`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': '1'
        },
        body: JSON.stringify({
          ...formData,
          price: parseFloat(formData.price) || 0,
          status: 'ACTIVE'
        })
      });

      if (!response.ok) {
        const resData = await response.json().catch(() => ({}));
        throw new Error(resData.message || resData.error || 'Failed to add medicine');
      }

      router.push('/dashboard/medicines');
      router.refresh();
    } catch (err: any) {
      setError(err.message);
      setSaving(false);
    }
  };

  const getPlaceholderImage = (name: string) => `https://ui-avatars.com/api/?name=${encodeURIComponent(name || 'Medicine')}&background=e0e7ff&color=4f46e5&size=200`;

  const previewSrc = formData.imageUrl 
    ? formData.imageUrl 
    : formData.medicineName 
      ? `/${encodeURIComponent(formData.medicineName)}.jpg` 
      : getPlaceholderImage('Medicine');

  return (
    <div className="p-6 max-w-3xl mx-auto mt-10 bg-white rounded-2xl shadow-sm border border-gray-100">
      <div className="flex items-center justify-between mb-8 border-b border-gray-100 pb-4">
        <h1 className="text-2xl font-black text-gray-900">Add New Medicine</h1>
      </div>

      {error && (
        <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm font-medium flex items-center gap-2">
          <span>⚠️</span> {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="flex flex-col sm:flex-row items-center gap-6 p-5 bg-gray-50 rounded-xl border border-gray-200 border-dashed">
          <img 
            src={previewSrc} 
            alt="Medicine Preview" 
            className="w-24 h-24 rounded-lg object-contain bg-white border border-gray-200 shadow-sm"
            onError={(e) => {
              const target = e.target as HTMLImageElement;
              if (!target.src.includes('ui-avatars.com')) {
                target.src = getPlaceholderImage(formData.medicineName);
              }
            }}
          />
          <div className="flex-1 w-full space-y-2">
            <label className="block text-sm font-bold text-gray-700">Auto-Linked Image Asset</label>
            <p className="text-xs text-gray-500">The system automatically maps this to your public folder using the product name.</p>
            <input 
              type="text" 
              name="imageUrl"
              value={formData.imageUrl}
              onChange={handleChange}
              readOnly
              className="w-full px-4 py-2.5 bg-gray-100 border border-gray-200 rounded-lg text-sm font-mono text-gray-600 outline-none cursor-not-allowed"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="md:col-span-2">
            <label className="block text-sm font-bold text-gray-700 mb-1.5">Product Name</label>
            <input 
              type="text" 
              name="medicineName"
              value={formData.medicineName}
              onChange={handleChange}
              required
              placeholder="e.g. Panadol Advance"
              className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#366498] focus:border-[#366498] outline-none transition-all shadow-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-gray-700 mb-1.5">Generic Name</label>
            <input 
              type="text" 
              name="genericName"
              value={formData.genericName}
              onChange={handleChange}
              placeholder="e.g. Paracetamol"
              className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#366498] focus:border-[#366498] outline-none transition-all shadow-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-gray-700 mb-1.5">Category</label>
            <select 
              name="category"
              value={formData.category}
              onChange={handleChange}
              required
              className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#366498] focus:border-[#366498] outline-none transition-all shadow-sm appearance-none"
            >
              <option value="">Select Category</option>
              <option value="Analgesics">Analgesics</option>
              <option value="Antibiotics">Antibiotics</option>
              <option value="Antimalarial">Antimalarial</option>
              <option value="Antihistamines">Antihistamines</option>
              <option value="Antidiabetic">Antidiabetic</option>
              <option value="Gastrointestinal">Gastrointestinal</option>
              <option value="Vitamins & Supplements">Vitamins & Supplements</option>
              <option value="Cardiovascular">Cardiovascular</option>
              <option value="Dermatological">Dermatological</option>
              <option value="Uncategorized">Other / Uncategorized</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-bold text-gray-700 mb-1.5">SKU (Stock Keeping Unit)</label>
            <input 
              type="text" 
              name="sku"
              value={formData.sku}
              onChange={handleChange}
              placeholder="e.g. PAN-001"
              className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#366498] focus:border-[#366498] outline-none transition-all shadow-sm font-mono"
            />
          </div>

          <div>
            <label className="block text-sm font-bold text-gray-700 mb-1.5">Selling Price (KES)</label>
            <input 
              type="number" 
              name="price"
              min="0"
              step="0.01"
              value={formData.price}
              onChange={handleChange}
              required
              placeholder="0.00"
              className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-bold text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#366498] focus:border-[#366498] outline-none transition-all shadow-sm"
            />
          </div>
        </div>

        <div className="flex justify-end gap-3 mt-8 pt-6 border-t border-gray-100">
          <Link 
            href="/dashboard/medicines"
            className="px-6 py-2.5 rounded-xl border border-gray-200 text-gray-700 font-bold hover:bg-gray-100 transition-colors inline-block"
          >
            Cancel
          </Link>
          <button 
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 rounded-xl bg-[#62C02A] text-white font-bold hover:bg-[#57ad25] transition-all shadow-md disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {saving ? 'Saving...' : 'Add Medicine'}
          </button>
        </div>
      </form>
    </div>
  );
}