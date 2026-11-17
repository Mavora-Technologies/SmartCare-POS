'use client';

import { useState, useEffect } from 'react';

interface Invoice {
  id: string;
  invoiceNumber: string;
  supplier: string;
  invoiceTotal: number;
  paymentStatus: string;
  dueDate: string;
}

export default function SupplierInvoicesPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    const fetchInvoices = async () => {
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') || localStorage.getItem('token') : null;
        
        let activeTenantId = '';
        try {
          const userStr = typeof window !== 'undefined' ? localStorage.getItem('smartcare_user') || localStorage.getItem('user') : null;
          if (userStr) {
            const userObj = JSON.parse(userStr);
            activeTenantId = userObj.tenantId || userObj.tenant_id || '';
          }
          if (!activeTenantId) {
            activeTenantId = typeof window !== 'undefined' ? localStorage.getItem('tenantId') || '' : '';
          }
        } catch (e) {
          console.error("Session parse error");
        }

        const headers: Record<string, string> = {
          'Content-Type': 'application/json'
        };
        if (token) headers['Authorization'] = `Bearer ${token}`;
        if (activeTenantId) headers['x-tenant-id'] = String(activeTenantId);

        const res = await fetch('/api/supplier-invoices', { headers });
        
        if (res.ok) {
          const data = await res.json();
          setInvoices(data);
        }
      } catch (error) {
        console.error('Failed to fetch invoices:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchInvoices();
  }, []);

  const filteredInvoices = invoices.filter(i => 
    (i.invoiceNumber || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
    (i.supplier || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 bg-gray-50 min-h-screen animate-fadeIn">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Supplier Invoices</h1>
          <p className="text-gray-500 text-xs sm:text-sm mt-1">Verify invoices against Purchase Orders and GRNs, and track payment statuses.</p>
        </div>
      </div>

      <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4 bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 w-full">
        <div className="relative w-full md:w-96">
          <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">🔍</span>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by invoice # or supplier..."
            className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:ring-2 focus:ring-[#366498] outline-none bg-gray-50/50"
          />
        </div>
      </div>

      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[1100px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/80">
              <tr>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Invoice & Date</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Supplier</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Total Amount</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Status</th>
                <th className="px-6 py-4 text-right text-xs font-bold text-gray-500 uppercase tracking-wider">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {loading ? (
                <tr><td colSpan={5} className="px-6 py-16 text-center text-gray-400 font-medium animate-pulse">Loading invoices...</td></tr>
              ) : filteredInvoices.length === 0 ? (
                <tr><td colSpan={5} className="px-6 py-16 text-center text-gray-500 font-medium">No invoices found.</td></tr>
              ) : (
                filteredInvoices.map((inv) => {
                  let statusBadge = "bg-gray-100 text-gray-800";
                  const s = (inv.paymentStatus || '').toLowerCase();
                  if (s === 'paid') statusBadge = "bg-emerald-50 text-emerald-700 border border-emerald-200";
                  else if (s === 'partially_paid' || s === 'partial') statusBadge = "bg-purple-50 text-purple-700 border border-purple-200";
                  else if (s === 'pending' || s === 'unpaid') statusBadge = "bg-amber-50 text-amber-700 border border-amber-200";
                  else if (s === 'overdue') statusBadge = "bg-red-50 text-red-700 border border-red-200";

                  return (
                    <tr key={inv.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-6 py-4">
                        <p className="font-bold font-mono text-gray-900">{inv.invoiceNumber}</p>
                        <p className="text-xs text-gray-500 mt-0.5">Due: {inv.dueDate ? new Date(inv.dueDate).toLocaleDateString() : 'N/A'}</p>
                      </td>
                      <td className="px-6 py-4 font-bold text-gray-800">{inv.supplier}</td>
                      <td className="px-6 py-4 font-black text-gray-900">
                        {Number(inv.invoiceTotal || 0).toLocaleString('en-KE', { style: 'currency', currency: 'KES' })}
                      </td>
                      <td className="px-6 py-4">
                        <span className={`px-3 py-1 inline-flex text-[10px] font-black tracking-wider uppercase rounded-full ${statusBadge}`}>
                          {(inv.paymentStatus || 'PENDING').replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold transition-all shadow-sm">
                          View Details
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}