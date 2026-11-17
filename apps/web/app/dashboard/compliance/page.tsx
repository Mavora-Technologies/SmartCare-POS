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
        
        // Safely map snake_case SQL response to camelCase React interface
        const formattedData = rawData.map((item: any, index: number) => ({
          id: item.id || index, // Fallback to index if id wasn't selected in SQL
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
    <div className="p-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Compliance & Regulatory</h1>
        <p className="text-gray-500 text-sm mt-1">Track regulatory checks and pharmacy board compliance</p>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Event Type</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {loading ? (
              <tr>
                <td colSpan={3} className="px-6 py-8 text-center text-sm text-gray-500">Loading compliance events...</td>
              </tr>
            ) : events.length === 0 ? (
              <tr>
                <td colSpan={3} className="px-6 py-8 text-center text-sm text-gray-500">No compliance events recorded.</td>
              </tr>
            ) : (
              events.map((event) => (
                <tr key={event.id} className="hover:bg-gray-50">
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {new Date(event.createdAt).toLocaleDateString(undefined, { 
                      year: 'numeric', month: 'short', day: 'numeric' 
                    })}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                    {event.eventType}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm">
                    <span className={`px-3 py-1 inline-flex text-xs leading-5 font-bold rounded-full ${getStatusBadge(event.status)}`}>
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
  );
}