'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Clock, User, Mail, DollarSign, Calendar } from 'lucide-react';

export default function StartShiftPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // User and Shift Form State
  const [formData, setFormData] = useState({
    userId: '1',
    userName: '',
    userEmail: '',
    clockInTime: '',
    expectedClockOutTime: '',
    openingCash: '',
    closingCash: '' // Expected/Target or initial closing cash placeholder
  });

  useEffect(() => {
    // Automatically retrieve logged-in user profile details from localStorage
    const storedUser = typeof window !== 'undefined' ? localStorage.getItem('smartcare_user') : null;
    
    const now = new Date();
    // Default clock-in time formatted for datetime-local input
    const formattedNow = now.toISOString().slice(0, 16);
    
    // Default expected clock out 8 hours later
    const defaultOut = new Date(now.getTime() + 8 * 60 * 60 * 1000);
    const formattedOut = defaultOut.toISOString().slice(0, 16);

    if (storedUser) {
      try {
        const userObj = JSON.parse(storedUser);
        const fullName = userObj.firstName && userObj.lastName 
          ? `${userObj.firstName} ${userObj.lastName}` 
          : (userObj.name || 'Valary Cheptei');
        
        setFormData({
          userId: String(userObj.id || '1'),
          userName: fullName,
          userEmail: userObj.email || 'valary@mavoratech.com',
          clockInTime: formattedNow,
          expectedClockOutTime: formattedOut,
          openingCash: '',
          closingCash: ''
        });
      } catch (e) {
        setFormData(prev => ({
          ...prev,
          userName: 'Valary Cheptei',
          userEmail: 'valary@mavoratech.com',
          clockInTime: formattedNow,
          expectedClockOutTime: formattedOut
        }));
      }
    } else {
      setFormData(prev => ({
        ...prev,
        userName: 'Valary Cheptei',
        userEmail: 'valary@mavoratech.com',
        clockInTime: formattedNow,
        expectedClockOutTime: formattedOut
      }));
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const response = await fetch('https://smartcare-flame-seven.vercel.app/api/shifts/start', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-tenant-id': '1',
        },
        body: JSON.stringify({
          userId: parseInt(formData.userId) || 1,
          userName: formData.userName,
          email: formData.userEmail,
          clockInTime: formData.clockInTime,
          expectedClockOutTime: formData.expectedClockOutTime,
          openingCash: parseFloat(formData.openingCash) || 0,
          closingCash: parseFloat(formData.closingCash) || 0
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to start shift');
      }
      
      router.push('/dashboard/shifts');
    } catch (err: any) {
      setError(err.message || 'An error occurred while starting the shift.');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  return (
    <div className="p-6 sm:p-8 max-w-3xl mx-auto space-y-6">
      <div className="flex items-center gap-3 bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
        <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
          <Clock className="h-7 w-7" />
        </div>
        <div>
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">Start Cashier Shift</h1>
          <p className="text-sm text-slate-500 font-medium mt-0.5">Verify user details, schedule hours, and record till cash.</p>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded-xl text-sm font-bold text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="bg-white p-6 sm:p-8 rounded-3xl shadow-sm border border-slate-100 space-y-6">
        
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          {/* User Name */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <User className="h-4 w-4 text-slate-400" /> Cashier Name
            </label>
            <input 
              required 
              type="text" 
              name="userName" 
              value={formData.userName} 
              onChange={handleChange}
              className="w-full border border-slate-200 rounded-xl p-3.5 bg-slate-50 text-slate-900 font-bold text-sm outline-none" 
              readOnly
            />
          </div>

          {/* User Email */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Mail className="h-4 w-4 text-slate-400" /> Email Address
            </label>
            <input 
              required 
              type="email" 
              name="userEmail" 
              value={formData.userEmail} 
              onChange={handleChange}
              className="w-full border border-slate-200 rounded-xl p-3.5 bg-slate-50 text-slate-900 font-bold text-sm outline-none" 
              readOnly
            />
          </div>

          {/* Clock In Time */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-slate-400" /> Clock-In Time *
            </label>
            <input 
              required 
              type="datetime-local" 
              name="clockInTime" 
              value={formData.clockInTime} 
              onChange={handleChange}
              className="w-full border border-slate-200 rounded-xl p-3.5 text-slate-900 font-semibold text-sm focus:ring-2 focus:ring-blue-600 outline-none" 
            />
          </div>

          {/* Expected Clock Out Time */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-slate-400" /> Expected Clock-Out Time *
            </label>
            <input 
              required 
              type="datetime-local" 
              name="expectedClockOutTime" 
              value={formData.expectedClockOutTime} 
              onChange={handleChange}
              className="w-full border border-slate-200 rounded-xl p-3.5 text-slate-900 font-semibold text-sm focus:ring-2 focus:ring-blue-600 outline-none" 
            />
          </div>

          {/* Opening Cash */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <DollarSign className="h-4 w-4 text-emerald-500" /> Opening Cash Balance (KES) *
            </label>
            <input 
              required 
              type="number" 
              step="0.01"
              min="0"
              name="openingCash" 
              value={formData.openingCash} 
              onChange={handleChange}
              placeholder="e.g. 5000"
              className="w-full border border-slate-200 rounded-xl p-3.5 text-slate-900 font-bold text-sm focus:ring-2 focus:ring-blue-600 outline-none" 
            />
          </div>

          {/* Expected / Target Closing Cash */}
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2 flex items-center gap-1.5">
              <DollarSign className="h-4 w-4 text-blue-500" /> Estimated Closing Cash (KES)
            </label>
            <input 
              type="number" 
              step="0.01"
              min="0"
              name="closingCash" 
              value={formData.closingCash} 
              onChange={handleChange}
              placeholder="Optional target count"
              className="w-full border border-slate-200 rounded-xl p-3.5 text-slate-900 font-bold text-sm focus:ring-2 focus:ring-blue-600 outline-none" 
            />
          </div>
        </div>

        <div className="flex justify-end space-x-3 pt-6 border-t border-slate-100">
          <button 
            type="button" 
            onClick={() => router.push('/dashboard/shifts')}
            className="px-6 py-3 text-sm font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
          >
            Cancel
          </button>
          <button 
            type="submit" 
            disabled={loading}
            className="px-6 py-3 text-sm font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-md shadow-blue-600/20 disabled:opacity-50 transition-all"
          >
            {loading ? 'Starting Shift...' : 'Confirm & Start Shift'}
          </button>
        </div>
      </form>
    </div>
  );
}