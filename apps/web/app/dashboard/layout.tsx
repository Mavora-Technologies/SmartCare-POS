'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(true);

  // Dynamic state for User & Branch
  const [userName, setUserName] = useState<string>('Loading...');
  const [userRole, setUserRole] = useState<string>('Staff');
  const [userInitials, setUserInitials] = useState<string>('--');
  const [branchName, setBranchName] = useState<string>('Loading...');

  useEffect(() => {
    const storedUser = typeof window !== 'undefined' ? localStorage.getItem('smartcare_user') : null;
    if (storedUser) {
      try {
        const userObj = JSON.parse(storedUser);
        
        const fName = userObj.firstName || userObj.name?.split(' ')[0] || 'Unknown';
        const lName = userObj.lastName || userObj.name?.split(' ').slice(1).join(' ') || '';
        const fullName = userObj.firstName && userObj.lastName 
          ? `${userObj.firstName} ${userObj.lastName}` 
          : (userObj.name || 'Unknown User');
        
        setUserName(fullName);
        setUserRole(userObj.role || 'Administrator');
        
        const initials = `${fName.charAt(0)}${lName ? lName.charAt(0) : ''}`.toUpperCase();
        setUserInitials(initials || 'U');
        
        setBranchName(userObj.branchName || userObj.branch || 'Unassigned Branch');
      } catch (e) {
        console.error('Failed to parse user data:', e);
      }
    } else {
      setUserName('Unknown User');
      setUserInitials('??');
      setBranchName('Unassigned Branch');
    }
  }, []);

  const navItems = [
    { name: 'Dashboard', href: '/dashboard' },
    { name: 'POS', href: '/dashboard/pos' },
    { name: 'Medicines', href: '/dashboard/medicines' },
    { 
      name: 'Inventory', 
      href: '/dashboard/inventory',
      subItems: [
        { name: 'Batch Tracking', href: '/dashboard/inventory' },
        { name: 'Receive Stock', href: '/dashboard/inventory/new' },
        { name: 'Stock Movements', href: '/dashboard/inventory/movements' },
        { name: 'Expiry Alerts', href: '/dashboard/inventory/expiry' },
      ]
    },
    { name: 'Prescriptions', href: '/dashboard/prescriptions' },
    { name: 'Purchasing', href: '/dashboard/purchasing' },
    { name: 'Insurance', href: '/dashboard/insurance' },
    { name: 'Shifts', href: '/dashboard/shifts' },
    { name: 'Reports', href: '/dashboard/reports' },
    { name: 'Analytics', href: '/dashboard/analytics' },
    { name: 'AI Insights', href: '/dashboard/ai' },
    { name: 'Customers', href: '/dashboard/customers' },
    { name: 'Audit', href: '/dashboard/audit' },
    { name: 'Compliance', href: '/dashboard/compliance' },
    { name: 'Payments', href: '/dashboard/payments' },
    { name: 'Notifications', href: '/dashboard/notifications' },
    { name: 'Settings', href: '/dashboard/settings' },
  ];

  const handleSignOut = () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('smartcare_user');
      localStorage.removeItem('smartcare_token');
    }
    router.push('/login');
  };

  return (
    <div className="min-h-screen bg-gray-50 flex w-full overflow-x-hidden">
      {mobileMenuOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 lg:hidden backdrop-blur-sm transition-opacity"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <aside className={`
        fixed inset-y-0 left-0 z-50 w-72 bg-gray-900 text-white flex flex-col shadow-2xl transition-transform duration-300 ease-in-out
        lg:translate-x-0 ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}
      `}>
        <div className="p-5 border-b border-gray-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="bg-white rounded-xl shadow-md p-1.5 flex items-center justify-center flex-shrink-0">
              <img 
                src="/logo/smartcare-logo.jpg" 
                alt="SmartCare POS Logo" 
                className="h-8 w-auto object-contain mix-blend-multiply contrast-125"
              />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white tracking-tight leading-tight">SmartCare-POS</h1>
              <p className="text-[11px] text-gray-400 font-medium">Pharmacy Platform</p>
            </div>
          </div>
          <button 
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden text-gray-400 hover:text-white p-1 rounded-lg hover:bg-gray-800"
          >
            ✕
          </button>
        </div>
        
        <nav className="flex-1 px-4 py-4 space-y-1.5 overflow-y-auto custom-scrollbar">
          {navItems.map((item) => {
            const isActive = pathname === item.href || (item.href !== '/dashboard' && pathname?.startsWith(`${item.href}/`));
            const isInventory = item.name === 'Inventory';

            return (
              <div key={item.name}>
                <Link
                  href={item.href}
                  onClick={() => {
                    if (isInventory) {
                      setInventoryOpen(!inventoryOpen);
                    } else {
                      setMobileMenuOpen(false);
                    }
                  }}
                  className={`flex items-center justify-between px-4 py-3 rounded-xl text-sm font-medium transition-colors ${
                    isActive || (isInventory && pathname?.startsWith('/dashboard/inventory'))
                      ? 'bg-blue-600 text-white shadow-md'
                      : 'text-gray-300 hover:bg-gray-800 hover:text-white'
                  }`}
                >
                  <span>{item.name}</span>
                  {item.subItems && (
                    <span className="text-xs">{inventoryOpen ? '▼' : '▶'}</span>
                  )}
                </Link>

                {/* Nested Inventory Sub-menu */}
                {isInventory && item.subItems && (
                  <div className="pl-6 py-1 space-y-1 border-l border-gray-800 ml-4 mt-1">
                    {item.subItems.map((sub) => {
                      const isSubActive = pathname === sub.href;
                      return (
                        <Link
                          key={sub.name}
                          href={sub.href}
                          onClick={() => setMobileMenuOpen(false)}
                          className={`block px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                            isSubActive ? 'bg-blue-500/20 text-blue-400' : 'text-gray-400 hover:text-white hover:bg-gray-800/50'
                          }`}
                        >
                          • {sub.name}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="p-4 border-t border-gray-800 bg-gray-900">
          <button
            onClick={handleSignOut}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold text-red-400 bg-red-500/10 hover:bg-red-500/20 transition-colors border border-red-500/20"
          >
            <span>🚪</span> Sign Out
          </button>
        </div>
      </aside>

      <main className="flex-1 lg:ml-72 flex flex-col min-h-screen w-full">
        <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-4 sm:px-8 sticky top-0 z-30 shadow-sm w-full">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl text-gray-600 hover:bg-gray-100 focus:outline-none"
              aria-label="Open Menu"
            >
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>

            <h2 className="text-base sm:text-lg font-bold text-gray-800 capitalize truncate">
              {pathname === '/dashboard' ? 'Executive Overview' : pathname?.split('/').pop()?.replace('-', ' ')}
            </h2>
          </div>
          
          <div className="flex items-center gap-3 sm:gap-6">
            <span className="hidden sm:inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
              Branch: {branchName}
            </span>

            <div className="flex items-center gap-3 pl-2 sm:pl-4 border-l border-gray-200">
              <div className="w-9 h-9 rounded-full bg-blue-600 flex items-center justify-center text-sm font-bold text-white shadow-sm flex-shrink-0">
                {userInitials}
              </div>
              <div className="hidden sm:block text-left">
                <p className="text-sm font-bold text-gray-900 leading-tight">{userName}</p>
                <p className="text-xs text-gray-500 font-medium capitalize">{userRole}</p>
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