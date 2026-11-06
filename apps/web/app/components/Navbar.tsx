'use client';

import Link from 'next/link';

export default function Navbar() {
  return (
    <div className="w-full sticky top-0 z-50 flex flex-col font-sans">
      
      {/* Top Utility Announcement Bar */}
      <div className="w-full bg-[#071321] text-slate-300 px-6 lg:px-16 py-2 text-xs font-medium flex justify-between items-center border-b border-slate-800">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#62C02A] inline-block animate-pulse"></span>
          <span>Kilimani HQ • Nairobi, Kenya</span>
        </div>
        <div className="flex items-center gap-6">
          <a href="tel:+254795707823" className="hover:text-white transition-colors">
            +254 795 707 823
          </a>
          <span className="hidden sm:inline text-slate-600">|</span>
          <a href="/#contact" className="hidden sm:inline hover:text-white transition-colors">
            Contact Sales Desk
          </a>
        </div>
      </div>

      {/* Main Navbar Header */}
      <header className="w-full px-6 lg:px-16 py-4 flex items-center justify-between bg-white/95 backdrop-blur-md border-b border-[#8BCBF0]/30 shadow-sm">
        <div className="flex items-center gap-3.5">
          <Link href="/" className="flex items-center gap-3 group">
            <div className="flex-shrink-0 bg-white rounded-xl shadow-md border border-[#8BCBF0]/40 p-1 flex items-center justify-center transition-transform group-hover:scale-105">
              <img 
                src="/logo/smartcare-logo.jpg" 
                alt="SmartCare POS Logo" 
                className="h-9 w-auto object-contain"
              />
            </div>
            <span className="text-2xl font-black tracking-tight text-gray-900 truncate">
              SmartCare<span className="text-[#366498]">-POS</span>
            </span>
          </Link>
        </div>

        {/* Navigation Links */}
        <nav className="hidden md:flex items-center space-x-7 text-sm font-bold text-gray-700">
          {/* UPDATED: Points to the new Features page */}
          <Link href="/features" className="hover:text-[#366498] transition-colors py-4">Features</Link>
          
          {/* SOLUTIONS DROPDOWN MENU */}
          <div className="relative group">
            <button className="hover:text-[#366498] transition-colors flex items-center gap-1.5 py-4 outline-none">
              Solutions 
              <svg 
                className="w-3 h-3 text-[#366498] transition-transform duration-200 group-hover:rotate-180" 
                fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {/* Dropdown Card */}
            <div className="absolute top-[50px] -left-4 w-[340px] bg-white rounded-2xl shadow-[0_15px_40px_-10px_rgba(0,0,0,0.1)] border border-gray-100 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-200 translate-y-2 group-hover:translate-y-0 z-50 p-3 flex flex-col">
              
              <Link href="/solutions/retail" className="p-4 hover:bg-slate-50 rounded-xl transition-colors block text-left">
                <h4 className="text-[13px] font-bold text-[#071321] mb-1.5">Retail Pharmacies</h4>
                <p className="text-[11.5px] font-medium text-[#2d7f8d] leading-snug">
                  High-speed POS checkout, split payments & multi-branch inventory sync.
                </p>
              </Link>
              
              <Link href="/solutions/wholesale" className="p-4 hover:bg-slate-50 rounded-xl transition-colors block text-left">
                <h4 className="text-[13px] font-bold text-[#071321] mb-1.5">Wholesale & Distributors</h4>
                <p className="text-[11.5px] font-medium text-[#2d7f8d] leading-snug">
                  Multi-tier pricing matrices, automated purchase orders & batch expiration tracking.
                </p>
              </Link>

              <Link href="/solutions/clinical" className="p-4 hover:bg-slate-50 rounded-xl transition-colors block text-left">
                <h4 className="text-[13px] font-bold text-[#071321] mb-1.5">Clinical Dispensaries</h4>
                <p className="text-[11.5px] font-medium text-[#2d7f8d] leading-snug">
                  Prescription verification, cashier shift reconciliation & compliance reporting.
                </p>
              </Link>
              
            </div>
          </div>

          {/* UPDATED: Absolute paths to ensure cross-page routing works */}
          <Link href="/#features" className="hover:text-[#366498] transition-colors py-4">Hardware & POS</Link>
          <Link href="/#pricing" className="hover:text-[#366498] transition-colors py-4">Pricing</Link>
          <Link href="/#about" className="hover:text-[#366498] transition-colors py-4">About Us</Link>
          <Link href="/#contact" className="hover:text-[#366498] transition-colors py-4">Contact</Link>
        </nav>

        {/* Action Buttons */}
        <div className="flex items-center gap-4">
          <Link 
            href="/login" 
            className="text-sm font-bold text-gray-700 hover:text-[#366498] transition-colors px-3 py-2"
          >
            Sign In
          </Link>
          <Link 
            href="/register" 
            className="px-5 py-2.5 text-sm font-bold text-white bg-[#0052FF] hover:bg-[#0043ce] rounded-xl shadow-lg shadow-blue-600/25 transition-all flex items-center gap-2 flex-shrink-0 active:scale-95"
          >
            Get Started Free
          </Link>
        </div>
      </header>

    </div>
  );
}