'use client';

import { useEffect, useState } from 'react';
import { ShieldCheck, Calendar, Loader2, ClipboardX } from 'lucide-react';

interface ComplianceEvent {
  id: number;
  eventType: string;
  status: string;
  createdAt: string;
}

export default function CompliancePage() {
  const [events, setEvents] = useState<ComplianceEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState(false);

  useEffect(() => {
    const fetchEvents = async () => {
      try {
        const token = localStorage.getItem('token');
        const userStr = localStorage.getItem('user');
        
        // Destroy any stale tenant ID lingering from a previous session
        localStorage.removeItem('tenantId');

        // Extract the TRUE tenant ID exclusively from the active user object
        let realTenantId = null;
        if (userStr) {
          try {
            const user = JSON.parse(userStr);
            realTenantId = user.tenantId || user.tenant_id;
          } catch (e) {
            console.error("User parsing failed");
          }
        }

        if (!token || !realTenantId) {
          setAuthError(true);
          setLoading(false);
          return;
        }

        const headers: HeadersInit = {
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': String(realTenantId) // Guaranteed new company
        };

        const response = await fetch('https://smartcare-flame-seven.vercel.app/api/compliance', {
          headers
        });
        
        if (!response.ok) {
          if (response.status === 401) setAuthError(true);
          throw new Error('Failed to fetch compliance events');
        }
        
        const rawData = await response.json();
        
        const formattedData = rawData.map((item: any, index: number) => ({
          id: item.id || index,
          eventType: item.event_type || item.eventType || 'Unknown Event',
          status: item.status || 'UNKNOWN',
          createdAt: item.date || item.created_at || item.createdAt || new Date().toISOString()
        }));

        setEvents(formattedData);
      } catch (error) {
        console.error('Error fetching compliance events:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchEvents();
  }, []);

  const getStatusBadge = (status: string) => {
    const s = status.toLowerCase();
    if (s === 'passed' || s === 'resolved' || s === 'active') {
      return 'bg-green-50 text-green-700 border-green-200/60 ring-green-600/20';
    }
    if (s.includes('pending')) {
      return 'bg-yellow-50 text-yellow-700 border-yellow-200/60 ring-yellow-600/20';
    }
    return 'bg-red-50 text-red-700 border-red-200/60 ring-red-600/20';
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'short', 
      day: 'numeric' 
    });
  };

  if (authError) {
    return (
      <div className="w-full h-screen flex flex-col items-center justify-center bg-gray-50 p-6">
        <ShieldCheck className="h-16 w-16 text-red-500 mb-4" />
        <h2 className="text-xl font-bold text-gray-900">Session Expired or Unauthorized</h2>
        <p className="text-gray-500 mt-2 text-center max-w-md">Please log out and log back in to re-establish your secure enterprise session.</p>
      </div>
    );
  }

  return (
    <div className="w-full h-full min-h-screen bg-gray-50/30">
      <div className="w-full max-w-[1600px] mx-auto animate-fadeIn p-4 sm:p-6 lg:p-8 space-y-6 sm:space-y-8">
        
        <div className="bg-white p-6 sm:p-8 rounded-2xl lg:rounded-3xl shadow-sm border border-gray-100 flex flex-col gap-2 relative overflow-hidden">
          <div className="absolute top-0 right-0 -mt-4 -mr-4 w-24 h-24 bg-[#366498]/5 rounded-full blur-2xl pointer-events-none"></div>
          
          <div className="flex items-center gap-3 sm:gap-4 relative z-10">
            <div className="p-2.5 bg-[#366498]/10 rounded-xl shadow-sm border border-[#366498]/10 hidden sm:flex">
              <ShieldCheck className="h-7 w-7 text-[#366498]" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-gray-900 tracking-tight">
                Compliance & Regulatory
              </h1>
              <p className="text-sm sm:text-base text-gray-500 mt-1.5 font-medium">
                Track regulatory checks, audits, and pharmacy board compliance events.
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl lg:rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
          
          {loading ? (
            <div className="px-4 py-24 sm:py-32 flex flex-col items-center justify-center text-center">
              <Loader2 className="h-10 w-10 animate-spin text-[#366498] mb-4" />
              <p className="text-base font-bold text-gray-700">Loading compliance records...</p>
              <p className="text-sm text-gray-400 mt-1">Establishing secure connection to regulatory logs</p>
            </div>
          ) : events.length === 0 ? (
            <div className="px-4 py-24 sm:py-32 flex flex-col items-center justify-center text-center">
              <div className="p-4 bg-gray-50 rounded-full mb-4">
                <ClipboardX className="h-10 w-10 text-gray-300" />
              </div>
              <p className="text-lg font-bold text-gray-800">No compliance events found</p>
              <p className="text-sm text-gray-500 mt-1 max-w-sm">
                There are currently no regulatory checks or board compliance records logged in the system.
              </p>
            </div>
          ) : (
            <>
              <div className="hidden md:block w-full overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-gray-50/90 backdrop-blur-sm border-b border-gray-200">
                    <tr>
                      <th className="px-6 lg:px-8 py-4 text-xs font-extrabold text-gray-500 uppercase tracking-wider w-1/4">Date</th>
                      <th className="px-6 lg:px-8 py-4 text-xs font-extrabold text-gray-500 uppercase tracking-wider w-1/2">Event Type</th>
                      <th className="px-6 lg:px-8 py-4 text-xs font-extrabold text-gray-500 uppercase tracking-wider w-1/4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 bg-white">
                    {events.map((event) => (
                      <tr key={event.id} className="hover:bg-gray-50/60 transition-colors group">
                        <td className="px-6 lg:px-8 py-5 whitespace-nowrap">
                          <div className="flex items-center gap-2 text-sm text-gray-600 font-medium">
                            <Calendar className="h-4 w-4 text-gray-400 group-hover:text-[#366498] transition-colors" />
                            {formatDate(event.createdAt)}
                          </div>
                        </td>
                        <td className="px-6 lg:px-8 py-5 text-sm font-bold text-gray-900 pr-4">
                          {event.eventType}
                        </td>
                        <td className="px-6 lg:px-8 py-5 whitespace-nowrap">
                          <span className={`px-3.5 py-1.5 inline-flex text-xs leading-none font-bold rounded-full border ring-1 ring-inset ${getStatusBadge(event.status)}`}>
                            {event.status.toUpperCase()}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="md:hidden flex flex-col divide-y divide-gray-100 w-full">
                {events.map((event) => (
                  <div key={event.id} className="p-5 hover:bg-gray-50/50 transition-colors flex flex-col gap-3">
                    <div className="flex justify-between items-start gap-4">
                      <h3 className="text-sm font-bold text-gray-900 leading-snug">
                        {event.eventType}
                      </h3>
                    </div>
                    <div className="flex items-center justify-between w-full mt-1">
                      <div className="flex items-center gap-1.5 text-xs text-gray-500 font-medium bg-gray-50 px-2.5 py-1 rounded-md border border-gray-100">
                        <Calendar className="h-3.5 w-3.5 text-gray-400" />
                        {formatDate(event.createdAt)}
                      </div>
                      <span className={`px-3 py-1 inline-flex text-[10px] sm:text-xs leading-none font-bold rounded-full border ring-1 ring-inset ${getStatusBadge(event.status)}`}>
                        {event.status.toUpperCase()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}