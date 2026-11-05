'use client';

import { useState, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Sidebar from './Sidebar';

// 1. GLOBAL SECURE FETCH INTERCEPTOR
if (typeof window !== 'undefined' && !(window as any).__fetchIntercepted) {
  const originalFetch = window.fetch;
  window.fetch = async (...args) => {
    let [resource, config] = args;
    const urlString = typeof resource === 'string' ? resource : (resource instanceof Request ? resource.url : '');
    
    if (urlString.includes('/api/') || urlString.includes('smartcare-flame-seven.vercel.app')) {
      const token = localStorage.getItem('smartcare_token') || localStorage.getItem('token');
      const tenantId = localStorage.getItem('tenantId') || '1';

      config = config || {};
      const newHeaders = new Headers(config.headers || {});
      
      if (token && !newHeaders.has('Authorization')) {
        newHeaders.set('Authorization', `Bearer ${token}`);
      }
      if (!newHeaders.has('x-tenant-id')) {
        newHeaders.set('x-tenant-id', tenantId);
      }
      config.headers = newHeaders;
    }
    return originalFetch(resource, config);
  };
  (window as any).__fetchIntercepted = true;
}

interface AuthProfile {
  id: number;
  firstName?: string;
  lastName?: string;
  name?: string;
  role?: string;
  branchName?: string;
  branch?: string;
  branchId?: number;
  tenantId?: number;
  profilePic?: string | null;
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  
  const [profile, setProfile] = useState<AuthProfile | null>(null);
  const [userName, setUserName] = useState<string>('Loading...');
  const [userRole, setUserRole] = useState<string>('Authorizing...');
  const [userInitials, setUserInitials] = useState<string>('--');
  const [branchName, setBranchName] = useState<string>('Loading Context...');

  // SECURE LOGOUT HANDLER
  const handleLogout = () => {
    // 1. Clear LocalStorage
    localStorage.removeItem('token');
    localStorage.removeItem('smartcare_token');
    localStorage.removeItem('smartcare_user');
    
    // 2. Clear Edge Middleware Cookies
    document.cookie = 'token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
    document.cookie = 'smartcare_token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
    
    // 3. Force Redirect to Login
    router.replace('/login');
  };

  useEffect(() => {
    let isMounted = true;

    const fetchActiveSession = async () => {
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') || localStorage.getItem('token') : null;
        
        // STATE A: No Token found client-side
        if (!token) {
          handleLogout();
          return;
        }

        // Sync token to cookie for Next.js Middleware edge protection
        document.cookie = `smartcare_token=${token}; path=/; max-age=43200; SameSite=Lax; ${window.location.protocol === 'https:' ? 'Secure' : ''}`;

        const cachedUserStr = typeof window !== 'undefined' ? localStorage.getItem('smartcare_user') : null;
        let userData: AuthProfile | null = null;
        let isNetworkError = false;

        // Verify session cryptographically with backend
        try {
          const res = await fetch('https://smartcare-flame-seven.vercel.app/api/auth/me', {
            headers: { 'x-tenant-id': '1' },
          });

          if (res.ok) {
            userData = await res.json();
            localStorage.setItem('smartcare_user', JSON.stringify(userData));
          } else if (res.status === 401 || res.status === 403) {
            // STATE C: Token expired or forged
            console.error('Session expired or invalid. Enforcing logout.');
            handleLogout();
            return;
          }
        } catch (fetchErr) {
          console.warn('Backend reachable check failed. Assuming network error.');
          isNetworkError = true;
        }

        // STATE F: Network Error Fallback (Only if previously validated cached user exists)
        if (!userData && isNetworkError && cachedUserStr) {
          try {
            userData = JSON.parse(cachedUserStr);
          } catch (e) {}
        }

        // NO FALLBACKS ALLOWED. If we cannot establish user identity, kill session.
        if (!userData) {
          setAuthError("Unable to verify secure session. Please sign in again.");
          setTimeout(handleLogout, 3000);
          return;
        }
        
        // Populate Secure Context
        if (isMounted && userData) {
          setProfile(userData);
          const fName = userData.firstName || userData.name?.split(' ')[0] || 'Pharmacy';
          const lName = userData.lastName || userData.name?.split(' ').slice(1).join(' ') || 'Admin';
          
          setUserName(userData.firstName && userData.lastName ? `${userData.firstName} ${userData.lastName}` : (userData.name || 'Pharmacy User'));
          setUserRole((userData.role || 'Cashier').replace(/_/g, ' '));
          setBranchName(userData.branchName || userData.branch || 'Central Pharmacy Store');
          setUserInitials(`${fName.charAt(0)}${lName ? lName.charAt(0) : ''}`.toUpperCase());
        }
      } catch (error: any) {
        console.error('Critical auth check failure:', error.message);
        handleLogout();
      } finally {
        if (isMounted) setLoadingAuth(false);
      }
    };

    fetchActiveSession();
    return () => { isMounted = false; };
  }, []);

  // STATE D: Professional Authentication Shield
  if (loadingAuth || authError) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center flex-col gap-5 w-full">
        {!authError ? (
          <>
            <div className="w-12 h-12 border-4 border-[#366498] border-t-transparent rounded-full animate-spin shadow-sm"></div>
            <p className="text-gray-600 font-bold text-sm tracking-wide">Securing Pharmacy Session...</p>
          </>
        ) : (
          <>
            <div className="w-12 h-12 bg-red-100 text-red-600 rounded-full flex items-center justify-center text-xl">!</div>
            <p className="text-red-600 font-bold text-sm tracking-wide">{authError}</p>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex w-full overflow-x-hidden">
      {mobileMenuOpen && (
        <div className="fixed inset-0 bg-black/50 z-40 lg:hidden backdrop-blur-sm transition-opacity" onClick={() => setMobileMenuOpen(false)} />
      )}

      <Sidebar mobileMenuOpen={mobileMenuOpen} setMobileMenuOpen={setMobileMenuOpen} />

      <main className="flex-1 lg:ml-[280px] flex flex-col min-h-screen w-full">
        <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-4 sm:px-8 sticky top-0 z-30 shadow-sm w-full transition-all">
          <div className="flex items-center gap-4">
            <button onClick={() => setMobileMenuOpen(true)} className="lg:hidden p-2 rounded-xl text-gray-600 hover:bg-gray-100">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
            </button>
            <h2 className="text-base sm:text-lg font-bold text-gray-800 capitalize truncate">
              {pathname === '/dashboard' ? 'Executive Overview' : pathname?.split('/').pop()?.replace(/-/g, ' ')}
            </h2>
          </div>
          
          <div className="flex items-center gap-4 sm:gap-6">
            <span className="hidden sm:inline-flex items-center px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 shadow-sm">
              Branch: {branchName}
            </span>

            <div className="flex items-center gap-3 pl-2 sm:pl-4 border-l border-gray-200">
              <div className="hidden sm:block text-right">
                <p className="text-sm font-black text-gray-900 leading-tight">{userName}</p>
                <p className="text-xs text-gray-500 font-bold capitalize">{userRole}</p>
              </div>
              
              <div className="w-10 h-10 rounded-full bg-[#366498] flex items-center justify-center text-sm font-black text-white shadow-sm flex-shrink-0 cursor-pointer hover:bg-[#2a4d75] transition-colors">
                {userInitials}
              </div>

              {/* LOGOUT BUTTON */}
              <button 
                onClick={handleLogout}
                className="ml-2 p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors group"
                title="Sign Out"
              >
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                </svg>
              </button>
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto bg-gray-50 p-4 sm:p-6 lg:p-8 w-full max-w-full">
          {children}
        </div>
      </main>
    </div>
  );
}