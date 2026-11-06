'use client';

import Link from 'next/link';

export default function Navbar() {
  return (
    <header className="w-full px-6 lg:px-16 py-5 flex items-center justify-between bg-white/95 backdrop-blur-md border-b border-[#8BCBF0]/30 sticky top-0 z-50 shadow-sm">
      <div className="flex items-center gap-3.5">
        <div className="flex-shrink-0 bg-white rounded-xl shadow-md border border-[#8BCBF0]/40 p-1 flex items-center justify-center">
          <img 
            src="/logo/smartcare-logo.jpg" 
            alt="SmartCare POS Logo" 
            className="h-10 w-auto object-contain"
          />
        </div>
        <span className="text-2xl lg:text-3xl font-black tracking-tight text-gray-900 truncate">
          SmartCare<span className="text-[#366498]">-POS</span>
        </span>
      </div>

      <nav className="hidden md:flex items-center space-x-8 text-base font-semibold text-gray-700">
        <a href="#features" className="hover:text-[#366498] transition-colors">What the POS Covers</a>
        <a href="#about" className="hover:text-[#366498] transition-colors">About Us</a>
        <a href="#contact" className="hover:text-[#366498] transition-colors">Contact Us</a>
      </nav>

      <div className="flex items-center gap-3">
        <Link 
          href="/login" 
          className="px-6 py-2.5 text-sm font-bold text-white bg-[#62C02A] hover:bg-[#57ad25] rounded-xl shadow-lg shadow-[#62C02A]/30 transition-all flex items-center gap-2 flex-shrink-0"
        >
          <span>Sign In</span> &rarr;
        </Link>
      </div>
    </header>
  );
}