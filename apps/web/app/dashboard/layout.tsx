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
  const [procurementOpen, setProcurementOpen] = useState(true);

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
        setBranchName(userObj.branchName || userObj.branch || 'Central Pharmacy Store');
      } catch (e) {
        console.error('Failed to parse user data:', e);
      }
    } else {
      setUserName('Pharmacy Staff');
      setUserInitials('PS');
      setBranchName('Central Pharmacy Store');
    }
  }, []);

  // Icon Helper Function for clean inline SVGs matching the enterprise look
  const getIcon = (name: string) => {
    switch (name) {
      case 'Inventory Central': return <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>;
      case 'Stock Items Directory': return <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" /></svg>;
      case 'Stock Movements': return <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>;
      case 'Physical Audits': return <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" /></svg>;
      case 'Branch Transfers': return <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" /></svg>;
      case 'Batches & Expirations': return <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>;
      case 'Reorder Suggestions': return <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" /></svg>;
      case 'Wastage & Spoilage': return <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>;
      case 'Approved Suppliers': return <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>;
      case 'Purchase Requests': return <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>;
      case 'Purchase Orders': return <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 14v3m4-3v3m4-3v3M3 21h18M3 10h18M3 7l9-4 9 4M4 10h16v11H4V10z" /></svg>;
      case 'Goods Inward (GRN)': return <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" /></svg>;
      case 'Supplier Invoices': return <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z" /></svg>;
      case 'Supplier Returns': return <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 15v-1a4 4 0 00-4-4H8m0 0l3 3m-3-3l3-3m9 14V5a2 2 0 00-2-2H6a2 2 0 00-2 2v16l4-2 4 2 4-2 4 2z" /></svg>;
      default: return <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>;
    }
  };

  const navItems = [
    { name: 'Dashboard', href: '/dashboard' },
    { name: 'POS', href: '/dashboard/pos' },
    { name: 'Medicines', href: '/dashboard/medicines' },
    { 
      name: 'Inventory & Procurement', 
      href: '/dashboard/inventory',
      icon: <svg className="w-5 h-5 mr-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" /></svg>,
      subItems: [
        { name: 'Inventory Central', href: '/dashboard/inventory' },
        { name: 'Stock Items Directory', href: '/dashboard/medicines' },
        { name: 'Stock Movements', href: '/dashboard/inventory/movements' },
        { name: 'Physical Audits', href: '/dashboard/inventory' },
        { name: 'Branch Transfers', href: '/dashboard/inventory' },
        { name: 'Batches & Expirations', href: '/dashboard/inventory/expiry' },
        { name: 'Reorder Suggestions', href: '/dashboard/inventory/procurement/reorder' },
        { name: 'Wastage & Spoilage', href: '/dashboard/inventory' },
        { name: 'Approved Suppliers', href: '/dashboard/inventory/procurement/suppliers' },
        { name: 'Purchase Requests', href: '/dashboard/inventory/procurement/requests' },
        { name: 'Purchase Orders', href: '/dashboard/inventory/procurement/orders' },
        { name: 'Goods Inward (GRN)', href: '/dashboard/inventory/procurement/grn' },
        { name: 'Supplier Invoices', href: '/dashboard/inventory' },
        { name: 'Supplier Returns', href: '/dashboard/inventory' },
      ]
    },
    { name: 'Prescriptions', href: '/dashboard/prescriptions' },
    { name: 'Purchasing', href: '/dashboard/purchasing' },
    { name: 'Insurance', href: '/dashboard/insurance' },
    { name: 'Shifts', href: '/dashboard/shifts' },
    { name: 'Reports', href: '/dashboard/reports' },
    { name: 'Analytics', href: '/dashboard/analytics' },
    { name: 'AI Insights', href: '/dashboard/ai' },
    { name: 'Customers & CRM', href: '/dashboard/customers' },
    { name: 'Audit', href: '/dashboard/audit' },
    { name: 'Compliance', href: '/dashboard/compliance' },
    { name: 'Payments & Treasury', href: '/dashboard/payments' },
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
        fixed inset-y-0 left-0 z-50 w-[280px] bg-[#1b2a4a] text-white flex flex-col shadow-2xl transition-transform duration-300 ease-in-out
        lg:translate-x-0 ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}
      `}>
        <div className="p-5 border-b border-gray-800/60 flex items-center justify-between gap-3">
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
              <p className="text-[11px] text-emerald-400 font-medium tracking-wide">● Central Pharmacy Store</p>
            </div>
          </div>
          <button 
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden text-gray-400 hover:text-white p-1 rounded-lg hover:bg-gray-800"
          >
            ✕
          </button>
        </div>
        
        {/* Added specific styling to match the left-border indentation of the image */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto custom-scrollbar">
          {navItems.map((item) => {
            const isActive = pathname === item.href || (item.href !== '/dashboard' && pathname?.startsWith(`${item.href}`));
            const isProcurementGroup = item.name === 'Inventory & Procurement';

            return (
              <div key={item.name}>
                <Link
                  href={item.href}
                  onClick={(e) => {
                    if (isProcurementGroup) {
                      e.preventDefault();
                      setProcurementOpen(!procurementOpen);
                    } else {
                      setMobileMenuOpen(false);
                    }
                  }}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                    isActive || (isProcurementGroup && pathname?.startsWith('/dashboard/inventory'))
                      ? 'bg-blue-600 text-white shadow-md font-bold'
                      : 'text-gray-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <div className="flex items-center">
                    {item.icon}
                    <span>{item.name}</span>
                  </div>
                  {item.subItems && (
                    <span className="text-[10px] text-gray-400">{procurementOpen ? '▼' : '▶'}</span>
                  )}
                </Link>

                {/* Sub-items exactly matching screenshot with icons */}
                {isProcurementGroup && item.subItems && procurementOpen && (
                  <div className="pl-6 py-1 space-y-0.5 border-l-2 border-gray-700/50 ml-4 mt-1 mb-2">
                    {item.subItems.map((sub) => {
                      const isSubActive = pathname === sub.href;
                      return (
                        <Link
                          key={sub.name}
                          href={sub.href}
                          onClick={() => setMobileMenuOpen(false)}
                          className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-colors ${
                            isSubActive ? 'bg-blue-500/20 text-blue-400 font-bold shadow-sm' : 'text-gray-300 hover:text-white hover:bg-white/5'
                          }`}
                        >
                          {getIcon(sub.name)}
                          {sub.name}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="p-4 border-t border-gray-800/60 bg-[#152138]">
          <button
            onClick={handleSignOut}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-gray-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            <span>[→</span> Sign Out
          </button>
        </div>
      </aside>

      <main className="flex-1 lg:ml-[280px] flex flex-col min-h-screen w-full">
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
              {pathname === '/dashboard' ? 'Executive Overview' : pathname?.split('/').pop()?.replace(/-/g, ' ')}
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