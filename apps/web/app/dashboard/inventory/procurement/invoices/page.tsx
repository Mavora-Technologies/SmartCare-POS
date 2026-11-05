'use client';

import { useState, useEffect } from 'react';

interface Invoice {
  id: string;
  invoiceNumber: string;
  supplier: string;
  relatedPO: string;
  relatedGRN: string;
  invoiceDate: string;
  dueDate: string;
  totalAmount: number;
  outstandingBalance: number;
  status: 'PENDING_VERIFICATION' | 'VERIFIED' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE' | 'REJECTED';
}

export default function SupplierInvoicesPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    setTimeout(() => {
      setInvoices([
        { id: 'INV-1001', invoiceNumber: 'COS-2026-981', supplier: 'Cosmos Pharmaceuticals', relatedPO: 'PO-2026-448', relatedGRN: 'GRN-2026-112', invoiceDate: '2026-11-01', dueDate: '2026-12-01', totalAmount: 45000, outstandingBalance: 45000, status: 'VERIFIED' },
        { id: 'INV-1002', invoiceNumber: 'GSK-INV-554', supplier: 'GSK Kenya', relatedPO: 'PO-2026-440', relatedGRN: 'GRN-2026-105', invoiceDate: '2026-10-15', dueDate: '2026-11-15', totalAmount: 120000, outstandingBalance: 60000, status: 'PARTIALLY_PAID' },
        { id: 'INV-1003', invoiceNumber: 'DAWA-7781', supplier: 'Dawa Limited', relatedPO: 'PO-2026-401', relatedGRN: 'GRN-2026-098', invoiceDate: '2026-09-01', dueDate: '2026-10-01', totalAmount: 25000, outstandingBalance: 25000, status: 'OVERDUE' },
      ]);
      setLoading(false);
    }, 600);
  }, []);

  const filteredInvoices = invoices.filter(i => 
    i.invoiceNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
    i.supplier.toLowerCase().includes(searchTerm.toLowerCase()) ||
    i.relatedPO.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="w-full px-3 sm:px-6 lg:px-8 py-6 space-y-6 bg-gray-50 min-h-screen animate-fadeIn">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Supplier Invoices</h1>
          <p className="text-gray-500 text-xs sm:text-sm mt-1">Verify invoices against Purchase Orders and GRNs, and track payment statuses.</p>
        </div>
      </div>

      {/* Control Bar */}
      <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4 bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 w-full">
        <div className="relative w-full md:w-96">
          <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">🔍</span>
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search by invoice #, supplier, or PO..."
            className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl text-sm font-medium text-gray-900 focus:ring-2 focus:ring-[#366498] outline-none bg-gray-50/50"
          />
        </div>
      </div>

      {/* Table Section */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[1100px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/80">
              <tr>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Invoice & Date</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Supplier</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Related PO / GRN</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Total Amount</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Balance Due</th>
                <th className="px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Status</th>
                <th className="px-6 py-4 text-right text-xs font-bold text-gray-500 uppercase tracking-wider">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-16 text-center text-gray-400 font-medium animate-pulse">Loading invoices...</td>
                </tr>
              ) : filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-16 text-center text-gray-500 font-medium">No invoices found.</td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => {
                  let statusBadge = "bg-gray-100 text-gray-800";
                  if (inv.status === 'PAID') statusBadge = "bg-emerald-50 text-emerald-700 border border-emerald-200";
                  if (inv.status === 'VERIFIED') statusBadge = "bg-blue-50 text-blue-700 border border-blue-200";
                  if (inv.status === 'PARTIALLY_PAID') statusBadge = "bg-purple-50 text-purple-700 border border-purple-200";
                  if (inv.status === 'PENDING_VERIFICATION') statusBadge = "bg-amber-50 text-amber-700 border border-amber-200";
                  if (inv.status === 'OVERDUE' || inv.status === 'REJECTED') statusBadge = "bg-red-50 text-red-700 border border-red-200";

                  return (
                    <tr key={inv.id} className="hover:bg-gray-50/50 transition-colors">
                      <td className="px-6 py-4">
                        <p className="font-bold font-mono text-gray-900">{inv.invoiceNumber}</p>
                        <p className="text-xs text-gray-500 mt-0.5">Due: {new Date(inv.dueDate).toLocaleDateString()}</p>
                      </td>
                      <td className="px-6 py-4 font-bold text-gray-800">{inv.supplier}</td>
                      <td className="px-6 py-4">
                        <p className="font-mono text-xs font-medium text-blue-600">{inv.relatedPO}</p>
                        <p className="font-mono text-xs font-medium text-emerald-600 mt-0.5">{inv.relatedGRN}</p>
                      </td>
                      <td className="px-6 py-4 font-black text-gray-900">
                        {inv.totalAmount.toLocaleString('en-KE', { style: 'currency', currency: 'KES' })}
                      </td>
                      <td className="px-6 py-4 font-black text-red-600">
                        {inv.outstandingBalance > 0 ? inv.outstandingBalance.toLocaleString('en-KE', { style: 'currency', currency: 'KES' }) : '0.00'}
                      </td>
                      <td className="px-6 py-4">
                        <span className={`px-3 py-1 inline-flex text-[10px] font-black tracking-wider uppercase rounded-full ${statusBadge}`}>
                          {inv.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold transition-all shadow-sm">
                          {inv.status === 'PENDING_VERIFICATION' ? 'Verify Invoice' : 'View Details'}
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