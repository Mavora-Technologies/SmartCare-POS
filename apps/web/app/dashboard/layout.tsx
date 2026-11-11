'use client';

import { useState, useEffect, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import Sidebar from './Sidebar';
import { ShoppingBag, ChevronDown, Bell, Building2, Store, HelpCircle, LogOut } from 'lucide-react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

if (typeof window !== 'undefined' && !(window as any).__fetchIntercepted) {
  const originalFetch = window.fetch;
  window.fetch = async (...args) => {
    let [resource, config] = args;
    const urlString = typeof resource === 'string' ? resource : (resource instanceof Request ? resource.url : '');
    
    if (urlString.includes('/api/') || urlString.includes(API_URL.replace('https://', '').replace('http://', ''))) {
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
  email?: string;
  name?: string;
  role?: string;
  branchName?: string;
  branch?: string;
  branchId?: number;
  tenantId?: number;
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isCollapsed, setIsCollapsed] = useState(false);
  
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  
  const [profile, setProfile] = useState<AuthProfile | null>(null);
  const [userName, setUserName] = useState<string>('Loading...');
  const [userFullName, setUserFullName] = useState<string>('Loading...');
  const [userEmail, setUserEmail] = useState<string>('');
  
  // Display Role vs Raw Role
  const [userRole, setUserRole] = useState<string>('...');
  const [rawRole, setRawRole] = useState<string>('cashier'); // Passed to sidebar for RBAC
  
  const [userInitials, setUserInitials] = useState<string>('--');
  const [branchName, setBranchName] = useState<string>('Loading Context...');

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('smartcare_token');
    localStorage.removeItem('smartcare_user');
    document.cookie = 'token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
    document.cookie = 'smartcare_token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
    router.replace('/login');
  };

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    let isMounted = true;

    const fetchActiveSession = async () => {
      try {
        const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') || localStorage.getItem('token') : null;
        if (!token) { handleLogout(); return; }

        document.cookie = `smartcare_token=${token}; path=/; max-age=43200; SameSite=Lax; ${window.location.protocol === 'https:' ? 'Secure' : ''}`;

        const cachedUserStr = typeof window !== 'undefined' ? localStorage.getItem('smartcare_user') : null;
        let userData: AuthProfile | null = null;
        let isNetworkError = false;

        try {
          const res = await fetch(`${API_URL}/api/auth/me`, {
            headers: { 'x-tenant-id': '1' },
          });

          if (res.ok) {
            userData = await res.json();
            if (userData?.name === 'Authenticated User' && cachedUserStr) {
              const cache = JSON.parse(cachedUserStr);
              if (cache.firstName) userData = cache;
            }
            localStorage.setItem('smartcare_user', JSON.stringify(userData));
          } else if (res.status === 401 || res.status === 403) {
            handleLogout(); return;
          }
        } catch (fetchErr) {
          isNetworkError = true;
        }

        if (!userData && isNetworkError && cachedUserStr) {
          try { userData = JSON.parse(cachedUserStr); } catch (e) {}
        }

        if (!userData) {
          setAuthError("Unable to verify secure session. Please sign in again.");
          setTimeout(handleLogout, 3000);
          return;
        }
        
        if (isMounted && userData) {
          setProfile(userData);
          const fName = userData.firstName || userData.name?.split(' ')[0] || 'Pharmacy';
          const lName = userData.lastName || userData.name?.split(' ').slice(1).join(' ') || 'User';
          
          setUserName(fName); 
          setUserFullName(`${fName} ${lName}`); 
          setUserEmail(userData.email || '');
          
          // Securely set roles
          const dbRole = (userData.role || 'cashier').toLowerCase();
          setRawRole(dbRole);
          setUserRole(dbRole.toUpperCase().replace(/_/g, ' '));
          
          setBranchName(userData.branchName || userData.branch || 'Main Branch');
          setUserInitials(`${fName.charAt(0)}${lName ? lName.charAt(0) : ''}`.toUpperCase());
        }
      } catch (error: any) {
        handleLogout();
      } finally {
        if (isMounted) setLoadingAuth(false);
      }
    };

    fetchActiveSession();
    return () => { isMounted = false; };
  }, []);

  if (loadingAuth || authError) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center flex-col gap-5 w-full">
        {!authError ? (
          <>
            <div className="w-12 h-12 border-4 border-[#0052FF] border-t-transparent rounded-full animate-spin shadow-sm"></div>
            <p className="text-gray-600 font-bold text-sm tracking-wide">Securing Pharmacy Session...</p>
          </>
        ) : (
          <>
            <div className="w-12 h-12 bg-red-100 text-red-600 rounded-full flex items-center justify-center text-xl font-bold">!</div>
            <p className="text-red-600 font-bold text-sm tracking-wide">{authError}</p>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f7fa] flex w-full overflow-x-hidden font-sans">
      {mobileMenuOpen && (
        <div className="fixed inset-0 bg-black/50 z-40 lg:hidden backdrop-blur-sm transition-opacity" onClick={() => setMobileMenuOpen(false)} />
      )}

      {/* Passing the secure rawRole down to the sidebar */}
      <Sidebar 
        mobileMenuOpen={mobileMenuOpen} 
        setMobileMenuOpen={setMobileMenuOpen} 
        isCollapsed={isCollapsed}
        setIsCollapsed={setIsCollapsed}
        userRole={rawRole}
      />

      <main className={`flex-1 transition-all duration-300 ease-in-out flex flex-col min-h-screen w-full ${isCollapsed ? 'lg:ml-[80px]' : 'lg:ml-[280px]'}`}>
        
        <header className="h-[72px] bg-white border-b border-gray-200 flex items-center justify-between px-4 sm:px-6 sticky top-0 z-30 w-full">
          <div className="flex items-center gap-4">
            <button onClick={() => setMobileMenuOpen(true)} className="lg:hidden p-2 rounded-xl text-gray-600 hover:bg-gray-100">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
            </button>
            <h2 className="hidden md:block text-lg font-extrabold text-[#0a2540] capitalize truncate">
              {pathname === '/dashboard' ? 'Executive Overview' : pathname?.split('/').pop()?.replace(/-/g, ' ')}
            </h2>
          </div>
          
          <div className="flex items-center gap-3 sm:gap-5">
            <Link href="/dashboard/pos" className="hidden sm:flex items-center gap-2 bg-[#0052ff] hover:bg-blue-700 text-white px-4 py-2 rounded-full font-bold text-sm transition-colors shadow-sm">
              <ShoppingBag className="w-4 h-4" /> Open POS
            </Link>

            <button className="hidden sm:flex items-center gap-2 px-4 py-2 rounded-full border border-gray-200 bg-white hover:bg-gray-50 transition-colors">
              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
              <Store className="w-4 h-4 text-[#0052ff]" />
              <span className="text-sm font-bold text-[#0a2540]">{branchName}</span>
              <ChevronDown className="w-4 h-4 text-gray-400" />
            </button>

            <button className="p-2 text-gray-400 hover:text-[#0a2540] transition-colors relative">
              <Bell className="w-5 h-5" />
              <span className="absolute top-1.5 right-2 w-2 h-2 bg-red-500 rounded-full border-2 border-white"></span>
            </button>

            <div className="relative" ref={userMenuRef}>
              <button onClick={() => setUserMenuOpen(!userMenuOpen)} className="flex items-center gap-3 pl-2 pr-3 py-1.5 border-2 border-transparent hover:border-gray-100 rounded-full transition-all focus:outline-none">
                <div className="w-10 h-10 rounded-full bg-[#0052ff] flex items-center justify-center text-sm font-black text-white shadow-sm shrink-0">
                  {userInitials}
                </div>
                <div className="hidden sm:flex flex-col items-start mr-1">
                  <span className="text-sm font-bold text-[#0a2540] leading-none">{userName}</span>
                  <span className="text-[10px] font-bold text-gray-400 mt-1">{userRole}</span>
                </div>
                <ChevronDown className="hidden sm:block w-4 h-4 text-gray-400" />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl shadow-xl border border-gray-100 overflow-hidden z-50 animate-in fade-in slide-in-from-top-2">
                  <div className="p-4 border-b border-gray-100">
                    <p className="text-sm font-bold text-[#0a2540]">{userFullName}</p>
                    <p className="text-xs font-medium text-gray-500 mt-0.5">{userEmail}</p>
                    <div className="mt-2 inline-flex">
                      <span className="px-2 py-0.5 bg-blue-50 text-[#0052ff] text-[10px] font-black rounded uppercase tracking-wider">{userRole}</span>
                    </div>
                  </div>
                  
                  {/* Hide Settings for Cashiers inside the dropdown */}
                  <div className="p-2">
                    {rawRole !== 'cashier' && (
                      <>
                        <Link href="/dashboard/settings" onClick={() => setUserMenuOpen(false)} className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold text-gray-700 hover:bg-gray-50 transition-colors">
                          <Building2 className="w-4 h-4 text-gray-400" /> Business Profile
                        </Link>
                        <Link href="/dashboard/settings/branches" onClick={() => setUserMenuOpen(false)} className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold text-gray-700 hover:bg-gray-50 transition-colors">
                          <Store className="w-4 h-4 text-gray-400" /> Locations & Outlets
                        </Link>
                      </>
                    )}
                    <Link href="/dashboard/support" onClick={() => setUserMenuOpen(false)} className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold text-gray-700 hover:bg-gray-50 transition-colors">
                      <HelpCircle className="w-4 h-4 text-gray-400" /> Documentation & Support
                    </Link>
                  </div>
                  <div className="p-2 border-t border-gray-100">
                    <button onClick={handleLogout} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold text-red-600 hover:bg-red-50 transition-colors">
                      <LogOut className="w-4 h-4 text-red-500" /> Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto bg-[#f4f7fa] p-4 sm:p-6 lg:p-8 w-full max-w-full">
          {children}
        </div>
      </main>
    </div>
  );
}