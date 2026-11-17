'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

  // SECURITY FIX: Purge stale enterprise data the moment the login page loads.
  // This guarantees that a new user will never inherit the previous user's Tenant ID.
  useEffect(() => {
    localStorage.removeItem('tenantId');
    localStorage.removeItem('branchId');
    localStorage.removeItem('user');
    localStorage.removeItem('smartcare_user');
    localStorage.removeItem('token');
    localStorage.removeItem('smartcare_token');
    
    // Nuke stale cookies just in case the edge middleware is holding onto them
    document.cookie = 'token=; path=/; expires=Thu, 01 Jan 1970 00:00:01 GMT;';
    document.cookie = 'smartcare_token=; path=/; expires=Thu, 01 Jan 1970 00:00:01 GMT;';
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!password || password.length < 8) {
      setError('Access Denied: Password must be at least 8 characters long.');
      return;
    }

    setLoading(true);
    
    try {
      const response = await fetch(`${API_URL}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Authentication failed');
      }

      // 1. Save strictly the NEW authenticated user data to LocalStorage
      localStorage.setItem('token', data.token);
      localStorage.setItem('smartcare_token', data.token);
      localStorage.setItem('smartcare_user', JSON.stringify(data.user));
      
      // Actively overwrite the tenantId with the new user's exact ID
      const activeTenantId = data.user?.tenantId || data.user?.tenant_id;
      if (activeTenantId) {
        localStorage.setItem('tenantId', String(activeTenantId));
      }

      // 2. VERY IMPORTANT: Securely Bake the Cookie for Cloudflare Edge Middleware!
      const isSecure = window.location.protocol === 'https:' ? 'Secure;' : '';
      document.cookie = `token=${data.token}; path=/; max-age=43200; SameSite=Lax; ${isSecure}`;
      document.cookie = `smartcare_token=${data.token}; path=/; max-age=43200; SameSite=Lax; ${isSecure}`;

      // 3. Strict Role-Based Redirection matching user specifications
      const userRole = (data.user?.role || '').toLowerCase();
      let defaultRedirect = '/dashboard';

      if (userRole === 'cashier') {
        defaultRedirect = '/dashboard/pos'; // Cashier lands on POS
      } else if (userRole === 'pharmacist') {
        defaultRedirect = '/dashboard/medicines'; // Pharmacist lands on Medicines
      } else {
        // Managers, Admins, and any elevated roles see the full Dashboard
        defaultRedirect = '/dashboard';
      }

      const redirectTo = searchParams?.get('redirect_to') || defaultRedirect;
      router.push(redirectTo);
      
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex bg-white font-sans selection:bg-[#366498] selection:text-white overflow-x-hidden relative">
      
      {/* Back to Home Button */}
      <div className="absolute top-6 left-6 lg:left-12 z-50">
        <Link href="/" className="inline-flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 rounded-full text-xs font-bold transition-all shadow-sm">
          <ArrowLeft className="w-4 h-4" /> Back to Home
        </Link>
      </div>

      <div className="hidden lg:flex lg:w-1/2 relative bg-[#071321] overflow-hidden flex-col justify-between p-12 lg:p-16 pt-24">
        <div 
          className="absolute inset-0 bg-cover bg-center opacity-85" 
          style={{ backgroundImage: `url('https://images.unsplash.com/photo-1587854692152-cbe660dbde88?q=80&w=1400&auto=format&fit=crop')` }}
        ></div>
        <div className="absolute inset-0 bg-gradient-to-t from-[#071321]/95 via-[#071321]/50 to-transparent"></div>

        <div className="relative z-10 flex items-center gap-3">
          <Link href="/" className="flex items-center gap-3.5 group">
            <div className="bg-white rounded-xl shadow-lg border border-white/20 p-1.5 flex items-center justify-center transition-transform group-hover:scale-105">
              <img 
                src="/logo/smartcare-logo.jpg" 
                alt="SmartCare POS Logo" 
                className="h-10 w-auto object-contain mix-blend-multiply contrast-125"
              />
            </div>
            <span className="text-white text-2xl font-black tracking-tight drop-shadow-md">
              SmartCare-POS
            </span>
          </Link>
        </div>

        <div className="relative z-10 max-w-xl space-y-4 pb-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#62C02A]/20 border border-[#62C02A]/40 text-[#62C02A] text-xs font-semibold">
            <span>🛡️ Enterprise-Grade Security</span>
          </div>
          <h2 className="text-4xl lg:text-5xl font-black text-white tracking-tight leading-[1.15] drop-shadow-md">
            The intelligent operating system for modern pharmacies.
          </h2>
          <p className="text-gray-200 text-sm lg:text-base leading-relaxed font-normal drop-shadow-sm">
            Manage your branches, sync inventory in real-time, and process transactions lightning-fast with strict role-based access.
          </p>
        </div>
      </div>

      <div className="w-full lg:w-1/2 flex items-center justify-center p-8 lg:p-16 bg-white pt-24">
        <div className="w-full max-w-md space-y-8">
          <div className="space-y-1.5">
            <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">Sign in to SmartCare-POS</h1>
            <p className="text-sm text-gray-500 font-normal">Enter your secure credentials to access your business workspace.</p>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-xs font-semibold">
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-5">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1.5">Email address</label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400 text-sm">✉️</span>
                <input 
                  type="email" 
                  required 
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 bg-[#8BCBF0]/15 border border-[#8BCBF0]/40 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#366498] focus:border-[#366498] outline-none transition-all shadow-sm" 
                  placeholder="e.g. user@company.com"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="block text-xs font-bold text-gray-700">Password</label>
                <Link href="/forgot-password" className="text-xs font-bold text-[#62C02A] hover:underline">
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400 text-sm">🔒</span>
                <input 
                  type="password" 
                  required 
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-10 pr-4 py-3 bg-[#8BCBF0]/15 border border-[#8BCBF0]/40 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#366498] focus:border-[#366498] outline-none transition-all shadow-sm" 
                  placeholder="Enter secure password"
                />
              </div>
            </div>

            <button 
              type="submit" 
              disabled={loading}
              className="w-full bg-[#62C02A] hover:bg-[#57ad25] text-white py-3.5 rounded-xl font-bold text-sm shadow-md transition-all disabled:opacity-50 flex items-center justify-center gap-2 mt-2"
            >
              {loading ? 'Authenticating...' : 'Sign in to Workspace →'}
            </button>
          </form>

          <div className="text-center mt-6 text-sm text-gray-600 font-medium">
            Don't have an account?{' '}
            <Link href="/register" className="text-[#366498] font-bold hover:underline transition-colors">
              Register here
            </Link>
          </div>
          
        </div>
      </div>
    </div>
  );
}