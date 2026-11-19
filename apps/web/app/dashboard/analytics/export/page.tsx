'use client';

import { useState, useEffect, useCallback, JSX } from 'react';
import { apiClient } from '@/lib/apiClient';
import {
  FileSpreadsheet,
  Plus,
  RefreshCw,
  Download,
  X,
  AlertCircle,
  CheckCircle2,
  Loader2,
} from 'lucide-react';

interface ExportDomainOption {
  key: string;
  label: string;
  category: string;
}

interface BranchOption {
  id: number;
  name: string;
}

interface ExportPackageRow {
  id: number;
  exportReference: string;
  reportKey: string;
  packageDescription: string;
  category: string;
  operatorName: string;
  branchId: number | null;
  startDate: string | null;
  endDate: string | null;
  format: string;
  rows: number;
  exportedRows: number;
  exportedAt: string | null;
  fileSizeBytes: number;
  includeAuditHeader: boolean;
  durationMs: number;
  status: string;
  generatedAt: string;
}

function getDefaultExportDates() {
  const now = new Date();
  const end = now.toISOString().slice(0, 10);
  const startDt = new Date(now);
  startDt.setDate(now.getDate() - 30);
  const start = startDt.toISOString().slice(0, 10);
  return { start, end };
}

function formatByteSize(bytes: number): string {
  const n = Number(bytes || 0);
  if (n <= 0) return '—';
  if (n < 1024) return `${n} B`;
  const kb = n / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export default function DataExportsCenterPage(): JSX.Element {
  const defaults = getDefaultExportDates();

  const [retentionDays, setRetentionDays] = useState(7);
  const [domains, setDomains] = useState<ExportDomainOption[]>([]);
  const [branches, setBranches] = useState<BranchOption[]>([]);
  const [packages, setPackages] = useState<ExportPackageRow[]>([]);

  const [loading, setLoading] = useState(true);
  const [downloadingRef, setDownloadingRef] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Request Asynchronous Data Export Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [queueing, setQueueing] = useState(false);
  const [formData, setFormData] = useState({
    targetDomain: 'sales-summary',
    format: 'CSV' as 'CSV' | 'JSON',
    branchId: 'ALL',
    startDate: defaults.start,
    endDate: defaults.end,
    includeAuditHeader: true,
  });

  const fetchExportCenter = useCallback(async () => {
    try {
      setLoading(true);
      const data = await apiClient('/api/reports/exports');
      if (data) {
        if (data.retentionDays) setRetentionDays(Number(data.retentionDays));
        const domList: ExportDomainOption[] = Array.isArray(data.domains) ? data.domains : [];
        setDomains(domList);
        setBranches(Array.isArray(data.branches) ? data.branches : []);
        setPackages(Array.isArray(data.packages) ? data.packages : []);

        if (domList.length > 0) {
          setFormData((prev) =>
            domList.some((d) => d.key === prev.targetDomain)
              ? prev
              : { ...prev, targetDomain: domList[0].key }
          );
        }
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to load Data Exports Center.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchExportCenter();
  }, [fetchExportCenter]);

  const handleQueueExport = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setQueueing(true);
      setFeedback(null);
      const res = await apiClient('/api/reports/exports/queue', {
        method: 'POST',
        body: JSON.stringify({
          targetDomain: formData.targetDomain,
          format: formData.format,
          branchId: formData.branchId === 'ALL' ? null : Number(formData.branchId),
          startDate: formData.startDate,
          endDate: formData.endDate,
          includeAuditHeader: formData.includeAuditHeader,
        }),
      });
      setIsModalOpen(false);
      setFeedback({
        type: 'success',
        text: res?.message || 'Data export package queued and compiled.',
      });
      await fetchExportCenter();
    } catch (err: any) {
      alert(err.message || 'Failed to queue data export.');
    } finally {
      setQueueing(false);
    }
  };

  const handleDownloadPackage = async (pkg: ExportPackageRow) => {
    try {
      setDownloadingRef(pkg.exportReference);
      setFeedback(null);
      const res = await apiClient(
        `/api/reports/exports/${encodeURIComponent(pkg.exportReference)}/download`
      );
      if (res?.content !== undefined) {
        const blob = new Blob([res.content], {
          type: res.mimeType || 'text/csv;charset=utf-8;',
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download =
          res.filename ||
          `${pkg.exportReference}.${String(pkg.format || 'csv').toLowerCase()}`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        await fetchExportCenter();
      }
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to download export package.' });
    } finally {
      setDownloadingRef(null);
    }
  };

  const formatGeneratedTimestamp = (iso: string) => {
    if (!iso) return '—';
    return new Date(iso).toLocaleString('en-KE', {
      month: 'numeric',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
    });
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <p className="text-[11px] font-bold text-gray-400 tracking-wide mb-1">
            Enterprise Control <span className="mx-1">&rsaquo;</span> Reporting Hub{' '}
            <span className="mx-1">&rsaquo;</span>{' '}
            <span className="text-[#041F56]">Data Exports Center</span>
          </p>
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-6 h-6 text-[#0554F4] shrink-0" />
            <h1 className="text-2xl sm:text-3xl font-black text-[#041F56] tracking-tight">
              Enterprise Data Exports &amp; File Center
            </h1>
          </div>
          <p className="text-[#176E84] text-xs sm:text-sm mt-1">
            Request bulk pharmacy data packages, monitor storage retention policies ({retentionDays}-day window), and stream CSV/JSON files.
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full lg:w-auto">
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="flex-1 lg:flex-none bg-[#0554F4] hover:bg-blue-700 text-white px-5 py-3 rounded-2xl text-xs font-bold shadow-md shadow-blue-500/20 transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Request Bulk Export
          </button>

          <button
            type="button"
            onClick={fetchExportCenter}
            title="Refresh export queue"
            className="p-3 bg-white hover:bg-gray-50 text-gray-600 border border-gray-200 rounded-2xl transition-all"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between gap-3 text-xs font-bold ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Asynchronous Export Queue Card */}
      <div className="bg-white rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="px-6 py-5 border-b border-gray-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
          <div>
            <h2 className="text-xs font-black text-[#041F56] uppercase tracking-wider">
              ASYNCHRONOUS EXPORT QUEUE ({packages.length} PACKAGES)
            </h2>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Secure files available for {retentionDays} days post-generation
            </p>
          </div>

          <span className="text-xs font-bold text-[#0554F4] whitespace-nowrap">
            Retention Policy: {retentionDays} Days
          </span>
        </div>

        <div className="w-full overflow-x-auto">
          <table className="w-full min-w-[1000px] divide-y divide-gray-100 text-left">
            <thead className="bg-gray-50/70">
              <tr>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                  EXPORT REFERENCE
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                  PACKAGE DESCRIPTION
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                  FORMAT
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider text-right whitespace-nowrap">
                  ROWS
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider text-right whitespace-nowrap">
                  SIZE
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                  OPERATOR
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider whitespace-nowrap">
                  GENERATED AT
                </th>
                <th className="px-6 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-wider text-right whitespace-nowrap">
                  DOWNLOAD
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-xs font-medium">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-6 py-16 text-center text-gray-400 animate-pulse">
                    Loading tenant export packages...
                  </td>
                </tr>
              ) : packages.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-16 text-center text-gray-400">
                    No export packages in your {retentionDays}-day window yet. Click{' '}
                    <strong className="text-gray-600">Request Bulk Export</strong> to generate a file.
                  </td>
                </tr>
              ) : (
                packages.map((pkg) => {
                  const isDownloading = downloadingRef === pkg.exportReference;
                  return (
                    <tr key={pkg.id} className="hover:bg-gray-50/60 transition-colors">
                      <td className="px-6 py-4 font-mono font-bold text-[#0554F4] whitespace-nowrap">
                        {pkg.exportReference}
                      </td>

                      <td className="px-6 py-4 font-bold text-[#041F56]">
                        {pkg.packageDescription}
                      </td>

                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="px-2.5 py-0.5 rounded bg-blue-50 text-[#0554F4] border border-blue-100 text-[10px] font-mono font-black lowercase">
                          {pkg.format}
                        </span>
                      </td>

                      <td className="px-6 py-4 text-right font-mono font-bold text-gray-800 whitespace-nowrap">
                        {pkg.rows.toLocaleString()}
                      </td>

                      <td className="px-6 py-4 text-right font-mono text-gray-500 whitespace-nowrap">
                        {formatByteSize(pkg.fileSizeBytes)}
                      </td>

                      <td className="px-6 py-4 text-gray-700 whitespace-nowrap">
                        {pkg.operatorName}
                      </td>

                      <td className="px-6 py-4 font-mono text-gray-500 whitespace-nowrap">
                        {formatGeneratedTimestamp(pkg.generatedAt)}
                      </td>

                      <td className="px-6 py-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={isDownloading}
                          onClick={() => handleDownloadPackage(pkg)}
                          className="px-3.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-[#0554F4] rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all disabled:opacity-50"
                        >
                          {isDownloading ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          {isDownloading ? 'Streaming...' : 'Download'}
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

      {/* REQUEST ASYNCHRONOUS DATA EXPORT MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-gray-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-gray-100 space-y-5 animate-fadeIn">
            <div className="flex justify-between items-start pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-lg font-black text-[#041F56]">Request Asynchronous Data Export</h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  Generate downloadable pharmacy data packages
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-gray-400 hover:text-gray-700 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleQueueExport} className="space-y-4">
              <div>
                <label className="block text-xs font-black text-[#041F56] mb-1.5">
                  Target Domain *
                </label>
                <select
                  required
                  value={formData.targetDomain}
                  onChange={(e) => setFormData({ ...formData, targetDomain: e.target.value })}
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
                >
                  {domains.map((d) => (
                    <option key={d.key} value={d.key}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Format *
                  </label>
                  <select
                    required
                    value={formData.format}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        format: e.target.value as 'CSV' | 'JSON',
                      })
                    }
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    <option value="CSV">CSV Spreadsheet</option>
                    <option value="JSON">JSON Payload</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Branch Scope
                  </label>
                  <select
                    value={formData.branchId}
                    onChange={(e) => setFormData({ ...formData, branchId: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-bold text-[#041F56] bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
                  >
                    <option value="ALL">All Branch Locations ({branches.length})</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={formData.startDate}
                    onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-mono font-semibold text-gray-900 bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-black text-[#041F56] mb-1.5">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={formData.endDate}
                    onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-xs font-mono font-semibold text-gray-900 bg-white outline-none focus:ring-2 focus:ring-[#0554F4]"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2.5 text-xs font-bold text-[#041F56] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={formData.includeAuditHeader}
                  onChange={(e) =>
                    setFormData({ ...formData, includeAuditHeader: e.target.checked })
                  }
                  className="w-4 h-4 rounded text-[#0554F4] focus:ring-[#0554F4]"
                />
                <span>Include KRA eTIMS &amp; Audit Metadata Header</span>
              </label>

              <div className="grid grid-cols-2 gap-3 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={queueing}
                  className="py-2.5 bg-[#0554F4] hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 disabled:opacity-50"
                >
                  {queueing ? 'Queueing...' : 'Queue Export'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}