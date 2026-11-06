'use client';

import Link from 'next/link';

export default function Footer() {
  return (
    <footer className="w-full bg-[#071321] text-slate-300 font-sans border-t border-[#366498]/30">
      <div className="max-w-7xl mx-auto px-6 lg:px-16 py-16">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 lg:gap-8">
          
          {/* Column 1 & 2: Brand & Info */}
          <div className="lg:col-span-2 space-y-5">
            <div className="flex items-center gap-3.5">
              <div className="bg-white rounded-xl shadow-md border border-white/20 p-1 flex items-center justify-center">
                <img 
                  src="/logo/smartcare-logo.jpg" 
                  alt="SmartCare POS Logo" 
                  className="h-8 w-auto object-contain"
                />
              </div>
              <span className="text-xl font-bold text-white tracking-tight">SmartCare-POS</span>
            </div>
            
            <p className="text-sm text-slate-400 leading-relaxed max-w-sm">
              Simplify clinical and dispensary operations. A dependable multi-tenant pharmacy and retail management platform built by Mavora Technologies.
            </p>

            <div className="flex items-center gap-2 text-xs text-slate-400 font-medium pt-2">
              <span className="w-2 h-2 rounded-full bg-[#62C02A] inline-block"></span>
              <span>Kilimani, Wood Avenue, Nairobi, Kenya</span>
            </div>
          </div>

          {/* Column 3: Solutions */}
          <div className="space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-white">Solutions</h4>
            <ul className="space-y-2.5 text-sm">
              <li><a href="#features" className="hover:text-white transition-colors">Pharmacy POS Terminals</a></li>
              <li><a href="#features" className="hover:text-white transition-colors">Batch & Expiry Tracking</a></li>
              <li><a href="#features" className="hover:text-white transition-colors">Multi-Branch Inventory</a></li>
              <li><a href="#features" className="hover:text-white transition-colors">Prescription Verification</a></li>
              <li><a href="#features" className="hover:text-white transition-colors">Executive Telemetry</a></li>
            </ul>
          </div>

          {/* Column 4: Hardware & Support */}
          <div className="space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-white">Hardware & Support</h4>
            <ul className="space-y-2.5 text-sm">
              <li><a href="#" className="hover:text-white transition-colors">POS Thermal Printers</a></li>
              <li><a href="#" className="hover:text-white transition-colors">Procurement Outsourcing</a></li>
              <li><a href="#" className="hover:text-white transition-colors">Help Center & Support</a></li>
              <li><a href="#" className="hover:text-white transition-colors">System Status</a></li>
            </ul>
          </div>

          {/* Column 5: Company */}
          <div className="space-y-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-white">Company</h4>
            <ul className="space-y-2.5 text-sm">
              <li><a href="#about" className="hover:text-white transition-colors">About Mavora</a></li>
              <li><a href="#contact" className="hover:text-white transition-colors">Contact Sales</a></li>
              <li><Link href="/login" className="hover:text-white transition-colors">Privacy Policy</Link></li>
              <li><Link href="/login" className="hover:text-white transition-colors">Terms of Service</Link></li>
            </ul>
          </div>

        </div>

        {/* Bottom Bar */}
        <div className="mt-16 pt-8 border-t border-slate-800 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs text-slate-400">
          <p>&copy; 2026 Mavora Technologies Ltd. All rights reserved.</p>
          
          <div className="flex items-center gap-6">
            <span className="font-mono text-slate-500">SmartCare POS v1.0</span>
            <Link href="/login" className="hover:text-white transition-colors">Privacy</Link>
            <Link href="/login" className="hover:text-white transition-colors">Terms</Link>
          </div>
        </div>

      </div>
    </footer>
  );
}