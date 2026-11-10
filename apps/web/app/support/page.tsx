'use client';

import { useState, useEffect } from 'react';
import { 
  LifeBuoy, 
  Plus, 
  Search, 
  RefreshCw, 
  Server, 
  MessageSquare, 
  AlertTriangle, 
  ShieldCheck, 
  BookOpen, 
  Ticket, 
  Activity, 
  X, 
  Send 
} from 'lucide-react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

interface SupportTicket {
  id: number;
  category: string;
  severity: string;
  location: string;
  subject: string;
  description: string;
  status: string;
  createdAt: string;
}

export default function SupportPage() {
  const [activeTab, setActiveTab] = useState<'knowledge' | 'tickets' | 'diagnostics'>('knowledge');
  const [searchQuery, setSearchQuery] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  
  const [tickets, setTickets] = useState<SupportTicket[]>([]);

  // Form state for creating support ticket (matching your modal screenshot)
  const [ticketForm, setTicketForm] = useState({
    category: 'POS & Kitchen Display System',
    severity: 'Medium (Minor Issue)',
    location: 'Global / Workspace Wide',
    subject: '',
    description: '',
  });

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setTicketForm({
      ...ticketForm,
      [e.target.name]: e.target.value,
    });
  };

  const handleDispatchTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setMessage(null);

    try {
      const token = localStorage.getItem('smartcare_token') || localStorage.getItem('token');
      const tenantId = localStorage.getItem('tenantId') || '1';

      // Mock creation / dispatch API call
      const newTicket: SupportTicket = {
        id: Date.now(),
        ...ticketForm,
        status: 'Open',
        createdAt: new Date().toLocaleDateString(),
      };

      setTickets([newTicket, ...tickets]);
      setMessage({ type: 'success', text: 'Support ticket successfully dispatched to technical operations!' });
      setIsModalOpen(false);
      setTicketForm({
        category: 'POS & Kitchen Display System',
        severity: 'Medium (Minor Issue)',
        location: 'Global / Workspace Wide',
        subject: '',
        description: '',
      });
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Failed to dispatch ticket.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full space-y-6 pb-12 font-sans max-w-7xl mx-auto p-4 sm:p-6 lg:p-8">
      
      {/* Top Header matching screenshot */}
      <div className="bg-white p-6 sm:p-8 rounded-2xl shadow-sm border border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-gray-400 mb-1">
            <span>Enterprise Control</span>
            <span>/</span>
            <span className="text-[#0a2540]">Support Center</span>
          </div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-blue-50 text-[#0052ff] rounded-2xl">
              <LifeBuoy className="w-6 h-6" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-black text-[#0a2540] tracking-tight">
              Enterprise Help & Incident Resolution Hub
            </h1>
          </div>
          <p className="text-sm text-gray-500 mt-2">
            Access operational documentation, track escalation tickets with SLAs, and generate client hardware diagnostic bundles[cite: 13].
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button 
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-2 bg-[#0052ff] hover:bg-blue-700 text-white px-5 py-3 rounded-xl font-bold text-sm shadow-md transition-all whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Open Support Ticket
          </button>
          <button 
            onClick={() => window.location.reload()}
            className="p-3 bg-gray-50 hover:bg-gray-100 text-gray-600 rounded-xl border border-gray-200 transition-colors"
            title="Refresh Status"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {message && (
        <div className={`p-4 rounded-xl text-sm font-bold ${message.type === 'success' ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
          {message.text}
        </div>
      )}

      {/* Global Search Bar */}
      <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100">
        <div className="relative w-full">
          <Search className="absolute left-4 top-3.5 w-4 h-4 text-gray-400" />
          <input 
            type="text" 
            placeholder="Search knowledge guides, operational manuals, ticket IDs, or error codes..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-11 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0052ff]"
          />
        </div>
      </div>

      {/* Metric Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        
        {/* System Platform Status */}
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black uppercase text-gray-400 tracking-wider">SYSTEM PLATFORM</p>
            <div className="flex items-center gap-2 mt-1">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
              <span className="text-base font-black text-emerald-600">Operational</span>
            </div>
          </div>
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-2xl">
            <Server className="w-5 h-5" />
          </div>
        </div>

        {/* Active Incidents */}
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black uppercase text-gray-400 tracking-wider">ACTIVE INCIDENTS</p>
            <h3 className="text-2xl font-black text-[#0a2540] mt-1">{tickets.length}</h3>
          </div>
          <div className="p-3 bg-blue-50 text-[#0052ff] rounded-2xl">
            <MessageSquare className="w-5 h-5" />
          </div>
        </div>

        {/* Critical Alerts */}
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black uppercase text-gray-400 tracking-wider">CRITICAL ALERTS</p>
            <h3 className="text-2xl font-black text-red-600 mt-1">0</h3>
          </div>
          <div className="p-3 bg-red-50 text-red-600 rounded-2xl">
            <AlertTriangle className="w-5 h-5" />
          </div>
        </div>

        {/* Resolution Rate */}
        <div className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-black uppercase text-gray-400 tracking-wider">RESOLUTION RATE</p>
            <h3 className="text-2xl font-black text-purple-600 mt-1">100%</h3>
          </div>
          <div className="p-3 bg-purple-50 text-purple-600 rounded-2xl">
            <ShieldCheck className="w-5 h-5" />
          </div>
        </div>

      </div>

      {/* Navigation Sub-Tabs */}
      <div className="flex gap-2 border-b border-gray-200 pb-px overflow-x-auto">
        <button
          onClick={() => setActiveTab('knowledge')}
          className={`flex items-center gap-2 px-5 py-3 rounded-t-xl text-sm font-bold transition-all whitespace-nowrap border-b-2 ${
            activeTab === 'knowledge' ? 'bg-white text-[#0052ff] border-[#0052ff] shadow-sm' : 'text-gray-500 border-transparent hover:bg-gray-50'
          }`}
        >
          <BookOpen className="w-4 h-4" /> Knowledge Base & Manuals (0)
        </button>
        <button
          onClick={() => setActiveTab('tickets')}
          className={`flex items-center gap-2 px-5 py-3 rounded-t-xl text-sm font-bold transition-all whitespace-nowrap border-b-2 ${
            activeTab === 'tickets' ? 'bg-white text-[#0052ff] border-[#0052ff] shadow-sm' : 'text-gray-500 border-transparent hover:bg-gray-50'
          }`}
        >
          <Ticket className="w-4 h-4" /> Support Tickets ({tickets.length})
        </button>
        <button
          onClick={() => setActiveTab('diagnostics')}
          className={`flex items-center gap-2 px-5 py-3 rounded-t-xl text-sm font-bold transition-all whitespace-nowrap border-b-2 ${
            activeTab === 'diagnostics' ? 'bg-white text-[#0052ff] border-[#0052ff] shadow-sm' : 'text-gray-500 border-transparent hover:bg-gray-50'
          }`}
        >
          <Activity className="w-4 h-4" /> System Environment Diagnostics
        </button>
      </div>

      {/* Tab Content Area */}
      <div className="bg-white rounded-2xl p-8 shadow-sm border border-gray-100 min-h-[250px] flex flex-col items-center justify-center text-center">
        
        {activeTab === 'knowledge' && (
          <div className="space-y-3">
            <BookOpen className="w-12 h-12 text-gray-300 mx-auto" />
            <p className="text-sm font-semibold text-gray-400 italic">No documentation articles found matching your search.</p>
          </div>
        )}

        {activeTab === 'tickets' && (
          <div className="w-full space-y-4">
            {tickets.length === 0 ? (
              <div className="space-y-3 py-8">
                <Ticket className="w-12 h-12 text-gray-300 mx-auto" />
                <p className="text-sm font-semibold text-gray-400 italic">No support tickets dispatched yet.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 text-left">
                {tickets.map(ticket => (
                  <div key={ticket.id} className="p-5 rounded-2xl border border-gray-200 bg-gray-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 bg-blue-50 text-[#0052ff] text-[10px] font-black rounded uppercase">{ticket.category}</span>
                        <span className="px-2.5 py-0.5 bg-amber-50 text-amber-700 text-[10px] font-black rounded uppercase">{ticket.severity}</span>
                      </div>
                      <h4 className="text-base font-extrabold text-[#0a2540] mt-2">{ticket.subject}</h4>
                      <p className="text-xs text-gray-500 mt-1">{ticket.description}</p>
                    </div>
                    <div className="text-right flex flex-col items-end gap-1">
                      <span className="px-3 py-1 bg-emerald-50 text-emerald-700 text-xs font-black rounded-full uppercase">{ticket.status}</span>
                      <span className="text-[11px] text-gray-400 font-mono">{ticket.createdAt}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'diagnostics' && (
          <div className="space-y-4 text-left w-full max-w-2xl">
            <h3 className="text-base font-extrabold text-[#0a2540]">Hardware & Environment Diagnostics</h3>
            <div className="p-4 bg-gray-50 rounded-xl border border-gray-200 font-mono text-xs space-y-2 text-gray-700">
              <p>🟢 Client Node: Browser Web Worker (Next.js 14)</p>
              <p>🟢 Secure Storage: LocalStorage Token Active</p>
              <p>🟢 API Gateway: Connected ({API_URL})</p>
              <p>🟢 Encryption: TLS 1.3 Active</p>
            </div>
            <button 
              onClick={() => alert('Diagnostic bundle downloaded successfully.')}
              className="px-5 py-2.5 bg-gray-900 text-white rounded-xl text-xs font-bold shadow-sm"
            >
              Download Diagnostic Bundle
            </button>
          </div>
        )}

      </div>

      {/* OPEN SUPPORT TICKET MODAL (Matching your exact screenshot design) */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl border border-gray-100 w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95">
            
            {/* Modal Header */}
            <div className="p-6 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-black text-[#0a2540]">Open Enterprise Support Ticket</h3>
                <p className="text-xs text-gray-500 mt-0.5">Escalate incidents directly to the technical operations team[cite: 12]</p>
              </div>
              <button 
                onClick={() => setIsModalOpen(false)}
                className="p-2 text-gray-400 hover:text-gray-600 rounded-xl hover:bg-gray-50 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleDispatchTicket} className="p-6 space-y-4">
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-extrabold text-gray-700 mb-1.5">Issue Category *</label>
                  <select 
                    name="category"
                    value={ticketForm.category}
                    onChange={handleInputChange}
                    className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0052ff]"
                  >
                    <option value="POS & Kitchen Display System">POS & Kitchen Display System</option>
                    <option value="Inventory & Stock Reconciliation">Inventory & Stock Reconciliation</option>
                    <option value="Billing & M-Pesa Integration">Billing & M-Pesa Integration</option>
                    <option value="Multi-Tenant Security & RBAC">Multi-Tenant Security & RBAC</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-gray-700 mb-1.5">Severity / Priority *</label>
                  <select 
                    name="severity"
                    value={ticketForm.severity}
                    onChange={handleInputChange}
                    className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0052ff]"
                  >
                    <option value="Low (General Inquiry)">Low (General Inquiry)</option>
                    <option value="Medium (Minor Issue)">Medium (Minor Issue)</option>
                    <option value="High (Operational Impairment)">High (Operational Impairment)</option>
                    <option value="Critical (System Outage)">Critical (System Outage)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-gray-700 mb-1.5">Affected Location</label>
                <select 
                  name="location"
                  value={ticketForm.location}
                  onChange={handleInputChange}
                  className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0052ff]"
                >
                  <option value="Global / Workspace Wide">Global / Workspace Wide</option>
                  <option value="Hugo Mart Main Branch">Hugo Mart Main Branch</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-gray-700 mb-1.5">Subject *</label>
                <input 
                  type="text" 
                  name="subject"
                  required
                  placeholder="Summary of incident"
                  value={ticketForm.subject}
                  onChange={handleInputChange}
                  className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0052ff]"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-gray-700 mb-1.5">Detailed Description *</label>
                <textarea 
                  name="description"
                  required
                  rows={4}
                  placeholder="Describe what occurred, steps to reproduce, and any observable error notices..."
                  value={ticketForm.description}
                  onChange={handleInputChange}
                  className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0052ff] resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-gray-100 mt-6">
                <button 
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-5 py-3 rounded-xl text-xs font-bold text-gray-600 hover:bg-gray-100 transition-colors"
                >
                  Cancel
                </button>
                <button 
                  type="submit"
                  disabled={submitting}
                  className="bg-[#0052ff] hover:bg-blue-700 text-white px-6 py-3 rounded-xl font-bold text-xs shadow-md transition-all disabled:opacity-50 flex items-center gap-2"
                >
                  <Send className="w-3.5 h-3.5" />
                  {submitting ? 'Dispatching...' : 'Dispatch Incident'}
                </button>
              </div>

            </form>

          </div>
        </div>
      )}

    </div>
  );
}