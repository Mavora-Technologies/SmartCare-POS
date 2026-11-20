'use client';

import { useState, useEffect, useCallback, JSX } from 'react';
import Link from 'next/link';
import { apiClient } from '@/lib/apiClient';
import {
  Receipt,
  TrendingUp,
  ShoppingBag,
  Calculator,
  Search,
  RefreshCw,
  Download,
  Eye,
  X,
  AlertCircle,
  Plus,
} from 'lucide-react';

interface SaleRow {
  id: number;
  receiptNumber: string;
  branchId: number | null;
  branchName: string;
  cashierName: string;
  customerName: string;
  channel: string;
  paymentMethod: string;
  subtotal: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
  status: string;
  itemCount: number;
  createdAt: string;
}

interface SaleLineItem {
  id: number;
  medicineId: number;
  medicineName: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

export default function SalesLedgerPage(): JSX.Element {
  const [kpis, setKpis] = useState({
    totalRevenue: 0,
    totalOrders: 0,
    avgBasket: 0,
    totalTax: 0,
  });
  const [branches, setBranches] = useState<string[]>(['All Branch Locations']);
  const [sales, setSales] = useState<SaleRow[]>([]);

  const [selectedRange, setSelectedRange] = useState<string>('ALL');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [selectedBranch, setSelectedBranch] = useState<string>('All Branch Locations');
  const [selectedChannel, setSelectedChannel] = useState<string>('All Service Channels');
  const [selectedPayment, setSelectedPayment] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');

  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Receipt Line Items Modal
  const [activeSale, setActiveSale] = useState<SaleRow | null>(null);
  const [saleItems, setSaleItems] = useState<SaleLineItem[]>([]);
  const [loadingItems, setLoadingItems] = useState<boolean>(false);

  const fetchSalesLedger = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams({
        range: selectedRange,
        branch: selectedBranch,
        channel: selectedChannel,
        paymentMethod: selectedPayment,
        q: searchTerm.trim(),
      });
      if (selectedRange === 'CUSTOM' && startDate && endDate) {
        params.set('startDate', startDate);
        params.set('endDate', endDate);
      }

      const data = await apiClient(`/api/sales/ledger?${params.toString()}`);
      if (data) {
        if (data.kpis) setKpis(data.kpis);
        if (Array.isArray(data.availableBranches) && data.availableBranches.length > 0) {
          setBranches(data.availableBranches);
        }
        setSales(Array.isArray(data.sales) ? data.sales : []);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load POS sales ledger.');
    } finally {
      setLoading(false);
    }
  }, [selectedRange, startDate, endDate, selectedBranch, selectedChannel, selectedPayment, searchTerm]);

  useEffect(() => {
    if (selectedRange !== 'CUSTOM' || (startDate && endDate)) {
      fetchSalesLedger();
    }
  }, [fetchSalesLedger, selectedRange, startDate, endDate]);

  const openReceiptDetail = async (sale: SaleRow) => {
    setActiveSale(sale);
    setSaleItems([]);
    try {
      setLoadingItems(true);
      const data = await apiClient(`/api/sales/ledger/${sale.id}`);
      if (Array.isArray(data?.items)) {
        setSaleItems(data.items);
      }
    } catch {
      setSaleItems([]);
    } finally {
      setLoadingItems(false);
    }
  };

  const handleExportCsv = () => {
    if (sales.length === 0) return;
    const headers = [
      'Receipt Number',
      'Date & Time',
      'Branch',
      'Customer',
      'Cashier',
      'Channel',
      'Payment Method',
      'Items',
      'Tax (KES)',
      'Total (KES)',
      'Status',
    ];
    const csvRows = [
      headers.join(','),
      ...sales.map((s) =>
        [
          `"${s.receiptNumber}"`,
          `"${new Date(s.createdAt).toLocaleString('en-KE')}"`,
          `"${s.branchName}"`,
          `"${s.customerName}"`,
          `"${s.cashierName}"`,
          `"${s.channel}"`,
          `"${s.paymentMethod}"`,
          s.itemCount,
          s.taxAmount.toFixed(2),
          s.totalAmount.toFixed(2),
          `"${s.status}"`,
        ].join(',')
      ),
    ];
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `smartcare-sales-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const formatKES = (val: number) =>
    `KES ${Number(val || 0).toLocaleString('en-KE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100">
        <div>
          <p className="text-[11px] font-bold text-gray-400 tracking-wide mb-1">
            Executive Control <span className="mx-1">&rsaquo;</span>{' '}
            <span className="text-[#041F56]">POS Sales &amp; Orders Ledger</span>
          </p>
          <div className="flex items-center gap-2.5">
            <Receipt className="w-6 h-6 text-[#0554F4]" />
            <h1 className="text-2xl sm:text-3xl font-black text-[#041F56] tracking-tight">
              All POS Sales &amp; Dispensing Orders
            </h1>
          </div>
          <p className="text-[#176E84] text-xs sm:text-sm mt-1">
            Complete multi-tenant audit log of every Over The Counter (OTC) and Delivery sale processed in SmartCare POS.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/dashboard/pos"
            className="px-5 py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> New POS Sale
          </Link>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={sales.length === 0}
            className="px-4 py-2.5 bg-white hover:bg-gray-50 text-[#041F56] border border-gray-200 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-[#0554F4]" /> Export CSV
          </button>
          <button
            type="button"
            onClick={fetchSalesLedger}
            title="Refresh sales ledger"
            className="p-2.5 bg-white hover:bg-gray-50 text-gray-600 border border-gray-200 rounded-xl"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs font-bold text-rose-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black text-gray-400 uppercase">GROSS SALES REVENUE</span>
            <h2 className="text-2xl font-black text-[#041F56] font-mono mt-1.5">
              {formatKES(kpis.totalRevenue)}
            </h2>
          </div>
          <div className="p-3 bg-blue-50 text-[#0554F4] rounded-2xl">
            <TrendingUp className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black text-gray-400 uppercase">TOTAL ORDERS</span>
            <h2 className="text-2xl font-black text-[#041F56] font-mono mt-1.5">
              {kpis.totalOrders}
            </h2>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl">
            <ShoppingBag className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black text-gray-400 uppercase">AVERAGE BASKET</span>
            <h2 className="text-2xl font-black text-[#0554F4] font-mono mt-1.5">
              {formatKES(kpis.avgBasket)}
            </h2>
          </div>
          <div className="p-3 bg-indigo-50 text-indigo-600 rounded-2xl">
            <Calculator className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <span className="text-[10px] font-black text-gray-400 uppercase">TOTAL TAX / VAT</span>
            <h2 className="text-2xl font-black text-emerald-600 font-mono mt-1.5">
              {formatKES(kpis.totalTax)}
            </h2>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl">
            <Receipt className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white p-4 sm:p-5 rounded-2xl shadow-sm border border-gray-100 space-y-3">
        <div className="flex flex-col xl:flex-row justify-between gap-3">
          <div className="relative w-full xl:w-80">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search receipt #, patient, cashier..."
              className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-xs font-medium text-gray-900 bg-gray-50/50 outline-none focus:ring-2 focus:ring-[#0554F4]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={selectedRange}
              onChange={(e) => setSelectedRange(e.target.value)}
              className="px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white"
            >
              <option value="ALL">All Time</option>
              <option value="1D">Today</option>
              <option value="1D_PREV">Yesterday</option>
              <option value="7D">Past 7 Days</option>
              <option value="30D">Past 30 Days</option>
              <option value="CUSTOM">Custom Range</option>
            </select>

            <select
              value={selectedBranch}
              onChange={(e) => setSelectedBranch(e.target.value)}
              className="px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white"
            >
              {branches.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>

            <select
              value={selectedChannel}
              onChange={(e) => setSelectedChannel(e.target.value)}
              className="px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white"
            >
              <option value="All Service Channels">All Service Channels</option>
              <option value="Over The Counter (OTC)">Over The Counter (OTC)</option>
              <option value="Delivery">Delivery</option>
            </select>

            <select
              value={selectedPayment}
              onChange={(e) => setSelectedPayment(e.target.value)}
              className="px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white"
            >
              <option value="ALL">All Payment Methods</option>
              <option value="CASH">Cash</option>
              <option value="MPESA">M-Pesa</option>
              <option value="CARD">Card</option>
              <option value="INSURANCE">Insurance</option>
            </select>
          </div>
        </div>

        {selectedRange === 'CUSTOM' && (
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-gray-100">
            <span className="text-xs font-bold text-gray-500">From:</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-3 py-1.5 border border-gray-200 rounded-xl text-xs font-mono"
            />
            <span className="text-xs font-bold text-gray-500">To:</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-3 py-1.5 border border-gray-200 rounded-xl text-xs font-mono"
            />
          </div>
        )}
      </div>

      {/* Sales Table */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[1080px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/70">
              <tr>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">RECEIPT #</th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">DATE &amp; TIME</th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">BRANCH &amp; CASHIER</th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">PATIENT / CUSTOMER</th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">CHANNEL</th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">PAYMENT</th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase text-center">ITEMS</th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase text-right">TOTAL</th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase">STATUS</th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase text-right">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs font-medium">
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-6 py-16 text-center text-gray-400 animate-pulse">
                    Loading POS sales ledger...
                  </td>
                </tr>
              ) : sales.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-6 py-16 text-center text-gray-400">
                    No POS sales recorded for the selected filters.
                  </td>
                </tr>
              ) : (
                sales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-gray-50/60 transition-colors">
                    <td className="px-6 py-4 font-mono font-bold text-[#041F56] whitespace-nowrap">
                      {sale.receiptNumber}
                    </td>
                    <td className="px-6 py-4 font-mono text-gray-600 whitespace-nowrap">
                      {new Date(sale.createdAt).toLocaleString('en-KE')}
                    </td>
                    <td className="px-6 py-4">
                      <p className="font-bold text-[#041F56]">{sale.branchName}</p>
                      <p className="text-[10px] text-gray-400">{sale.cashierName}</p>
                    </td>
                    <td className="px-6 py-4 font-semibold text-gray-800">{sale.customerName}</td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                          sale.channel === 'Delivery'
                            ? 'bg-purple-50 text-purple-700 border-purple-200'
                            : 'bg-blue-50 text-[#0554F4] border-blue-200'
                        }`}
                      >
                        {sale.channel}
                      </span>
                    </td>
                    <td className="px-6 py-4 font-mono text-gray-700 whitespace-nowrap">
                      {sale.paymentMethod}
                    </td>
                    <td className="px-6 py-4 text-center font-mono font-bold text-gray-700">
                      {sale.itemCount}
                    </td>
                    <td className="px-6 py-4 text-right font-mono font-black text-[#041F56] whitespace-nowrap">
                      {formatKES(sale.totalAmount)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase border ${
                          ['VOID', 'VOIDED', 'CANCELLED'].includes(sale.status)
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {sale.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openReceiptDetail(sale)}
                        className="px-3 py-1.5 bg-white hover:bg-[#F5F8FE] text-[#0554F4] border border-blue-200 rounded-xl text-[11px] font-bold inline-flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" /> View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* RECEIPT LINE ITEMS MODAL */}
      {activeSale && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-start pb-3 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-black text-[#041F56]">
                  Receipt {activeSale.receiptNumber}
                </h2>
                <p className="text-xs text-gray-500">
                  {activeSale.branchName} &bull; {activeSale.cashierName} &bull;{' '}
                  {new Date(activeSale.createdAt).toLocaleString('en-KE')}
                </p>
              </div>
              <button type="button" onClick={() => setActiveSale(null)} className="text-gray-400 hover:text-gray-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            {loadingItems ? (
              <div className="py-10 text-center text-xs text-gray-400 animate-pulse">
                Loading dispensed items...
              </div>
            ) : saleItems.length === 0 ? (
              <div className="py-8 text-center text-xs text-gray-400">
                No line items recorded for this receipt.
              </div>
            ) : (
              <div className="divide-y divide-gray-100 border border-gray-100 rounded-2xl overflow-hidden">
                {saleItems.map((item) => (
                  <div key={item.id} className="p-3.5 flex justify-between items-center text-xs bg-white">
                    <div>
                      <p className="font-bold text-[#041F56]">{item.medicineName}</p>
                      <p className="text-[10px] font-mono text-gray-400">
                        Qty: {item.quantity} &times; {formatKES(item.unitPrice)}
                      </p>
                    </div>
                    <span className="font-mono font-bold text-[#041F56]">
                      {formatKES(item.subtotal)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="p-4 rounded-2xl bg-[#F5F8FE] border border-blue-100 space-y-1.5 text-xs">
              <div className="flex justify-between text-gray-600">
                <span>Payment Method / Channel</span>
                <span className="font-bold text-[#041F56]">
                  {activeSale.paymentMethod} &bull; {activeSale.channel}
                </span>
              </div>
              <div className="flex justify-between text-gray-600">
                <span>Tax / VAT</span>
                <span className="font-mono">{formatKES(activeSale.taxAmount)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-blue-200 font-black text-sm text-[#041F56]">
                <span>Total Paid</span>
                <span className="font-mono text-[#0554F4]">{formatKES(activeSale.totalAmount)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}