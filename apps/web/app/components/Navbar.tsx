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
          <a href="#contact" className="hidden sm:inline hover:text-white transition-colors">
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
          <a href="#features" className="hover:text-[#366498] transition-colors">Features</a>
          <a href="#solutions" className="hover:text-[#366498] transition-colors flex items-center gap-1">
            Solutions <span>▾</span>
          </a>
          <a href="#features" className="hover:text-[#366498] transition-colors">Hardware & POS</a>
          <a href="#pricing" className="hover:text-[#366498] transition-colors">Pricing</a>
          <a href="#about" className="hover:text-[#366498] transition-colors">About Us</a>
          <a href="#contact" className="hover:text-[#366498] transition-colors">Contact</a>
        </nav>

        {/* Action Buttons: Sign In -> /login, Get Started Free -> /register */}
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