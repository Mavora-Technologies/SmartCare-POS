'use client';

import { useState, useEffect, useCallback, JSX } from 'react';
import { apiClient } from '@/lib/apiClient';
import {
  Sparkles,
  Plus,
  SlidersHorizontal,
  ShieldAlert,
  HeartPulse,
  DollarSign,
  Send,
  Trash2,
  Loader2,
  AlertCircle,
} from 'lucide-react';

interface CopilotDomain {
  key: 'CROSS_OPERATIONAL' | 'EXPIRY_BATCH_RISK' | 'PATIENT_ADHERENCE' | 'TREASURY_MARGINS';
  label: string;
  shortTag: string;
  description: string;
  starterPrompts: string[];
}

interface AdvisorySession {
  id: number;
  domainKey: CopilotDomain['key'];
  title: string;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

interface EvidenceBadge {
  label: string;
  value: string;
}

interface AdvisoryMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  evidence: EvidenceBadge[];
  createdAt: string;
}

export default function PharmacyAiCopilotPage(): JSX.Element {
  const [domains, setDomains] = useState<CopilotDomain[]>([]);
  const [sessions, setSessions] = useState<AdvisorySession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);
  const [selectedDomain, setSelectedDomain] =
    useState<CopilotDomain['key']>('CROSS_OPERATIONAL');
  const [messages, setMessages] = useState<AdvisoryMessage[]>([]);

  const [promptInput, setPromptInput] = useState('');
  const [loadingWorkspace, setLoadingWorkspace] = useState(true);
  const [sendingPrompt, setSendingPrompt] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadWorkspace = useCallback(async (targetSessionId?: number | null) => {
    try {
      setLoadingWorkspace(true);
      setError(null);
      const query =
        targetSessionId && targetSessionId > 0 ? `?sessionId=${targetSessionId}` : '';
      const data = await apiClient(`/api/ai/copilot${query}`);
      if (data) {
        const domList: CopilotDomain[] = Array.isArray(data.domains) ? data.domains : [];
        setDomains(domList);
        const sessList: AdvisorySession[] = Array.isArray(data.sessions) ? data.sessions : [];
        setSessions(sessList);

        if (data.activeSession) {
          setActiveSessionId(Number(data.activeSession.id));
          setSelectedDomain(data.activeSession.domainKey || 'CROSS_OPERATIONAL');
          setMessages(Array.isArray(data.messages) ? data.messages : []);
        } else if (!targetSessionId) {
          setActiveSessionId(null);
          setMessages([]);
        }
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load SmartCare AI Copilot workspace.');
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  useEffect(() => {
    loadWorkspace(null);
  }, [loadWorkspace]);

  const handleNewAdvisorySession = async () => {
    try {
      setError(null);
      const res = await apiClient('/api/ai/copilot/sessions', {
        method: 'POST',
        body: JSON.stringify({
          domainKey: selectedDomain,
        }),
      });
      if (res?.session) {
        setActiveSessionId(Number(res.session.id));
        setMessages([]);
        setPromptInput('');
        await loadWorkspace(Number(res.session.id));
      }
    } catch (err: any) {
      setError(err.message || 'Failed to start new advisory session.');
    }
  };

  const handleSelectSession = async (sess: AdvisorySession) => {
    setActiveSessionId(sess.id);
    setSelectedDomain(sess.domainKey);
    await loadWorkspace(sess.id);
  };

  const handleDeleteSession = async (e: React.MouseEvent, sessionId: number) => {
    e.stopPropagation();
    try {
      await apiClient(`/api/ai/copilot/sessions/${sessionId}`, { method: 'DELETE' });
      if (activeSessionId === sessionId) {
        setActiveSessionId(null);
        setMessages([]);
      }
      await loadWorkspace(activeSessionId === sessionId ? null : activeSessionId);
    } catch (err: any) {
      setError(err.message || 'Failed to delete session.');
    }
  };

  const submitPromptText = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || sendingPrompt) return;

    try {
      setSendingPrompt(true);
      setError(null);
      setPromptInput('');

      const res = await apiClient('/api/ai/copilot/ask', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: activeSessionId,
          domainKey: selectedDomain,
          prompt: clean,
        }),
      });

      if (res) {
        const nextSessId = Number(res.sessionId);
        setActiveSessionId(nextSessId);
        setMessages((prev) => [
          ...prev,
          ...(res.userMessage ? [res.userMessage] : []),
          ...(res.assistantMessage ? [res.assistantMessage] : []),
        ]);
        await loadWorkspace(nextSessId);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to get AI Copilot response.');
    } finally {
      setSendingPrompt(false);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitPromptText(promptInput);
  };

  const currentDomainObj =
    domains.find((d) => d.key === selectedDomain) || {
      key: 'CROSS_OPERATIONAL' as const,
      label: 'Cross-Operational Strategy',
      shortTag: 'CROSS-OPERATIONAL STRATEGY',
      description: 'Pharmacy dispensing throughput, stock depletion alerts, and branch sales.',
      starterPrompts: [
        'Summarize pharmacy operations telemetry',
        'Which medicines are depleted or below reorder level?',
        'Audit batches expiring soon or already expired',
      ],
    };

  const renderDomainIcon = (key: CopilotDomain['key']) => {
    if (key === 'CROSS_OPERATIONAL') return <SlidersHorizontal className="w-4 h-4 shrink-0" />;
    if (key === 'EXPIRY_BATCH_RISK') return <ShieldAlert className="w-4 h-4 shrink-0" />;
    if (key === 'PATIENT_ADHERENCE') return <HeartPulse className="w-4 h-4 shrink-0" />;
    return <DollarSign className="w-4 h-4 shrink-0" />;
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-8 py-6 space-y-6 bg-[#f8fafc] min-h-screen font-sans animate-fadeIn">
      {/* Header Banner */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-gray-100 w-full">
        <div>
          <p className="text-[11px] font-bold text-gray-400 tracking-wide mb-1">
            Enterprise Control <span className="mx-1">&rsaquo;</span>{' '}
            <span className="text-[#041F56]">Copilot Strategic AI</span>
          </p>
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-6 h-6 text-[#0554F4] shrink-0" />
            <h1 className="text-2xl sm:text-3xl font-black text-[#041F56] tracking-tight">
              SmartCare Copilot &amp; Pharmacy AI Advisory
            </h1>
          </div>
          <p className="text-[#176E84] text-xs sm:text-sm mt-1">
            Tenant-grounded decision support: FEFO expiry &amp; batch risk, patient refill adherence, dispensing telemetry, and margin analytics.
          </p>
        </div>

        <button
          type="button"
          onClick={handleNewAdvisorySession}
          className="w-full lg:w-auto bg-[#0554F4] hover:bg-blue-700 text-white px-5 py-3 rounded-2xl text-xs font-bold shadow-md shadow-blue-500/20 transition-all inline-flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" /> New Advisory Session
        </button>
      </div>

      {/* Error Alert */}
      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-xs font-bold text-rose-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Two-Column Strategic Copilot Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 w-full items-start">
        {/* Left Sidebar: Strategic Reasoning Domain + Advisory Sessions History */}
        <div className="xl:col-span-4 space-y-5">
          <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100 space-y-3">
            <h2 className="text-[10px] font-black text-gray-400 uppercase tracking-wider">
              STRATEGIC REASONING DOMAIN
            </h2>

            <div className="space-y-2">
              {domains.map((dom) => {
                const active = dom.key === selectedDomain;
                return (
                  <button
                    key={dom.key}
                    type="button"
                    onClick={() => setSelectedDomain(dom.key)}
                    className={`w-full px-4 py-3 rounded-xl text-xs font-bold transition-all flex items-center gap-2.5 text-left ${
                      active
                        ? 'bg-[#0554F4] text-white shadow-md shadow-blue-500/20'
                        : 'bg-gray-50/80 hover:bg-gray-100 text-[#041F56]'
                    }`}
                  >
                    {renderDomainIcon(dom.key)}
                    <span className="truncate">{dom.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100 space-y-3 min-h-[240px]">
            <div className="flex justify-between items-center">
              <h2 className="text-[10px] font-black text-gray-400 uppercase tracking-wider">
                ADVISORY SESSIONS HISTORY
              </h2>
              <span className="text-[11px] font-mono font-bold text-gray-400">
                {sessions.length}
              </span>
            </div>

            {loadingWorkspace ? (
              <div className="py-12 text-center text-xs text-gray-400 animate-pulse">
                Loading advisory sessions...
              </div>
            ) : sessions.length === 0 ? (
              <div className="py-14 text-center text-xs text-gray-400 italic">
                No previous sessions found.
              </div>
            ) : (
              <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
                {sessions.map((sess) => {
                  const isCurrent = sess.id === activeSessionId;
                  return (
                    <div
                      key={sess.id}
                      onClick={() => handleSelectSession(sess)}
                      className={`p-3 rounded-2xl border cursor-pointer transition-all flex justify-between items-start gap-2 ${
                        isCurrent
                          ? 'bg-[#F5F8FE] border-[#0554F4]'
                          : 'bg-white border-gray-100 hover:bg-gray-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#041F56] truncate">{sess.title}</p>
                        <p className="text-[10px] font-mono text-gray-400 mt-0.5">
                          {sess.messageCount} msgs &bull;{' '}
                          {sess.updatedAt
                            ? new Date(sess.updatedAt).toLocaleDateString('en-KE')
                            : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => handleDeleteSession(e, sess.id)}
                        title="Delete session"
                        className="p-1 text-gray-400 hover:text-rose-600 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Main Panel: Conversation Stage + Composer */}
        <div className="xl:col-span-8 bg-white rounded-3xl shadow-sm border border-gray-100 flex flex-col min-h-[560px] overflow-hidden">
          <div className="flex-1 p-6 overflow-y-auto space-y-4">
            {messages.length === 0 ? (
              <div className="h-full min-h-[420px] flex flex-col items-center justify-center text-center px-4 space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-[#F5F8FE] border border-blue-100 text-[#0554F4] flex items-center justify-center">
                  <Sparkles className="w-6 h-6" />
                </div>
                <div className="space-y-1 max-w-md">
                  <h2 className="text-base font-black text-[#041F56]">
                    SmartCare Enterprise Copilot Ready
                  </h2>
                  <p className="text-xs text-gray-500">
                    Ask strategic inquiries regarding dispensing velocity, FEFO batch expiry risks, patient refill follow-ups, or margin telemetry.
                  </p>
                </div>

                <div className="flex flex-wrap justify-center gap-2.5 pt-1 max-w-2xl">
                  {currentDomainObj.starterPrompts.map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      disabled={sendingPrompt}
                      onClick={() => submitPromptText(starter)}
                      className="px-4 py-2 rounded-xl bg-gray-50 hover:bg-[#F5F8FE] text-gray-700 hover:text-[#0554F4] border border-gray-200 hover:border-blue-200 text-xs font-semibold transition-all disabled:opacity-50"
                    >
                      &ldquo;{starter}&rdquo;
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-3xl rounded-2xl px-4 py-3.5 text-xs leading-relaxed whitespace-pre-line ${
                          isUser
                            ? 'bg-[#0554F4] text-white font-medium'
                            : 'bg-gray-50 border border-gray-200/80 text-[#041F56]'
                        }`}
                      >
                        {msg.content}
                      </div>

                      {!isUser && Array.isArray(msg.evidence) && msg.evidence.length > 0 && (
                        <div className="flex flex-wrap gap-2 mt-2 max-w-3xl">
                          {msg.evidence.map((ev, i) => (
                            <span
                              key={i}
                              className="px-2.5 py-1 rounded-lg bg-[#F5F8FE] border border-blue-100 text-[10px] font-mono text-[#176E84]"
                            >
                              <strong>{ev.label}:</strong> {ev.value}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}

                {sendingPrompt && (
                  <div className="flex items-center gap-2 text-xs font-bold text-[#0554F4]">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Analyzing live tenant pharmacy telemetry...</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom Prompt Input Bar */}
          <form
            onSubmit={handleFormSubmit}
            className="p-4 border-t border-gray-100 bg-white flex items-center gap-3"
          >
            <input
              type="text"
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              placeholder={`Ask Copilot regarding ${currentDomainObj.shortTag}...`}
              className="flex-1 px-4 py-3 border border-gray-200 rounded-2xl text-xs font-medium text-gray-900 bg-gray-50/40 outline-none focus:ring-2 focus:ring-[#0554F4] focus:bg-white"
            />
            <button
              type="submit"
              disabled={!promptInput.trim() || sendingPrompt}
              className="px-5 py-3 bg-[#0554F4] hover:bg-blue-700 text-white rounded-2xl text-xs font-bold shadow-md shadow-blue-500/20 transition-all inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" /> Ask
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}