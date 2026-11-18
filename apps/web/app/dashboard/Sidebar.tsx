'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { 
  LogOut, ChevronLeft, ChevronRight, Users, UserCheck, ShieldCheck, 
  CalendarClock, Fingerprint, ClipboardList, Wallet, Pill, Stethoscope, 
  Receipt, FileText, Banknote, Landmark, Calculator, RefreshCcw, 
  BarChart4, PieChart, TrendingUp, Boxes, Activity, Settings2, 
  FileSpreadsheet, DownloadCloud, BrainCircuit, Sparkles, Workflow 
} from 'lucide-react';

interface SidebarProps {
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (open: boolean) => void;
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean) => void;
  userRole: string;
}

export default function Sidebar({ mobileMenuOpen, setMobileMenuOpen, isCollapsed, setIsCollapsed, userRole }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  
  // Track which sub-menus are expanded
  const [openModules, setOpenModules] = useState<Record<string, boolean>>({});

  const toggleModule = (moduleName: string) => {
    if (isCollapsed) setIsCollapsed(false);
    setOpenModules(prev => ({ ...prev, [moduleName]: !prev[moduleName] }));
  };

  const getSubIcon = (name: string) => {
    switch (name) {
      // Inventory & Procurement
      case 'Medicine Directory': return <Pill className="w-4 h-4 shrink-0" />;
      case 'Stock Movements & Bin Cards': return <Activity className="w-4 h-4 shrink-0" />;
      case 'Physical Stock Audits': return <ClipboardList className="w-4 h-4 shrink-0" />;
      case 'Inter-Branch Transfers': return <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" /></svg>;
      case 'Batches & Expiry Dates': return <CalendarClock className="w-4 h-4 shrink-0" />;
      case 'Wastage & Spoilage': return <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>;
      case 'Vendor & Supplier Directory': return <Users className="w-4 h-4 shrink-0" />;
      case 'Purchase Requisitions': return <FileText className="w-4 h-4 shrink-0" />;
      case 'Purchase Orders (PO)': return <FileSpreadsheet className="w-4 h-4 shrink-0" />;
      case 'Goods Received Notes (GRN)': return <Boxes className="w-4 h-4 shrink-0" />;
      case 'Supplier Invoices (A/P)': return <Receipt className="w-4 h-4 shrink-0" />;
      case 'Vendor Returns & Debit Notes': return <RefreshCcw className="w-4 h-4 shrink-0" />;
      
      // Prescriptions
      case 'Active Prescriptions': return <FileText className="w-4 h-4 shrink-0" />;
      case 'Dispensing Queue': return <Pill className="w-4 h-4 shrink-0" />;
      
      // Treasury & Payments
      case 'Tender Settlement Cockpit': return <Wallet className="w-4 h-4 shrink-0" />;
      case 'M-Pesa Express (C2B/B2B)': return <Banknote className="w-4 h-4 shrink-0" />;
      case 'Bank Account Reconciliation': return <Landmark className="w-4 h-4 shrink-0" />;
      case 'Refunds & Void Approvals': return <RefreshCcw className="w-4 h-4 shrink-0" />;
      case 'End of Day Z-Report': return <FileSpreadsheet className="w-4 h-4 shrink-0" />;
      case 'Operational Expense Ledger': return <Calculator className="w-4 h-4 shrink-0" />;
      case 'Tax Compliance & eTIMS': return <ShieldCheck className="w-4 h-4 shrink-0" />;
      
      // Executive Analytics & BI
      case 'Analytics Control Tower': return <BarChart4 className="w-4 h-4 shrink-0" />;
      case 'Hourly Sales & Revenue': return <TrendingUp className="w-4 h-4 shrink-0" />;
      case 'Product Margin Analysis': return <PieChart className="w-4 h-4 shrink-0" />;
      case 'Inventory Cost & Stock Val': return <Boxes className="w-4 h-4 shrink-0" />;
      case 'Dispensing Efficiency': return <Activity className="w-4 h-4 shrink-0" />;
      case 'Custom Report Builder': return <Settings2 className="w-4 h-4 shrink-0" />;
      case 'Data Warehouse Export': return <DownloadCloud className="w-4 h-4 shrink-0" />;
      
      // SmartCare Intelligence AI
      case 'Copilot Assistant': return <Sparkles className="w-4 h-4 shrink-0" />;
      case 'Demand & Dispense Forecast': return <TrendingUp className="w-4 h-4 shrink-0" />;
      case 'Predictive Purchasing Engine': return <BrainCircuit className="w-4 h-4 shrink-0" />;
      case 'Formulary Analytics Matrix': return <PieChart className="w-4 h-4 shrink-0" />;
      case 'Workflow Automations': return <Workflow className="w-4 h-4 shrink-0" />;
      
      // Staff & HR
      case 'Employee Directory & Roster': return <Users className="w-4 h-4 shrink-0" />;
      case 'Role-Based Access Control': return <ShieldCheck className="w-4 h-4 shrink-0" />;
      case 'Weekly Shift Schedule Planner': return <CalendarClock className="w-4 h-4 shrink-0" />;
      case 'Biometric Clock-In / Attendance': return <Fingerprint className="w-4 h-4 shrink-0" />;
      case 'Manager Shift Handover Notes': return <ClipboardList className="w-4 h-4 shrink-0" />;
      case 'Cash Drawer Custodians': return <Wallet className="w-4 h-4 shrink-0" />;
      case 'Dispenser Performance Metrics': return <Activity className="w-4 h-4 shrink-0" />;
      
      default: return <ChevronRight className="w-4 h-4 shrink-0" />;
    }
  };

  const getMainIcon = (name: string) => {
    switch (name) {
      case 'Overview Dashboard': return <BarChart4 className="w-5 h-5 shrink-0" />;
      case 'Point of Sale Terminal': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" /></svg>;
      case 'Inventory & Stock': return <Boxes className="w-5 h-5 shrink-0" />;
      case 'Procurement & Vendors': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" /></svg>;
      case 'Patient Records & CRM': return <Users className="w-5 h-5 shrink-0" />;
      case 'Prescription Management': return <Stethoscope className="w-5 h-5 shrink-0" />;
      case 'Treasury & Payments': return <Wallet className="w-5 h-5 shrink-0" />;
      case 'Insurance Claims': return <FileText className="w-5 h-5 shrink-0" />;
      case 'Executive Analytics & BI': return <TrendingUp className="w-5 h-5 shrink-0" />;
      case 'SmartCare Intelligence AI': return <BrainCircuit className="w-5 h-5 shrink-0" />;
      case 'Staff & Shift Management': return <UserCheck className="w-5 h-5 shrink-0" />;
      case 'Compliance & Audit Log': return <ShieldCheck className="w-5 h-5 shrink-0" />;
      case 'Organization & Settings': return <Settings2 className="w-5 h-5 shrink-0" />;
      default: return <Settings2 className="w-5 h-5 shrink-0" />;
    }
  };

  // Structured, deeply-nested architecture reflecting the SmartCare Pharmacy POS Blueprint
  const sidebarSegments = [
    {
      header: 'PHARMACY & DISPENSARY OPERATIONS',
      modules: [
        { name: 'Overview Dashboard', href: '/dashboard' },
        { name: 'Point of Sale Terminal', href: '/dashboard/pos' },
        { 
          name: 'Prescription Management',
          subItems: [
            { name: 'Active Prescriptions', href: '/dashboard/prescriptions' },
            { name: 'Dispensing Queue', href: '/dashboard/dispensing' },
          ]
        },
        { name: 'Patient Records & CRM', href: '/dashboard/patients' },
      ]
    },
    {
      header: 'SUPPLY CHAIN, FLEET & INVENTORY',
      modules: [
        { 
          name: 'Inventory & Stock',
          subItems: [
            { name: 'Medicine Directory', href: '/dashboard/medicines' },
            { name: 'Stock Movements & Bin Cards', href: '/dashboard/inventory/movements' },
            { name: 'Physical Stock Audits', href: '/dashboard/inventory/audits' },
            { name: 'Inter-Branch Transfers', href: '/dashboard/inventory/transfer' },
            { name: 'Batches & Expiry Dates', href: '/dashboard/inventory/expiry' },
            { name: 'Wastage & Spoilage', href: '/dashboard/inventory/procurement/wastage' },
          ]
        },
        { 
          name: 'Procurement & Vendors',
          subItems: [
            { name: 'Vendor & Supplier Directory', href: '/dashboard/inventory/procurement/suppliers' },
            { name: 'Purchase Requisitions', href: '/dashboard/inventory/procurement/requests' },
            { name: 'Purchase Orders (PO)', href: '/dashboard/inventory/procurement/orders' },
            { name: 'Goods Received Notes (GRN)', href: '/dashboard/inventory/procurement/grn' },
            { name: 'Supplier Invoices (A/P)', href: '/dashboard/inventory/procurement/invoices' },
            { name: 'Vendor Returns & Debit Notes', href: '/dashboard/inventory/procurement/returns' },
          ]
        }
      ]
    },
    {
      header: 'FINANCE, TREASURY & CUSTOMER GROWTH',
      modules: [
        { 
          name: 'Treasury & Payments',
          subItems: [
            { name: 'Tender Settlement Cockpit', href: '/dashboard/payments/settlement' },
            { name: 'M-Pesa Express (C2B/B2B)', href: '/dashboard/payments/mpesa' },
            { name: 'Bank Account Reconciliation', href: '/dashboard/payments/reconciliation' },
            { name: 'Refunds & Void Approvals', href: '/dashboard/payments/refunds' },
            { name: 'End of Day Z-Report', href: '/dashboard/payments/z-report' },
            { name: 'Operational Expense Ledger', href: '/dashboard/payments/expenses' },
            { name: 'Tax Compliance & eTIMS', href: '/dashboard/payments/etims' },
          ]
        },
        { name: 'Insurance Claims', href: '/dashboard/insurance' },
        { 
          name: 'Executive Analytics & BI',
          subItems: [
            { name: 'Analytics Control Tower', href: '/dashboard/analytics' },
            { name: 'Hourly Sales & Revenue', href: '/dashboard/analytics/sales' },
            { name: 'Product Margin Analysis', href: '/dashboard/analytics/margins' },
            { name: 'Inventory Cost & Stock Val', href: '/dashboard/analytics/inventory' },
            { name: 'Dispensing Efficiency', href: '/dashboard/analytics/efficiency' },
            { name: 'Custom Report Builder', href: '/dashboard/analytics/custom' },
            { name: 'Data Warehouse Export', href: '/dashboard/analytics/export' },
          ]
        },
      ]
    },
    {
      header: 'SMARTCARE INTELLIGENCE AI',
      modules: [
        { 
          name: 'SmartCare Intelligence AI',
          subItems: [
            { name: 'Copilot Assistant', href: '/dashboard/ai/copilot' },
            { name: 'Demand & Dispense Forecast', href: '/dashboard/ai/forecasting' },
            { name: 'Predictive Purchasing Engine', href: '/dashboard/ai/purchasing' },
            { name: 'Formulary Analytics Matrix', href: '/dashboard/ai/formulary' },
            { name: 'Workflow Automations', href: '/dashboard/ai/automations' },
          ]
        }
      ]
    },
    {
      header: 'HUMAN CAPITAL & SYSTEM SETTINGS',
      modules: [
        { 
          name: 'Staff & Shift Management',
          subItems: [
            { name: 'Employee Directory & Roster', href: '/dashboard/staff/employees' },
            { name: 'Role-Based Access Control', href: '/dashboard/staff/roles' },
            { name: 'Weekly Shift Schedule Planner', href: '/dashboard/staff/planner' },
            { name: 'Biometric Clock-In / Attendance', href: '/dashboard/staff/attendance' },
            { name: 'Manager Shift Handover Notes', href: '/dashboard/staff/handovers' },
            { name: 'Cash Drawer Custodians', href: '/dashboard/staff/cash-drawers' },
            { name: 'Dispenser Performance Metrics', href: '/dashboard/staff/performance' },
          ]
        },
        { name: 'Compliance & Audit Log', href: '/dashboard/compliance' },
        { name: 'Organization & Settings', href: '/dashboard/settings' },
      ]
    }
  ];

  // RBAC Filtering strictly applied across all new modules
  const filteredSegments = sidebarSegments.map(segment => ({
    ...segment,
    modules: segment.modules.filter(module => {
      const role = userRole?.toLowerCase() || '';
      if (role === 'admin' || role === 'manager') return true;
      
      if (role === 'cashier') {
        const allowed = ['Point of Sale Terminal', 'Patient Records & CRM'];
        return allowed.includes(module.name);
      }
      if (role === 'pharmacist') {
        const allowed = ['Point of Sale Terminal', 'Prescription Management', 'Patient Records & CRM', 'Inventory & Stock', 'Procurement & Vendors', 'Insurance Claims'];
        return allowed.includes(module.name);
      }
      return false;
    })
  })).filter(segment => segment.modules.length > 0);

  const handleSignOut = () => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('token');
      localStorage.removeItem('smartcare_token');
      localStorage.removeItem('smartcare_user');
      document.cookie = 'token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
      document.cookie = 'smartcare_token=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;';
    }
    router.replace('/login');
  };

  return (
    <aside className={`
      fixed inset-y-0 left-0 z-50 bg-[#041F56] text-white flex flex-col shadow-2xl transition-all duration-300 ease-in-out
      ${isCollapsed ? 'w-[80px]' : 'w-[280px]'}
      lg:translate-x-0 ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}
    `}>
      
      {/* Header & Collapse Toggle */}
      <div className={`p-4 border-b border-[#176E84]/30 flex items-center gap-3 ${isCollapsed ? 'justify-center flex-col relative' : 'justify-between'}`}>
        <div className={`flex items-center gap-3 ${isCollapsed ? 'justify-center' : ''}`}>
          
          <div className="bg-white rounded-lg shadow-md p-1 flex items-center justify-center flex-shrink-0 h-9 w-9 overflow-hidden">
            <img 
              src="/logo/smartcare-logo.jpg" 
              alt="SmartCare Logo" 
              className="h-full w-full object-contain mix-blend-multiply"
            />
          </div>
          
          <div className={`transition-opacity duration-200 ${isCollapsed ? 'hidden opacity-0' : 'block opacity-100 whitespace-nowrap'}`}>
            <h1 className="text-[15px] font-bold text-white tracking-tight leading-tight">SmartCare</h1>
            <p className="text-[11px] text-[#05BBBB] font-medium tracking-wide">● Main Pharmacy Branch</p>
          </div>
        </div>

        <button onClick={() => setMobileMenuOpen(false)} className="lg:hidden text-gray-400 hover:text-white p-1 rounded-lg">
          ✕
        </button>

        <button 
          onClick={() => setIsCollapsed(!isCollapsed)}
          className={`hidden lg:flex text-[#8BCBF0] hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-all ${isCollapsed ? 'absolute -right-3 top-6 bg-[#041F56] border border-[#176E84] z-50 rounded-full' : ''}`}
        >
          {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>
      
      {/* Navigation List */}
      <nav className={`flex-1 py-4 space-y-4 overflow-y-auto custom-scrollbar ${isCollapsed ? 'px-2' : 'px-3'}`}>
        {filteredSegments.map((segment, segmentIndex) => (
          <div key={`segment-${segmentIndex}`} className="mb-2">
            
            {!isCollapsed && (
              <div className="pt-2 pb-3 px-3 text-[10px] font-extrabold text-[#05BBBB] tracking-widest uppercase">
                {segment.header}
              </div>
            )}

            <div className="space-y-1">
              {segment.modules.map((module, moduleIndex) => {
                const hasSubItems = !!module.subItems;
                const isModuleOpen = openModules[module.name];
                
                const isActive = module.href 
                  ? (pathname === module.href || (module.href !== '/dashboard' && pathname?.startsWith(module.href)))
                  : module.subItems?.some(sub => pathname === sub.href || pathname?.startsWith(sub.href));

                return (
                  <div key={`module-${moduleIndex}`} className="relative group">
                    <Link
                      href={module.href || '#'}
                      onClick={(e) => {
                        if (hasSubItems) {
                          e.preventDefault();
                          toggleModule(module.name);
                        } else {
                          setMobileMenuOpen(false);
                        }
                      }}
                      className={`flex items-center px-3 py-2.5 rounded-lg text-[13px] font-medium transition-colors ${
                        isActive && !hasSubItems
                          ? 'bg-[#0554F4] text-white shadow-md font-bold'
                          : isActive && hasSubItems
                          ? 'bg-[#176E84]/30 text-white font-semibold'
                          : 'text-[#8BCBF0] hover:bg-white/10 hover:text-white'
                      } ${isCollapsed ? 'justify-center' : 'justify-between'}`}
                      title={isCollapsed ? module.name : undefined}
                    >
                      <div className="flex items-center gap-3">
                        {getMainIcon(module.name)}
                        {!isCollapsed && <span className="whitespace-nowrap">{module.name}</span>}
                      </div>
                      
                      {!isCollapsed && hasSubItems && (
                        <span className="text-gray-400">
                          {isModuleOpen ? <ChevronRight className="w-4 h-4 rotate-90 transition-transform" /> : <ChevronRight className="w-4 h-4 transition-transform" />}
                        </span>
                      )}
                    </Link>

                    {/* Expandable Sub-Items Menu */}
                    {!isCollapsed && hasSubItems && isModuleOpen && (
                      <div className="pl-9 py-1 space-y-0.5 border-l border-[#176E84]/50 ml-[1.125rem] mt-1 mb-2">
                        {module.subItems.map((sub, subIndex) => {
                          const isSubActive = pathname === sub.href;
                          return (
                            <Link
                              key={`sub-${subIndex}`}
                              href={sub.href}
                              onClick={() => setMobileMenuOpen(false)}
                              className={`flex items-center gap-3 px-3 py-2 rounded-lg text-[12px] font-medium transition-colors ${
                                isSubActive 
                                ? 'text-white bg-[#0554F4]/20 font-bold' 
                                : 'text-gray-300 hover:text-white hover:bg-white/5'
                              }`}
                            >
                              {getSubIcon(sub.name)}
                              <span className="whitespace-nowrap truncate">{sub.name}</span>
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Footer / Sign Out */}
      <div className={`p-4 border-t border-[#176E84]/30 bg-[#02143A] flex ${isCollapsed ? 'justify-center' : ''}`}>
        <button
          onClick={handleSignOut}
          title={isCollapsed ? "Sign Out" : undefined}
          className={`flex items-center justify-center gap-2 rounded-xl text-sm font-semibold text-red-400 hover:text-red-300 hover:bg-red-400/10 transition-colors ${isCollapsed ? 'p-2' : 'w-full px-4 py-2.5'}`}
        >
          <LogOut className="w-5 h-5 shrink-0" />
          {!isCollapsed && <span className="whitespace-nowrap">Sign Out</span>}
        </button>
      </div>
    </aside>
  );
}