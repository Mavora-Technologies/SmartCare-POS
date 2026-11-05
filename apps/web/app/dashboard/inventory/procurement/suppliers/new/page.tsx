'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function RegisterSupplierPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    companyName: '', contactPerson: '', phone: '', email: '', kraPin: '', paymentTerms: 'Net 30'
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      router.push('/dashboard/inventory/procurement/suppliers');
    }, 800);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 max-w-3xl mx-auto animate-fadeIn">
      <div className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100">
        <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Register New Supplier</h1>
        <p className="text-sm text-gray-500 mt-1">Add a new pharmaceutical vendor to the approved procurement list.</p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Company Name *</label>
            <input required type="text" name="companyName" value={formData.companyName} onChange={handleChange} className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-[#366498] outline-none" />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Contact Person *</label>
            <input required type="text" name="contactPerson" value={formData.contactPerson} onChange={handleChange} className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-[#366498] outline-none" />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Phone Number *</label>
            <input required type="tel" name="phone" value={formData.phone} onChange={handleChange} className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-[#366498] outline-none" />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Email Address *</label>
            <input required type="email" name="email" value={formData.email} onChange={handleChange} className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-[#366498] outline-none" />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">KRA PIN</label>
            <input type="text" name="kraPin" value={formData.kraPin} onChange={handleChange} className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-[#366498] outline-none" />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-gray-700 uppercase mb-2">Default Payment Terms *</label>
            <select required name="paymentTerms" value={formData.paymentTerms} onChange={handleChange} className="w-full border border-gray-200 rounded-xl p-3.5 text-sm font-medium bg-white focus:ring-2 focus:ring-[#366498] outline-none">
              <option value="Cash on Delivery">Cash on Delivery</option>
              <option value="Net 15">Net 15 Days</option>
              <option value="Net 30">Net 30 Days</option>
              <option value="Net 60">Net 60 Days</option>
            </select>
          </div>
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-gray-100">
          <Link href="/dashboard/inventory/procurement/suppliers" className="px-6 py-3 text-sm font-bold text-gray-600 hover:bg-gray-100 rounded-xl transition-colors">Cancel</Link>
          <button type="submit" disabled={loading} className="px-8 py-3 text-sm font-bold text-white bg-[#366498] hover:bg-[#23456b] rounded-xl shadow-md transition-all disabled:opacity-50">
            {loading ? 'Registering...' : 'Register Supplier'}
          </button>
        </div>
      </form>
    </div>
  );
}