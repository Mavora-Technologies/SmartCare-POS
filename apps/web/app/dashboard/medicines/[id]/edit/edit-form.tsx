'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useParams } from 'next/navigation';
import { Package, ImagePlus, CheckCircle2, Loader2, ArrowLeft } from 'lucide-react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';
const MEDICINE_CATEGORIES = [
  'Analgesics', 'Antibiotics', 'Antimalarial', 'Antihistamines', 
  'Antidiabetic', 'Gastrointestinal', 'Vitamins & Supplements', 
  'Cardiovascular', 'Dermatological', 'Uncategorized'
];

interface MedicineFormData {
  name: string;
  genericName: string;
  category: string;
  sku: string;
  price: string;
  stock: string; // ADDED STOCK
  imageUrl: string;
}

export default function EditForm() {
  const params = useParams();
  const id = params?.id as string;
  const router = useRouter();
  
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  
  const [formData, setFormData] = useState<MedicineFormData>({
    name: '',
    genericName: '',
    category: 'Analgesics',
    sku: '',
    price: '',
    stock: '', // Initialize empty string
    imageUrl: '',
  });

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string>('');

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
    if (!id) return;

    const fetchMedicineDetails = async () => {
      try {
        const response = await fetch(`${API_URL}/api/medicines?status=ACTIVE`, { headers: getHeaders() });
        
        if (!response.ok) throw new Error('Failed to fetch medicine details');
        
        const json = await response.json();
        const meds = Array.isArray(json) ? json : json.data || json.medicines || [];
        const med = meds.find((m: any) => m.id.toString() === id);

        if (med) {
          const prodName = med.name || med.medicineName || med.medicine_name || '';
          const prodPrice = med.price ?? med.sellingPrice ?? med.selling_price ?? '';
          const prodStock = med.stock ?? med.stockQuantity ?? med.stock_quantity ?? '0'; // Fetch existing stock
          const prodImage = med.imageUrl || med.image_url || `/${prodName.replace(/\s+/g, '')}.jpg`;

          setFormData({
            name: prodName,
            genericName: med.genericName || med.generic_name || '',
            category: med.category || med.categoryName || med.category_name || 'Analgesics',
            sku: med.sku || 'N/A',
            price: prodPrice.toString(),
            stock: prodStock.toString(), // Set state
            imageUrl: prodImage,
          });
          setImagePreview(prodImage);
        } else {
          setError('Medicine not found in active inventory.');
        }
      } catch (err: any) {
        console.error('Fetch error:', err);
        setError('Could not load medicine details.');
      } finally {
        setLoading(false);
      }
    };

    fetchMedicineDetails();
  }, [id]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSelectedFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');

    try {
      const response = await fetch(`${API_URL}/api/medicines/${id}`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify({
          medicineName: formData.name,
          genericName: formData.genericName,
          category: formData.category,
          sku: formData.sku,
          price: parseFloat(formData.price) || 0,
          stock: parseInt(formData.stock) || 0, // Send parsed stock to backend
          imageUrl: formData.imageUrl || `/${formData.name.replace(/\s+/g, '')}.jpg`,
        })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to update medicine');
      }

      router.push('/dashboard/medicines');
      router.refresh();
    } catch (err: any) {
      console.warn('Update caught:', err);
      setError(err.message || 'Something went wrong while updating.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full min-h-[100dvh] bg-slate-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto space-y-6">
        
        <Link 
          href="/dashboard/medicines" 
          className="inline-flex items-center text-sm font-bold text-slate-500 hover:text-slate-900 transition-colors"
        >
          <ArrowLeft className="mr-2 h-4 w-4" /> Back to Catalog
        </Link>

        <div className="bg-white rounded-3xl shadow-xl ring-1 ring-slate-200 overflow-hidden">
          <div className="flex items-center justify-between p-6 sm:p-8 border-b border-slate-100 bg-white">
            <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900 flex items-center gap-3">
              <Package className="h-6 w-6 text-green-600" /> Edit Medicine
            </h3>
            <span className="bg-slate-100 text-slate-600 px-3 py-1 rounded-full text-xs font-bold font-mono border border-slate-200">
              ID: {id}
            </span>
          </div>

          {error && (
            <div className="mx-6 sm:mx-8 mt-6 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-2xl text-sm font-medium flex items-center gap-2">
              <span>⚠️</span> {error}
            </div>
          )}

          {loading ? (
            <div className="py-20 text-center text-slate-400 font-medium animate-pulse flex items-center justify-center gap-2">
              <Loader2 className="animate-spin h-5 w-5" /> Loading medicine details...
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-6">
              
              {/* Product Image Upload Section */}
              <div>
                <label className="block text-sm sm:text-base font-bold text-slate-700 mb-2">Product Image</label>
                <div className="flex items-center gap-4">
                  <input 
                    type="file" 
                    accept="image/*" 
                    onChange={handleFileChange} 
                    disabled={saving} 
                    className="hidden" 
                    id="image-upload-edit" 
                  />
                  <label 
                    htmlFor="image-upload-edit" 
                    className="cursor-pointer flex items-center justify-center px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl hover:bg-slate-100 transition-all text-sm font-bold text-slate-700 shadow-sm"
                  >
                    <ImagePlus className="h-5 w-5 text-slate-600 mr-2" /> Upload Image
                  </label>
                  {imagePreview && (
                    <img src={imagePreview} alt="Preview" className="h-14 w-14 object-cover rounded-xl shadow-sm border border-slate-200 bg-white" />
                  )}
                </div>
              </div>

              {/* Product Name */}
              <div>
                <label className="block text-sm sm:text-base font-bold text-slate-700 mb-2">Product Name</label>
                <input 
                  required 
                  type="text" 
                  name="name"
                  value={formData.name} 
                  onChange={handleChange} 
                  className="w-full rounded-2xl border border-slate-200 py-3.5 px-4 text-slate-900 focus:ring-2 focus:ring-green-600 focus:border-green-600 outline-none transition-all text-sm sm:text-base shadow-sm" 
                  placeholder="e.g., Amoxil" 
                />
              </div>

              {/* Generic Name */}
              <div>
                <label className="block text-sm sm:text-base font-bold text-slate-700 mb-2">Generic Name</label>
                <input 
                  type="text" 
                  name="genericName"
                  value={formData.genericName} 
                  onChange={handleChange} 
                  className="w-full rounded-2xl border border-slate-200 py-3.5 px-4 text-slate-900 focus:ring-2 focus:ring-green-600 focus:border-green-600 outline-none transition-all text-sm sm:text-base shadow-sm" 
                  placeholder="e.g., Amoxicillin" 
                />
              </div>

              {/* Pricing & Stock Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm sm:text-base font-bold text-slate-700 mb-2">Selling Price (KES)</label>
                  <input 
                    required 
                    type="number" 
                    step="0.01" 
                    min="0"
                    name="price"
                    value={formData.price} 
                    onChange={handleChange} 
                    className="w-full rounded-2xl border border-slate-200 py-3.5 px-4 text-slate-900 focus:ring-2 focus:ring-green-600 focus:border-green-600 outline-none transition-all text-sm sm:text-base shadow-sm font-bold" 
                    placeholder="0.00" 
                  />
                </div>
                <div>
                  <label className="block text-sm sm:text-base font-bold text-slate-700 mb-2">Current Stock (Units)</label>
                  <input 
                    required 
                    type="number" 
                    min="0"
                    name="stock"
                    value={formData.stock} 
                    onChange={handleChange} 
                    className="w-full rounded-2xl border border-slate-200 py-3.5 px-4 text-slate-900 focus:ring-2 focus:ring-green-600 focus:border-green-600 outline-none transition-all text-sm sm:text-base shadow-sm font-bold" 
                    placeholder="0" 
                  />
                </div>
              </div>

              {/* Category & SKU Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label className="block text-sm sm:text-base font-bold text-slate-700 mb-2">Category</label>
                  <select 
                    name="category"
                    value={formData.category} 
                    onChange={handleChange} 
                    className="w-full rounded-2xl border border-slate-200 py-3.5 px-4 text-slate-900 focus:ring-2 focus:ring-green-600 focus:border-green-600 outline-none transition-all text-sm sm:text-base shadow-sm bg-white"
                  >
                    {MEDICINE_CATEGORIES.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm sm:text-base font-bold text-slate-700 mb-2">SKU Code</label>
                  <input 
                    type="text" 
                    name="sku"
                    value={formData.sku} 
                    onChange={handleChange} 
                    className="w-full rounded-2xl border border-slate-200 py-3.5 px-4 text-slate-900 focus:ring-2 focus:ring-green-600 focus:border-green-600 outline-none transition-all text-sm sm:text-base shadow-sm font-mono" 
                    placeholder="e.g., AMX-001" 
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-6 border-t border-slate-100 flex flex-col sm:flex-row justify-end gap-4">
                <Link 
                  href="/dashboard/medicines" 
                  className="w-full sm:w-auto px-6 py-3.5 text-center text-sm sm:text-base font-bold text-slate-700 hover:bg-slate-100 rounded-2xl transition-colors"
                >
                  Cancel
                </Link>
                <button 
                  type="submit" 
                  disabled={saving} 
                  className="w-full sm:w-auto px-6 py-3.5 text-sm sm:text-base font-bold text-white bg-green-600 hover:bg-green-700 disabled:opacity-70 rounded-2xl flex items-center justify-center transition-colors shadow-md shadow-green-600/20"
                >
                  {saving ? <Loader2 className="animate-spin h-5 w-5 mr-2" /> : <CheckCircle2 className="mr-2 h-5 w-5" />} Save Changes
                </button>
              </div>

            </form>
          )}
        </div>
      </div>
    </div>
  );
}