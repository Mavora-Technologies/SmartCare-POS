'use client';

import { useEffect, useState } from 'react';

interface ComplianceEvent {
  id: number;
  eventType: string;
  status: string;
  createdAt: string;
}

export default function CompliancePage() {
  const [events, setEvents] = useState<ComplianceEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchEvents = async () => {
      try {
        const response = await fetch('https://smartcare-flame-seven.vercel.app/api/compliance', {
          headers: { 'x-tenant-id': '1' },
        });
        
        if (!response.ok) throw new Error('Failed to fetch compliance events');
        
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
      return 'bg-green-100 text-green-800';
    }
    if (s.includes('pending')) {
      return 'bg-yellow-100 text-yellow-800';
    }
    return 'bg-red-100 text-red-800';
  };

  return (
    <div className="w-full animate-fadeIn p-4 sm:p-6 lg:p-8 space-y-6 sm:space-y-8">
      
      {/* Header Section */}
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl sm:text-3xl font-black text-gray-900 tracking-tight">Compliance & Regulatory</h1>
        <p className="text-sm sm:text-base text-gray-500">Track regulatory checks and pharmacy board compliance.</p>
      </div>

      {/* Table Container with Edge-to-Edge Responsive Scrolling */}
      <div className="bg-white rounded-2xl lg:rounded-3xl shadow-sm border border-gray-100 w-full overflow-hidden">
        <div className="w-full overflow-x-auto custom-scrollbar">
          <table className="w-full text-left border-collapse min-w-[600px]">
            <thead className="bg-gray-50/90 backdrop-blur-sm border-b border-gray-200">
              <tr>
                <th className="px-4 sm:px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">Date</th>
                <th className="px-4 sm:px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">Event Type</th>
                <th className="px-4 sm:px-6 py-4 text-xs font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap">Status</th>
              </tr>
            </thead>
            
            <tbody className="divide-y divide-gray-100 bg-white">
              {loading ? (
                <tr>
                  <td colSpan={3} className="px-4 sm:px-6 py-12 text-center text-sm font-medium text-gray-500">
                    <div className="flex items-center justify-center gap-3">
                      <div className="w-5 h-5 border-2 border-[#366498] border-t-transparent rounded-full animate-spin"></div>
                      Loading compliance events...
                    </div>
                  </td>
                </tr>
              ) : events.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-4 sm:px-6 py-16 text-center flex flex-col items-center justify-center">
                    <span className="text-4xl opacity-40 mb-3">📋</span>
                    <p className="text-base font-bold text-gray-700">No compliance events recorded.</p>
                    <p className="text-sm text-gray-400 mt-1">Pending events will appear here.</p>
                  </td>
                </tr>
              ) : (
                events.map((event) => (
                  <tr key={event.id} className="hover:bg-gray-50/50 transition-colors">
                    <td className="px-4 sm:px-6 py-4 sm:py-5 whitespace-nowrap text-sm text-gray-500">
                      {new Date(event.createdAt).toLocaleDateString(undefined, { 
                        year: 'numeric', month: 'short', day: 'numeric' 
                      })}
                    </td>
                    <td className="px-4 sm:px-6 py-4 sm:py-5 whitespace-nowrap text-sm font-bold text-gray-900">
                      {event.eventType}
                    </td>
                    <td className="px-4 sm:px-6 py-4 sm:py-5 whitespace-nowrap text-sm">
                      <span className={`px-3 py-1.5 inline-flex text-xs leading-none font-bold rounded-full border border-opacity-20 shadow-sm ${getStatusBadge(event.status)}`}>
                        {event.status.toUpperCase()}
                      </span>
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