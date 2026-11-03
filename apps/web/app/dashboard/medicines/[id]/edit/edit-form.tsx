'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useParams } from 'next/navigation';

interface MedicineFormData {
  medicineName: string;
  genericName: string;
  category: string;
  sku: string;
  price: string;
  imageUrl: string;
}

export default function EditForm() {
  const params = useParams();
  const id = params?.id as string;
  
  const router = useRouter();
  
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [error, setError] = useState('');
  
  const [formData, setFormData] = useState<MedicineFormData>({
    medicineName: '',
    genericName: '',
    category: '',
    sku: '',
    price: '',
    imageUrl: '',
  });

  useEffect(() => {
    if (!id) return;

    const fetchMedicineDetails = async () => {
      try {
        const response = await fetch(`https://smartcare-flame-seven.vercel.app/api/medicines?status=ACTIVE`, {
          headers: { 'x-tenant-id': '1' }
        });
        
        if (!response.ok) throw new Error('Failed to fetch medicine details');
        
        const json = await response.json();
        const meds = Array.isArray(json) ? json : json.data || json.medicines || [];
        const med = meds.find((m: any) => m.id.toString() === id);

        if (med) {
          setFormData({
            medicineName: med.medicineName || med.name || med.medicine_name || '',
            genericName: med.genericName || med.generic_name || '',
            category: med.category || med.categoryName || med.category_name || '',
            sku: med.sku || '',
            price: (med.price || med.sellingPrice || med.selling_price || '').toString(),
            imageUrl: med.imageUrl || med.image_url || '',
          });
        } else {
          setError('Medicine not found in active inventory.');
        }
      } catch (err: any) {
        console.error('Fetch error:', err);
        setError('Could not load medicine details. Please check your connection.');
      } finally {
        setLoading(false);
      }
    };

    fetchMedicineDetails();
  }, [id]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingImage(true);
    setError('');

    // Cloudinary upload logic
    const uploadData = new FormData();
    uploadData.append('file', file);
    
    // Replace these with your actual Cloudinary details in production
    // e.g. uploadData.append('upload_preset', process.env.NEXT_PUBLIC_CLOUDINARY_PRESET)
    uploadData.append('upload_preset', 'smartcare_preset'); 
    const cloudName = 'your_cloud_name'; 

    try {
      const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
        method: 'POST',
        body: uploadData,
      });

      if (!response.ok) throw new Error('Image upload failed. Check Cloudinary settings.');

      const data = await response.json();
      setFormData(prev => ({ ...prev, imageUrl: data.secure_url }));
    } catch (err: any) {
      setError(err.message);
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');

    try {
      const response = await fetch(`https://smartcare-flame-seven.vercel.app/api/medicines/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': '1'
        },
        body: JSON.stringify({
          ...formData,
          price: parseFloat(formData.price) || 0
        })
      });

      if (!response.ok) {
        const resData = await response.json().catch(() => ({}));
        throw new Error(resData.message || resData.error || 'Failed to update medicine');
      }

      router.push('/dashboard/medicines');
      router.refresh();
    } catch (err: any) {
      setError(err.message);
      setSaving(false);
    }
  };

  const getPlaceholderImage = (name: string) => `https://ui-avatars.com/api/?name=${encodeURIComponent(name || 'Medicine')}&background=e0e7ff&color=4f46e5&size=200`;

  return (
    <div className="p-6 max-w-3xl mx-auto mt-10 bg-white rounded-2xl shadow-sm border border-gray-100">
      <div className="flex items-center justify-between mb-8 border-b border-gray-100 pb-4">
        <h1 className="text-2xl font-black text-gray-900">Edit Medicine</h1>
        <span className="bg-gray-100 text-gray-600 px-3 py-1 rounded-full text-xs font-bold font-mono border border-gray-200">
          ID: {id}
        </span>
      </div>

      {error && (
        <div className="mb-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm font-medium flex items-center gap-2">
          <span>⚠️</span> {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-gray-500 font-medium animate-pulse">
          Loading medicine data...
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Image Upload Section */}
          <div className="flex flex-col sm:flex-row items-center gap-6 p-5 bg-gray-50 rounded-xl border border-gray-200 border-dashed">
            <img 
              src={formData.imageUrl || `/${encodeURIComponent(formData.medicineName)}.jpg`} 
              alt="Medicine Preview" 
              className="w-24 h-24 rounded-lg object-contain bg-white border border-gray-200 shadow-sm"
              onError={(e) => {
                const target = e.target as HTMLImageElement;
                if (!target.src.includes('ui-avatars.com')) {
                  target.src = getPlaceholderImage(formData.medicineName);
                }
              }}
            />
            <div className="flex-1">
              <label className="block text-sm font-bold text-gray-700 mb-1">Product Image</label>
              <p className="text-xs text-gray-500 mb-3">Upload a high-quality image of the medicine. PNG or JPG (Max 2MB).</p>
              
              <div className="relative">
                <input 
                  type="file" 
                  accept="image/png, image/jpeg, image/webp"
                  onChange={handleImageUpload}
                  disabled={uploadingImage}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                />
                <button 
                  type="button" 
                  disabled={uploadingImage}
                  className="px-4 py-2 bg-white border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors flex items-center gap-2"
                >
                  {uploadingImage ? '⏳ Uploading to Cloudinary...' : '📸 Select New Image'}
                </button>
              </div>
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
                className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#366498] focus:border-[#366498] outline-none transition-all shadow-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1.5">Category</label>
              <select 
                name="category"
                value={formData.category}
                onChange={handleChange}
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
              disabled={saving || uploadingImage}
              className="px-6 py-2.5 rounded-xl bg-[#366498] text-white font-bold hover:bg-blue-800 transition-all shadow-md disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}