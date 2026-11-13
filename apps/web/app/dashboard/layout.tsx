'use client';

import { useState, useEffect, useRef } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import Sidebar from './Sidebar';
import { ShoppingBag, ChevronDown, Bell, Store, HelpCircle, LogOut, KeyRound, UserCog, Building2, X } from 'lucide-react';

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

  // Modal States
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [isNameModalOpen, setIsNameModalOpen] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalError, setModalError] = useState('');
  const [modalSuccess, setModalSuccess] = useState('');

  const [pwdData, setPwdData] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [nameData, setNameData] = useState({ firstName: '', lastName: '' });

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

  const getAuthHeaders = () => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('smartcare_token') : null;
    return {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
      'x-tenant-id': String(profile?.tenantId || '1')
    };
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(''); setModalSuccess('');
    
    if (pwdData.newPassword !== pwdData.confirmPassword) {
      setModalError('New passwords do not match.');
      return;
    }
    if (pwdData.newPassword.length < 8) {
      setModalError('New password must be at least 8 characters long.');
      return;
    }

    setModalLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/auth/change-password`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ currentPassword: pwdData.currentPassword, newPassword: pwdData.newPassword })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update password');
      
      setModalSuccess('Password successfully updated!');
      setTimeout(() => { setIsPasswordModalOpen(false); }, 2000);
    } catch (err: any) {
      setModalError(err.message);
    } finally {
      setModalLoading(false);
    }
  };

  const handleNameChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError(''); setModalSuccess('');
    setModalLoading(true);
    
    try {
      const res = await fetch(`${API_URL}/api/auth/update-profile`, {
        method: 'PUT',
        headers: getAuthHeaders(),
        body: JSON.stringify({ firstName: nameData.firstName, lastName: nameData.lastName })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update profile');
      
      const fName = nameData.firstName.trim();
      const lName = nameData.lastName.trim();
      setUserName(fName);
      setUserFullName(`${fName} ${lName}`);
      setUserInitials(`${fName.charAt(0)}${lName ? lName.charAt(0) : ''}`.toUpperCase());

      if (profile) {
        const updatedProfile = { ...profile, firstName: fName, lastName: lName, name: `${fName} ${lName}` };
        setProfile(updatedProfile);
        localStorage.setItem('smartcare_user', JSON.stringify(updatedProfile));
      }

      setModalSuccess('Profile name successfully updated!');
      setTimeout(() => { setIsNameModalOpen(false); }, 2000);
    } catch (err: any) {
      setModalError(err.message);
    } finally {
      setModalLoading(false);
    }
  };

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

                    <button 
                      onClick={() => {
                        setIsPasswordModalOpen(true);
                        setUserMenuOpen(false);
                        setModalError(''); setModalSuccess('');
                        setPwdData({ currentPassword: '', newPassword: '', confirmPassword: '' });
                      }} 
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                      <KeyRound className="w-4 h-4 text-gray-400" /> Change Password
                    </button>
                    
                    <button 
                      onClick={() => {
                        setIsNameModalOpen(true);
                        setUserMenuOpen(false);
                        setModalError(''); setModalSuccess('');
                        setNameData({ 
                          firstName: profile?.firstName || profile?.name?.split(' ')[0] || '', 
                          lastName: profile?.lastName || profile?.name?.split(' ').slice(1).join(' ') || '' 
                        });
                      }} 
                      className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold text-gray-700 hover:bg-gray-50 transition-colors"
                    >
                      <UserCog className="w-4 h-4 text-gray-400" /> Change Name & Username
                    </button>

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

      {/* --- Change Password Modal --- */}
      {isPasswordModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in">
          <form onSubmit={handlePasswordChange} className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden slide-in-from-bottom-4 animate-in">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
              <div>
                <h3 className="text-lg font-black text-gray-900">Change Password</h3>
                <p className="text-xs text-gray-500 mt-0.5">Secure your enterprise account credentials.</p>
              </div>
              <button type="button" onClick={() => setIsPasswordModalOpen(false)} className="text-gray-400 hover:text-gray-700 p-2 rounded-full hover:bg-gray-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              {modalError && <div className="p-3 bg-red-50 text-red-700 text-xs font-bold rounded-xl border border-red-100">{modalError}</div>}
              {modalSuccess && <div className="p-3 bg-emerald-50 text-emerald-700 text-xs font-bold rounded-xl border border-emerald-100">{modalSuccess}</div>}
              
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">Current Password</label>
                <input required type="password" value={pwdData.currentPassword} onChange={e => setPwdData({...pwdData, currentPassword: e.target.value})} className="w-full border border-gray-200 px-4 py-2.5 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-[#0052FF]" placeholder="Enter current password" />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">New Password</label>
                <input required type="password" value={pwdData.newPassword} onChange={e => setPwdData({...pwdData, newPassword: e.target.value})} className="w-full border border-gray-200 px-4 py-2.5 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-[#0052FF]" placeholder="Min 8 characters" />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">Confirm New Password</label>
                <input required type="password" value={pwdData.confirmPassword} onChange={e => setPwdData({...pwdData, confirmPassword: e.target.value})} className="w-full border border-gray-200 px-4 py-2.5 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-[#0052FF]" placeholder="Retype new password" />
              </div>
            </div>
            <div className="p-4 border-t border-gray-100 flex gap-3 bg-gray-50">
              <button type="button" onClick={() => setIsPasswordModalOpen(false)} className="flex-1 px-4 py-2.5 bg-white border border-gray-200 text-gray-700 font-bold text-sm rounded-xl hover:bg-gray-50">Cancel</button>
              <button type="submit" disabled={modalLoading || !!modalSuccess} className="flex-1 px-4 py-2.5 bg-[#0052FF] hover:bg-blue-700 text-white font-bold text-sm rounded-xl shadow-md disabled:opacity-50 transition-colors">
                {modalLoading ? 'Updating...' : 'Save Password'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* --- Change Name Modal --- */}
      {isNameModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4 animate-in fade-in">
          <form onSubmit={handleNameChange} className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden slide-in-from-bottom-4 animate-in">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
              <div>
                <h3 className="text-lg font-black text-gray-900">Change Name & Username</h3>
                <p className="text-xs text-gray-500 mt-0.5">Update how you appear across the system.</p>
              </div>
              <button type="button" onClick={() => setIsNameModalOpen(false)} className="text-gray-400 hover:text-gray-700 p-2 rounded-full hover:bg-gray-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              {modalError && <div className="p-3 bg-red-50 text-red-700 text-xs font-bold rounded-xl border border-red-100">{modalError}</div>}
              {modalSuccess && <div className="p-3 bg-emerald-50 text-emerald-700 text-xs font-bold rounded-xl border border-emerald-100">{modalSuccess}</div>}
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">First Name</label>
                  <input required type="text" value={nameData.firstName} onChange={e => setNameData({...nameData, firstName: e.target.value})} className="w-full border border-gray-200 px-4 py-2.5 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-[#0052FF]" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">Last Name</label>
                  <input required type="text" value={nameData.lastName} onChange={e => setNameData({...nameData, lastName: e.target.value})} className="w-full border border-gray-200 px-4 py-2.5 rounded-xl text-sm font-medium outline-none focus:ring-2 focus:ring-[#0052FF]" />
                </div>
              </div>
              
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5 flex justify-between">
                  <span>Work Email</span>
                  <span className="text-[10px] text-gray-400 font-normal uppercase bg-gray-100 px-2 py-0.5 rounded">Locked</span>
                </label>
                <input type="email" value={userEmail} disabled className="w-full border border-gray-100 bg-gray-50 text-gray-400 cursor-not-allowed px-4 py-2.5 rounded-xl text-sm font-medium outline-none" />
                <p className="text-[10px] text-gray-400 mt-1.5">Email addresses are locked to your enterprise directory. Contact your administrator to request a change.</p>
              </div>
            </div>
            <div className="p-4 border-t border-gray-100 flex gap-3 bg-gray-50">
              <button type="button" onClick={() => setIsNameModalOpen(false)} className="flex-1 px-4 py-2.5 bg-white border border-gray-200 text-gray-700 font-bold text-sm rounded-xl hover:bg-gray-50">Cancel</button>
              <button type="submit" disabled={modalLoading || !!modalSuccess} className="flex-1 px-4 py-2.5 bg-[#0052FF] hover:bg-blue-700 text-white font-bold text-sm rounded-xl shadow-md disabled:opacity-50 transition-colors">
                {modalLoading ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}