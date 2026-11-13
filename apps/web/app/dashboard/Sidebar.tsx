'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { LogOut, ChevronLeft, ChevronRight, Users, UserCheck, ShieldCheck, CalendarClock, Fingerprint, ClipboardList, Wallet } from 'lucide-react';

interface SidebarProps {
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (open: boolean) => void;
  isCollapsed: boolean;
  setIsCollapsed: (collapsed: boolean) => void;
  userRole: string; // Dynamic role passed from layout
}

export default function Sidebar({ mobileMenuOpen, setMobileMenuOpen, isCollapsed, setIsCollapsed, userRole }: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  
  const [procurementOpen, setProcurementOpen] = useState(false);
  const [staffManagementOpen, setStaffManagementOpen] = useState(false);

  const getIcon = (name: string) => {
    switch (name) {
      case 'Inventory Central': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>;
      case 'Stock Items Directory': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" /></svg>;
      case 'Stock Movements': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>;
      case 'Physical Audits': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" /></svg>;
      case 'Branch Transfers': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" /></svg>;
      case 'Batches & Expirations': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>;
      case 'Reorder Suggestions': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" /></svg>;
      case 'Wastage & Spoilage': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>;
      case 'Approved Suppliers': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>;
      case 'Purchase Requests': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>;
      case 'Purchase Orders': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 14v3m4-3v3m4-3v3M3 21h18M3 10h18M3 7l9-4 9 4M4 10h16v11H4V10z" /></svg>;
      case 'Goods Inward (GRN)': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" /></svg>;
      case 'Supplier Invoices': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z" /></svg>;
      case 'Supplier Returns': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 15v-1a4 4 0 00-4-4H8m0 0l3 3m-3-3l3-3m9 14V5a2 2 0 00-2-2H6a2 2 0 00-2 2v16l4-2 4 2 4-2 4 2z" /></svg>;
      case 'Employee Directory & Roster': return <Users className="w-5 h-5 shrink-0" />;
      case 'Role-Based Access Control & Permissions': return <ShieldCheck className="w-5 h-5 shrink-0" />;
      case 'Weekly Shift Schedule Planner': return <CalendarClock className="w-5 h-5 shrink-0" />;
      case 'Biometric Clock-In / Attendance': return <Fingerprint className="w-5 h-5 shrink-0" />;
      case 'Manager Shift Handover Notes': return <ClipboardList className="w-5 h-5 shrink-0" />;
      case 'Cash Drawer Custodians & Reconciliation': return <Wallet className="w-5 h-5 shrink-0" />;
      default: return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>;
    }
  };

  const getMainIcon = (name: string) => {
    switch (name) {
      case 'Dashboard': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg>;
      case 'POS': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" /></svg>;
      case 'Medicines': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" /></svg>;
      case 'Inventory & Procurement': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" /></svg>;
      case 'Patients': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>;
      case 'Prescriptions': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" /></svg>;
      case 'Purchasing': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" /></svg>;
      case 'Insurance': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>;
      case 'Staff & Shift Management': return <UserCheck className="w-5 h-5 shrink-0" />;
      case 'Reports': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>;
      case 'Analytics': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z" /></svg>;
      case 'AI Insights': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>;
      case 'Customers & CRM': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></svg>;
      case 'Audit': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" /></svg>;
      case 'Compliance': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>;
      case 'Payments & Treasury': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" /></svg>;
      case 'Notifications': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></svg>;
      case 'Documentation & Support': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>;
      case 'Settings': return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>;
      default: return <svg className="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>;
    }
  };

  const allNavItems = [
    { name: 'Dashboard', href: '/dashboard' },
    { name: 'POS', href: '/dashboard/pos' },
    { name: 'Medicines', href: '/dashboard/medicines' },
    { 
      name: 'Inventory & Procurement', 
      href: '/dashboard/inventory',
      subItems: [
        { name: 'Inventory Central', href: '/dashboard/inventory' },
        { name: 'Stock Items Directory', href: '/dashboard/medicines' },
        { name: 'Stock Movements', href: '/dashboard/inventory/movements' },
        { name: 'Physical Audits', href: '/dashboard/inventory/audits' },
        { name: 'Branch Transfers', href: '/dashboard/inventory/transfer' },
        { name: 'Batches & Expirations', href: '/dashboard/inventory/expiry' },
        { name: 'Reorder Suggestions', href: '/dashboard/inventory/procurement/reorder' },
        { name: 'Wastage & Spoilage', href: '/dashboard/inventory/procurement/wastage' },
        { name: 'Approved Suppliers', href: '/dashboard/inventory/procurement/suppliers' },
        { name: 'Purchase Requests', href: '/dashboard/inventory/procurement/requests' },
        { name: 'Purchase Orders', href: '/dashboard/inventory/procurement/orders' },
        { name: 'Goods Inward (GRN)', href: '/dashboard/inventory/procurement/grn' },
        { name: 'Supplier Invoices', href: '/dashboard/inventory/procurement/invoices' },
        { name: 'Supplier Returns', href: '/dashboard/inventory/procurement/returns' },
      ]
    },
    { name: 'Patients', href: '/dashboard/patients' },
    { name: 'Prescriptions', href: '/dashboard/prescriptions' },
    { name: 'Purchasing', href: '/dashboard/purchasing' },
    { name: 'Insurance', href: '/dashboard/insurance' },
    { 
      name: 'Staff & Shift Management', 
      href: '/dashboard/staff/employees',
      sectionHeader: 'HUMAN CAPITAL & SYSTEM SETTINGS',
      subItems: [
        { name: 'Employee Directory & Roster', href: '/dashboard/staff/employees' },
        { name: 'Role-Based Access Control & Permissions', href: '/dashboard/staff/roles' },
        { name: 'Weekly Shift Schedule Planner', href: '/dashboard/staff/planner' },
        { name: 'Biometric Clock-In / Attendance', href: '/dashboard/staff/attendance' },
        { name: 'Manager Shift Handover Notes', href: '/dashboard/staff/handovers' },
        { name: 'Cash Drawer Custodians & Reconciliation', href: '/dashboard/staff/cash-drawers' },
      ]
    },
    { name: 'Staff & HRM', href: '/dashboard/hrm' },
    { name: 'Reports', href: '/dashboard/reports' },
    { name: 'Analytics', href: '/dashboard/analytics' },
    { name: 'AI Insights', href: '/dashboard/ai' },
    { name: 'Customers & CRM', href: '/dashboard/customers' },
    { name: 'Audit', href: '/dashboard/audit' },
    { name: 'Compliance', href: '/dashboard/compliance' },
    { name: 'Payments & Treasury', href: '/dashboard/payments' },
    { name: 'Notifications', href: '/dashboard/notifications' },
    { name: 'Documentation & Support', href: '/dashboard/support' },
    { name: 'Settings', href: '/dashboard/settings' },
  ];

  // RBAC Visual Restrictor: Filter routes based on role specifications
  const navItems = allNavItems.filter(item => {
    const role = userRole?.toLowerCase() || '';

    // Admins and Managers see EVERYTHING from Dashboard all the way to Settings
    if (role === 'admin' || role === 'manager') return true;
    
    // Cashier: POS, Patients (Customers/Patients page), Notifications, Documentation & Support (NO Dashboard)
    if (role === 'cashier') {
      const allowedForCashier = [
        'POS', 
        'Patients', 
        'Customers & CRM', 
        'Notifications', 
        'Documentation & Support'
      ];
      return allowedForCashier.includes(item.name);
    }

    // Pharmacist: Medicines, Inventory & Procurement, Prescriptions, POS, Purchasing, Patients, Notifications, Documentation & Support (NO Dashboard)
    if (role === 'pharmacist') {
      const allowedForPharmacist = [
        'Medicines',
        'Inventory & Procurement',
        'Prescriptions',
        'POS',
        'Purchasing',
        'Patients',
        'Customers & CRM',
        'Notifications',
        'Documentation & Support'
      ];
      return allowedForPharmacist.includes(item.name);
    }

    return false; // Safe fallback block
  });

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
      fixed inset-y-0 left-0 z-50 bg-[#1b2a4a] text-white flex flex-col shadow-2xl transition-all duration-300 ease-in-out
      ${isCollapsed ? 'w-[80px]' : 'w-[280px]'}
      lg:translate-x-0 ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}
    `}>
      
      {/* Header & Collapse Toggle */}
      <div className={`p-5 border-b border-gray-800/60 flex items-center gap-3 ${isCollapsed ? 'justify-center flex-col relative' : 'justify-between'}`}>
        
        <div className={`flex items-center gap-3 ${isCollapsed ? 'justify-center' : ''}`}>
          <div className="bg-white rounded-xl shadow-md p-1.5 flex items-center justify-center flex-shrink-0">
            <img 
              src="/logo/smartcare-logo.jpg" 
              alt="Logo" 
              className="h-8 w-auto object-contain mix-blend-multiply contrast-125"
            />
          </div>
          
          {/* Hide Text when Collapsed */}
          <div className={`transition-opacity duration-200 ${isCollapsed ? 'hidden opacity-0' : 'block opacity-100 whitespace-nowrap'}`}>
            <h1 className="text-lg font-bold text-white tracking-tight leading-tight">SmartCare-POS</h1>
            <p className="text-[11px] text-emerald-400 font-medium tracking-wide">● Central Pharmacy Store</p>
          </div>
        </div>

        {/* Mobile Close Button */}
        <button 
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden text-gray-400 hover:text-white p-1 rounded-lg hover:bg-gray-800"
        >
          ✕
        </button>

        {/* Desktop Collapse Toggle Button */}
        <button 
          onClick={() => setIsCollapsed(!isCollapsed)}
          className={`hidden lg:flex text-gray-400 hover:text-white p-1.5 rounded-lg hover:bg-gray-800 border border-gray-700 transition-all ${isCollapsed ? 'absolute -right-3 top-6 bg-[#1b2a4a] z-50 rounded-full' : ''}`}
          title={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
        >
          {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
        </button>
      </div>
      
      {/* Navigation List */}
      <nav className={`flex-1 py-4 space-y-1 overflow-y-auto custom-scrollbar ${isCollapsed ? 'px-2' : 'px-3'}`}>
        {navItems.map((item, itemIndex) => {
          const isActive = pathname === item.href || (item.href !== '/dashboard' && pathname?.startsWith(`${item.href}`));
          const isProcurementGroup = item.name === 'Inventory & Procurement';
          const isStaffGroup = item.name === 'Staff & Shift Management';

          return (
            <div key={`${item.name}-${itemIndex}`}>
              {/* Optional Section Header */}
              {!isCollapsed && item.sectionHeader && (
                <div className="pt-5 pb-2 px-3 text-[11px] font-bold text-[#8BCBF0] tracking-wider uppercase">
                  {item.sectionHeader}
                </div>
              )}

              <div className="relative group">
                <Link
                  href={item.href}
                  onClick={(e) => {
                    if (isProcurementGroup) {
                      e.preventDefault();
                      if (isCollapsed) setIsCollapsed(false); 
                      setProcurementOpen(!procurementOpen);
                    } else if (isStaffGroup) {
                      e.preventDefault();
                      if (isCollapsed) setIsCollapsed(false);
                      setStaffManagementOpen(!staffManagementOpen);
                    } else {
                      setMobileMenuOpen(false);
                    }
                  }}
                  className={`flex items-center px-3 py-3 rounded-lg text-sm font-medium transition-colors ${
                    isActive || (isProcurementGroup && pathname?.startsWith('/dashboard/inventory')) || (isStaffGroup && pathname?.startsWith('/dashboard/staff'))
                      ? 'bg-blue-600 text-white shadow-md font-bold'
                      : 'text-gray-300 hover:bg-white/10 hover:text-white'
                  } ${isCollapsed ? 'justify-center' : 'justify-between'}`}
                  title={isCollapsed ? item.name : undefined}
                >
                  <div className="flex items-center">
                    {getMainIcon(item.name)}
                    {!isCollapsed && <span className="ml-3 whitespace-nowrap">{item.name}</span>}
                  </div>
                  
                  {!isCollapsed && item.subItems && (
                    <span className="text-[10px] text-gray-400">
                      {isProcurementGroup ? (procurementOpen ? '▼' : '▶') : isStaffGroup ? (staffManagementOpen ? '▼' : '▶') : ''}
                    </span>
                  )}
                </Link>

                {/* Sub-Items Menu for Procurement */}
                {!isCollapsed && isProcurementGroup && item.subItems && procurementOpen && (
                  <div className="pl-6 py-1 space-y-0.5 border-l-2 border-gray-700/50 ml-4 mt-1 mb-2">
                    {item.subItems.map((sub, subIndex) => {
                      const isSubActive = pathname === sub.href;
                      return (
                        <Link
                          key={`procurement-${sub.name}-${subIndex}`}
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

                {/* Sub-Items Menu for Staff & Shift Management */}
                {!isCollapsed && isStaffGroup && item.subItems && staffManagementOpen && (
                  <div className="pl-6 py-1 space-y-0.5 border-l-2 border-gray-700/50 ml-4 mt-1 mb-2">
                    {item.subItems.map((sub, subIndex) => {
                      const isSubActive = pathname === sub.href;
                      return (
                        <Link
                          key={`staff-${sub.name}-${subIndex}`}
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
            </div>
          );
        })}
      </nav>

      {/* Footer / Sign Out */}
      <div className={`p-4 border-t border-gray-800/60 bg-[#152138] flex ${isCollapsed ? 'justify-center' : ''}`}>
        <button
          onClick={handleSignOut}
          title={isCollapsed ? "Sign Out" : undefined}
          className={`flex items-center justify-center gap-2 rounded-xl text-sm font-semibold text-gray-300 hover:text-white hover:bg-white/10 transition-colors ${isCollapsed ? 'p-2' : 'w-full px-4 py-2.5'}`}
        >
          <LogOut className="w-5 h-5 shrink-0" />
          {!isCollapsed && <span className="whitespace-nowrap">Sign Out</span>}
        </button>
      </div>
    </aside>
  );
}