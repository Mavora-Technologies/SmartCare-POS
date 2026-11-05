'use client';

import { useState, useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Sidebar from './Sidebar';

// 1. GLOBAL FETCH INTERCEPTOR (Moved OUTSIDE React lifecycle to kill the race condition)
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

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loadingAuth, setLoadingAuth] = useState(true);
  
  const [profile, setProfile] = useState<AuthProfile | null>(null);
  const [userName, setUserName] = useState<string>('Loading...');
  const [userRole, setUserRole] = useState<string>('Authorizing...');
  const [userInitials, setUserInitials] = useState<string>('--');
  const [branchName, setBranchName] = useState<string>('Loading Context...');

  useEffect(() => {
    let isMounted = true;

    const fetchActiveSession = async () => {
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') || localStorage.getItem('token') : null;
        const cachedUserStr = typeof window !== 'undefined' ? localStorage.getItem('smartcare_user') : null;
        
        let userData: AuthProfile | null = null;

        if (token) {
          try {
            const res = await fetch('https://smartcare-flame-seven.vercel.app/api/auth/me', {
              headers: { 
                'Authorization': `Bearer ${token}`,
                'x-tenant-id': '1' 
              },
            });

            if (res.ok) {
              userData = await res.json();
              if (typeof window !== 'undefined' && userData) {
                localStorage.setItem('smartcare_user', JSON.stringify(userData));
              }
            }
          } catch (fetchErr) {
            console.warn('Backend auth unreachable. Falling back to cached session.');
          }
        }

        if (!userData && cachedUserStr) {
          try {
            userData = JSON.parse(cachedUserStr);
          } catch (e) {}
        }

        if (!userData) {
          console.warn("No active session found. Using development fallback.");
          userData = {
            id: 1,
            name: 'Pharmacy Admin',
            role: 'Administrator',
            branchName: 'Central Pharmacy Store'
          };
        }
        
        if (isMounted && userData) {
          setProfile(userData);
          
          const fName = userData.firstName || userData.name?.split(' ')[0] || 'Pharmacy';
          const lName = userData.lastName || userData.name?.split(' ').slice(1).join(' ') || 'Admin';
          const fullName = userData.firstName && userData.lastName 
            ? `${userData.firstName} ${userData.lastName}` 
            : (userData.name || 'Pharmacy Admin');
          
          setUserName(fullName);
          setUserRole((userData.role || 'Administrator').replace(/_/g, ' '));
          setBranchName(userData.branchName || userData.branch || 'Central Pharmacy Store');

          const initials = `${fName.charAt(0)}${lName ? lName.charAt(0) : ''}`.toUpperCase();
          setUserInitials(initials || 'PA');
        }
      } catch (error: any) {
        console.warn('Authentication check failed:', error.message);
      } finally {
        if (isMounted) setLoadingAuth(false);
      }
    };

    fetchActiveSession();

    return () => {
      isMounted = false;
    };
  }, []);

  if (loadingAuth) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center flex-col gap-4 w-full">
        <div className="w-12 h-12 border-4 border-[#366498] border-t-transparent rounded-full animate-spin"></div>
        <p className="text-gray-500 font-medium font-mono text-sm">Authenticating Pharmacy Session...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex w-full overflow-x-hidden">
      {mobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 lg:hidden backdrop-blur-sm transition-opacity"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <Sidebar 
        mobileMenuOpen={mobileMenuOpen} 
        setMobileMenuOpen={setMobileMenuOpen} 
      />

      <main className="flex-1 lg:ml-[280px] flex flex-col min-h-screen w-full">
        <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-4 sm:px-8 sticky top-0 z-30 shadow-sm w-full transition-all">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl text-gray-600 hover:bg-gray-100 focus:outline-none"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>

            <h2 className="text-base sm:text-lg font-bold text-gray-800 capitalize truncate">
              {pathname === '/dashboard' ? 'Executive Overview' : pathname?.split('/').pop()?.replace(/-/g, ' ')}
            </h2>
          </div>
          
          <div className="flex items-center gap-3 sm:gap-6">
            <span className="hidden sm:inline-flex items-center px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 shadow-sm">
              Branch: {branchName}
            </span>

            <div className="flex items-center gap-3 pl-2 sm:pl-4 border-l border-gray-200">
              {profile?.profilePic ? (
                <img 
                  src={profile.profilePic} 
                  alt={userName} 
                  className="w-10 h-10 rounded-full border-2 border-gray-100 shadow-sm object-cover flex-shrink-0"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-[#366498] flex items-center justify-center text-sm font-black text-white shadow-sm flex-shrink-0">
                  {userInitials}
                </div>
              )}
              <div className="hidden sm:block text-left">
                <p className="text-sm font-black text-gray-900 leading-tight">{userName}</p>
                <p className="text-xs text-gray-500 font-bold capitalize">{userRole}</p>
              </div>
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