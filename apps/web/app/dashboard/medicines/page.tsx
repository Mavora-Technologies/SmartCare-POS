'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

interface Medicine {
  id: number;
  medicineName: string;
  genericName?: string;
  category?: string;
  price: number | string;
  sku?: string;
  stock: number;
  status: string;
  imageUrl?: string;
}

export default function MedicinesPage() {
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<'ACTIVE' | 'ARCHIVED'>('ACTIVE');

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
    const fetchMedicines = async () => {
      try {
        setLoading(true);
        const response = await fetch(`${API_URL}/api/medicines?status=${viewMode}`, { headers: getHeaders() });
        if (!response.ok) throw new Error('Failed to fetch medicines');
        const data = await response.json();
        setMedicines(Array.isArray(data) ? data : []);
      } catch (error) {
        console.error('Error fetching medicines:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchMedicines();
  }, [viewMode]);

  const handleDelete = async (id: number) => {
    const confirmed = window.confirm("Are you sure you want to delete this medicine?\n\nNote: Medicines with existing sales history cannot be permanently deleted to ensure audit transparency. They will be archived instead.");
    if (!confirmed) return;

    setProcessingId(id);
    try {
      const response = await fetch(`${API_URL}/api/medicines/${id}`, {
        method: 'DELETE',
        headers: getHeaders(),
      });

      const responseData = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 400) {
          alert(responseData.message);
          setMedicines(medicines.filter(m => m.id !== id));
          return;
        }
        throw new Error(responseData.error || 'Failed to delete medicine');
      }

      setMedicines(medicines.filter(m => m.id !== id));
      alert("Medicine deleted successfully.");
    } catch (error: any) {
      alert(`Error: ${error.message}`);
    } finally {
      setProcessingId(null);
    }
  };

  const handleRestore = async (id: number) => {
    setProcessingId(id);
    try {
      const response = await fetch(`${API_URL}/api/medicines/${id}`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify({ status: 'ACTIVE' }),
      });
      if (!response.ok) throw new Error('Failed to restore medicine');
      setMedicines(medicines.filter(m => m.id !== id));
      alert("Medicine restored successfully.");
    } catch (error: any) {
      alert(`Error: ${error.message}`);
    } finally {
      setProcessingId(null);
    }
  };

  const getPlaceholderImage = (name: string) => `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=e0e7ff&color=4f46e5&size=100`;

  const filteredMedicines = medicines.filter((med) => {
    const name = med.medicineName || '';
    const generic = med.genericName || '';
    const category = med.category || '';
    const sku = med.sku || '';
    const query = searchQuery.toLowerCase();
    
    return name.toLowerCase().includes(query) || generic.toLowerCase().includes(query) || category.toLowerCase().includes(query) || sku.toLowerCase().includes(query);
  });

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Medicine Catalog</h1>
          <p className="text-gray-500 text-sm mt-1">Manage pharmacy items, pricing, SKU codes, and stock levels.</p>
        </div>
        <Link href="/dashboard/medicines/new" className="bg-emerald-600 text-white px-4 py-2 rounded-md shadow-sm hover:bg-emerald-700 text-sm font-medium transition-colors flex items-center gap-2">
          + Add Medicine
        </Link>
      </div>

      <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-4 mb-6">
        <div className="flex bg-gray-200/60 p-1 rounded-lg w-full sm:w-fit shrink-0">
          <button onClick={() => setViewMode('ACTIVE')} className={`flex-1 sm:flex-none px-4 py-2 text-xs sm:text-sm font-bold rounded-md transition-all ${viewMode === 'ACTIVE' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>📦 Active</button>
          <button onClick={() => setViewMode('ARCHIVED')} className={`flex-1 sm:flex-none px-4 py-2 text-xs sm:text-sm font-bold rounded-md transition-all ${viewMode === 'ARCHIVED' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>📁 Archived</button>
        </div>

        <div className="relative max-w-md w-full">
          <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">🔍</span>
          <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search medicines..." className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-900 focus:ring-2 focus:ring-[#366498] outline-none bg-white" />
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Product</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Category</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Price (KES)</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Stock</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {loading ? (
              <tr><td colSpan={5} className="px-6 py-8 text-center text-sm text-gray-500">Loading catalog...</td></tr>
            ) : filteredMedicines.length === 0 ? (
              <tr><td colSpan={5} className="px-6 py-8 text-center text-sm text-gray-500">No matching medicines found.</td></tr>
            ) : (
              filteredMedicines.map((med) => {
                const price = parseFloat(String(med.price || 0));
                const stock = Number(med.stock || 0);
                const imgSrc = med.imageUrl || `/${med.medicineName.replace(/\s+/g, '')}.jpg`;

                return (
                  <tr key={med.id} className={`hover:bg-gray-50 transition-colors ${viewMode === 'ARCHIVED' ? 'opacity-75 grayscale-[50%]' : ''}`}>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <img 
                          src={imgSrc} 
                          alt={med.medicineName} 
                          className="w-10 h-10 rounded-md object-contain bg-gray-50 border border-gray-200" 
                          onError={(e) => {
                            const target = e.target as HTMLImageElement;
                            if (!target.src.includes('ui-avatars.com')) target.src = getPlaceholderImage(med.medicineName);
                          }}
                        />
                        <div>
                          <p className="text-sm font-bold text-gray-900">{med.medicineName}</p>
                          <p className="text-xs text-gray-500 flex items-center gap-2">
                            <span>{med.genericName || 'No generic'}</span>
                            <span className="font-mono text-gray-400">({med.sku || 'N/A'})</span>
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      <span className={`font-medium px-2.5 py-1 rounded-full text-xs border ${med.category === 'Uncategorized' ? 'bg-gray-100 text-gray-600 border-gray-200' : 'bg-blue-50 text-blue-700 border-blue-200'}`}>
                        {med.category || 'Uncategorized'}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-gray-900">
                      KES {price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                      <span className={stock > 0 ? "text-emerald-600" : "text-red-500 font-bold"}>
                        {stock} units
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm flex items-center gap-4 pt-7">
                      {viewMode === 'ACTIVE' ? (
                        <>
                          <Link href={`/dashboard/medicines/${med.id}/edit`} className="text-[#366498] hover:text-blue-800 transition-colors">✏️ Edit</Link>
                          <button onClick={() => handleDelete(med.id)} disabled={processingId === med.id} className="text-red-500 hover:text-red-700 transition-colors disabled:opacity-50">
                            {processingId === med.id ? '⏳...' : '🗑️ Delete'}
                          </button>
                        </>
                      ) : (
                        <button onClick={() => handleRestore(med.id)} disabled={processingId === med.id} className="text-blue-600 hover:text-blue-800 font-medium transition-colors disabled:opacity-50">
                          {processingId === med.id ? '⏳...' : '🔄 Restore'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}