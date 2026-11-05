'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';

interface Supplier {
  id: number;
  code: string;
  companyName: string;
  contactPerson: string;
  phone: string;
  email: string;
  kraPin: string;
  paymentTerms: string;
  isActive: boolean;
  approvalStatus: 'APPROVED' | 'PENDING' | 'SUSPENDED';
}

export default function ApprovedSuppliersPage() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    // Simulating fetching approved suppliers from the backend
    setTimeout(() => {
      setSuppliers([
        { id: 1, code: 'SUP-001', companyName: 'Cosmos Pharmaceuticals', contactPerson: 'David Ochieng', phone: '+254 712 345 678', email: 'sales@cosmos.co.ke', kraPin: 'P012345678X', paymentTerms: 'Net 30', isActive: true, approvalStatus: 'APPROVED' },
        { id: 2, code: 'SUP-002', companyName: 'GSK Kenya', contactPerson: 'Mary Wanjiku', phone: '+254 722 987 654', email: 'orders.ke@gsk.com', kraPin: 'P098765432Y', paymentTerms: 'Net 60', isActive: true, approvalStatus: 'APPROVED' },
        { id: 3, code: 'SUP-003', companyName: 'Dawa Limited', contactPerson: 'Peter Kamau', phone: '+254 733 112 233', email: 'info@dawa.co.ke', kraPin: 'P055555555Z', paymentTerms: 'Cash on Delivery', isActive: false, approvalStatus: 'PENDING' },
      ]);
      setLoading(false);
    }, 600);
  }, []);

  const filteredSuppliers = suppliers.filter(s => 
    s.companyName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    s.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
    s.contactPerson.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 bg-gray-50 min-h-screen animate-fadeIn">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Approved Suppliers</h1>
          <p className="text-gray-500 text-xs sm:text-sm mt-1">Manage pharmaceutical vendors, contact details, and procurement compliance status.</p>
        </div>
        <button className="w-full sm:w-auto px-6 py-3.5 bg-[#366498] hover:bg-[#23456b] text-white text-sm font-bold rounded-xl shadow-md transition-all flex items-center justify-center gap-2">
          <span>+</span> Register New Supplier
        </button>
      </div>

      {/* Control Bar */}
      <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4 bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 w-full">
        <div className="relative w-full md:w-96">
          <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">🔍</span>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by supplier name, code, or contact..."
            className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:ring-2 focus:ring-[#366498] outline-none bg-gray-50/50"
          />
        </div>
      </div>

      {/* Table Section */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[1000px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/80">
              <tr>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Supplier & Code</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Contact Info</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">KRA PIN</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Payment Terms</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Status</th>
                <th className="px-6 py-4 text-right text-xs font-bold text-gray-500 uppercase tracking-wider">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center text-gray-400 font-medium animate-pulse">Loading suppliers...</td>
                </tr>
              ) : filteredSuppliers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center text-gray-500 font-medium">No suppliers found.</td>
                </tr>
              ) : (
                filteredSuppliers.map((supplier) => (
                  <tr key={supplier.id} className="hover:bg-gray-50/50 transition-colors">
                    <td className="px-6 py-4">
                      <p className="font-bold text-gray-900">{supplier.companyName}</p>
                      <p className="text-xs text-gray-500 font-mono mt-0.5">{supplier.code}</p>
                    </td>
                    <td className="px-6 py-4">
                      <p className="font-medium text-gray-800">{supplier.contactPerson}</p>
                      <p className="text-xs text-gray-500 mt-0.5">{supplier.phone} • {supplier.email}</p>
                    </td>
                    <td className="px-6 py-4 font-mono text-gray-600 text-xs">{supplier.kraPin}</td>
                    <td className="px-6 py-4 text-gray-700 font-medium">{supplier.paymentTerms}</td>
                    <td className="px-6 py-4">
                      <span className={`px-3 py-1 inline-flex text-xs font-bold rounded-full ${
                        supplier.approvalStatus === 'APPROVED' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                        supplier.approvalStatus === 'SUSPENDED' ? 'bg-red-50 text-red-700 border border-red-200' :
                        'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}>
                        {supplier.approvalStatus}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold transition-all shadow-sm">
                        View / Edit
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}