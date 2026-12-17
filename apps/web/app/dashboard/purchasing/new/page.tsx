
'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { apiClient } from '@/lib/apiClient';

export default function RegisterSupplierPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    companyName: '', contactPerson: '', phone: '', email: '', taxPin: '', paymentTerms: 'Net 30'
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      await apiClient('/api/inventory/procurement/suppliers', {
        method: 'POST',
        body: JSON.stringify(formData)
      });
      router.push('/dashboard/inventory/procurement/suppliers');
    } catch (err: any) {
      alert(err.message || 'Failed to register supplier.');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 max-w-3xl mx-auto animate-fadeIn font-sans">
      <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 border-l-4 border-l-[#0554F4]">
        <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Register New Supplier</h1>
        <p className="text-sm text-gray-500 mt-1">Add a new pharmaceutical wholesale vendor to your secure database directory.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Company Name *</label>
            <input required type="text" name="companyName" value={formData.companyName} onChange={handleChange} placeholder="e.g. Alpha Medical Supplies" className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-[#0554F4] outline-none" />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Contact Person *</label>
            <input required type="text" name="contactPerson" value={formData.contactPerson} onChange={handleChange} placeholder="e.g. Sarah Koech" className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-[#0554F4] outline-none" />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Phone Number *</label>
            <input required type="tel" name="phone" value={formData.phone} onChange={handleChange} placeholder="e.g. +254733111222" className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-[#0554F4] outline-none" />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Email Address *</label>
            <input required type="email" name="email" value={formData.email} onChange={handleChange} placeholder="e.g. sales@alphamedical.co.ke" className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-[#0554F4] outline-none" />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">KRA PIN *</label>
            <input required type="text" name="taxPin" value={formData.taxPin} onChange={handleChange} placeholder="e.g. P052345678B" className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-[#0554F4] outline-none font-mono uppercase" />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Default Payment Terms *</label>
            <select required name="paymentTerms" value={formData.paymentTerms} onChange={handleChange} className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-[#0554F4] outline-none">
              <option value="Cash on Delivery">Cash on Delivery (COD)</option>
              <option value="Net 14">Net 14 Days</option>
              <option value="Net 30">Net 30 Days</option>
              <option value="Net 60">Net 60 Days</option>
              <option value="Prepaid">Prepaid</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
          <Link href="/dashboard/inventory/procurement/suppliers" className="px-6 py-3 text-sm font-bold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors">Cancel</Link>
          <button type="submit" disabled={loading} className="px-8 py-3 text-sm font-bold text-white bg-[#0554F4] hover:bg-blue-700 rounded-xl shadow-md shadow-blue-500/20 transition-all disabled:opacity-50">
            {loading ? 'Registering...' : 'Register Supplier'}
          </button>
        </div>
      </form>
    </div>
  );
}