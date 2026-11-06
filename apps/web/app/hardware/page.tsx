'use client';

import Head from 'next/head';
import Link from 'next/link';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';

export default function HardwarePage() {
  return (
    <>
      <Head>
        <title>Hardware & Procurement | SmartCare POS</title>
      </Head>
      <div className="min-h-screen flex flex-col bg-white font-sans text-gray-900">
        <Navbar />
        
        {/* Top Hero Section (White) */}
        <section className="w-full flex flex-col items-center justify-center text-center px-6 lg:px-16 pt-20 pb-16 lg:pt-28 lg:pb-24 space-y-8">
          <div className="space-y-4 max-w-4xl mx-auto">
            <span className="text-xs font-black tracking-[0.2em] text-[#00c6b5] uppercase">
              Reliable Pharmacy Hardware & Procurement
            </span>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-[1.1]">
              <span className="text-[#071321]">Enterprise-Grade POS Hardware &</span><br/>
              <span className="text-[#00a3ff]">Peripherals for Kenya</span>
            </h1>
            <p className="text-lg lg:text-xl text-[#2d7f8d] max-w-3xl mx-auto pt-4 font-medium leading-relaxed">
              Equip your pharmacy, clinic, or wholesale dispensary with high-speed touch terminals, thermal receipt printers, barcode scanners, and secure cash drawers.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-4 pt-4">
            <a 
              href="#contact" 
              className="w-full sm:w-auto px-8 py-3.5 text-sm font-bold text-white bg-[#0052FF] hover:bg-[#0043ce] rounded-lg shadow-md transition-colors"
            >
              Request Hardware Quote
            </a>
            <Link 
              href="/#pricing" 
              className="w-full sm:w-auto px-8 py-3.5 text-sm font-bold text-[#071321] bg-white border border-gray-200 hover:border-gray-300 hover:bg-gray-50 rounded-lg shadow-sm transition-all"
            >
              View Software Plans
            </Link>
          </div>
        </section>

        {/* Dark Navy Procurement Section */}
        <section className="w-full bg-[#071321] px-6 lg:px-16 py-20 lg:py-24">
          <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center">
            
            {/* Left Content */}
            <div className="space-y-6">
              <div className="inline-block px-3 py-1.5 bg-[#0a1e35] text-[#00c6b5] text-xs font-bold rounded border border-[#00c6b5]/30">
                Full-Service Procurement & Outsourcing
              </div>
              <h2 className="text-3xl lg:text-4xl font-black text-white leading-tight">
                We Outsource & Source Custom Hardware For You
              </h2>
              <p className="text-slate-300 text-[15px] leading-relaxed">
                Don't have time to navigate suppliers or worry about compatibility? Mavora Technologies sources, imports, tests, and configures all required POS hardware, thermal printers, barcode scanners, and digital display tablets specifically tailored to your pharmacy's footprint.
              </p>
            </div>

            {/* Right Checks */}
            <div className="space-y-4">
              <div className="flex items-center gap-4 bg-[#112338] border border-[#1e3a5f] p-4 rounded-xl">
                <div className="w-6 h-6 rounded bg-[#00c6b5] flex items-center justify-center shrink-0">
                  <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                </div>
                <span className="text-white text-sm font-bold">Custom Vendor Sourcing & Imports</span>
              </div>
              
              <div className="flex items-center gap-4 bg-[#112338] border border-[#1e3a5f] p-4 rounded-xl">
                <div className="w-6 h-6 rounded bg-[#00c6b5] flex items-center justify-center shrink-0">
                  <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                </div>
                <span className="text-white text-sm font-bold">Pre-Configured & Quality Tested</span>
              </div>

              <div className="flex items-center gap-4 bg-[#112338] border border-[#1e3a5f] p-4 rounded-xl">
                <div className="w-6 h-6 rounded bg-[#00c6b5] flex items-center justify-center shrink-0">
                  <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
                </div>
                <span className="text-white text-sm font-bold">On-Site Installation in Kenya</span>
              </div>
            </div>

          </div>
        </section>

        {/* Hardware Bundles Grid */}
        <section className="w-full bg-[#f8f9fc] px-6 lg:px-16 py-20 lg:py-24">
          <div className="max-w-7xl mx-auto space-y-12">
            
            <h2 className="text-3xl lg:text-4xl font-black text-[#071321] text-center">
              Recommended Hardware Bundles
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-8 pt-6">
              
              {/* Card 1 */}
              <div className="bg-white rounded-2xl shadow-[0_4px_20px_-4px_rgba(0,0,0,0.05)] border border-gray-100 flex flex-col hover:shadow-lg transition-shadow">
                <div className="p-8 flex-1">
                  <div className="w-12 h-12 bg-[#eef5ff] rounded-xl flex items-center justify-center mb-6 border border-[#d6e6ff]">
                    <svg className="w-6 h-6 text-[#0052FF]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
                  </div>
                  <h3 className="text-lg font-bold text-[#071321] mb-3">Touch POS Terminal</h3>
                  <p className="text-[13px] text-[#2d7f8d] leading-relaxed mb-6 font-medium">
                    High-performance 15-inch capacitive touchscreen terminal designed for fast retail and clinical dispensary checkout workflows.
                  </p>
                  <ul className="space-y-2 mb-6">
                    <li className="flex items-start gap-2 text-[12.5px] text-gray-600 font-medium">
                      <span className="text-[#00c6b5] font-bold mt-0.5">✓</span> Splash-proof front bezel
                    </li>
                    <li className="flex items-start gap-2 text-[12.5px] text-gray-600 font-medium">
                      <span className="text-[#00c6b5] font-bold mt-0.5">✓</span> Integrated customer display option
                    </li>
                  </ul>
                </div>
                <div className="px-8 py-5 border-t border-gray-100 bg-gray-50/50 rounded-b-2xl">
                  <span className="text-[10px] font-black tracking-widest text-[#2d7f8d] uppercase">IN STOCK / SOURCED ON DEMAND</span>
                </div>
              </div>

              {/* Card 2 */}
              <div className="bg-white rounded-2xl shadow-[0_4px_20px_-4px_rgba(0,0,0,0.05)] border border-gray-100 flex flex-col hover:shadow-lg transition-shadow">
                <div className="p-8 flex-1">
                  <div className="w-12 h-12 bg-[#eef5ff] rounded-xl flex items-center justify-center mb-6 border border-[#d6e6ff]">
                    <svg className="w-6 h-6 text-[#0052FF]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" /></svg>
                  </div>
                  <h3 className="text-lg font-bold text-[#071321] mb-3">Thermal Receipt Printers</h3>
                  <p className="text-[13px] text-[#2d7f8d] leading-relaxed mb-6 font-medium">
                    High-speed 80mm and 58mm thermal printers for instant customer receipts and backend dispensing tickets.
                  </p>
                  <ul className="space-y-2 mb-6">
                    <li className="flex items-start gap-2 text-[12.5px] text-gray-600 font-medium">
                      <span className="text-[#00c6b5] font-bold mt-0.5">✓</span> Ethernet, USB, & Wi-Fi connectivity
                    </li>
                    <li className="flex items-start gap-2 text-[12.5px] text-gray-600 font-medium">
                      <span className="text-[#00c6b5] font-bold mt-0.5">✓</span> Auto-cutter with audio buzzer
                    </li>
                  </ul>
                </div>
                <div className="px-8 py-5 border-t border-gray-100 bg-gray-50/50 rounded-b-2xl">
                  <span className="text-[10px] font-black tracking-widest text-[#2d7f8d] uppercase">IN STOCK / SOURCED ON DEMAND</span>
                </div>
              </div>

              {/* Card 3 */}
              <div className="bg-white rounded-2xl shadow-[0_4px_20px_-4px_rgba(0,0,0,0.05)] border border-gray-100 flex flex-col hover:shadow-lg transition-shadow">
                <div className="p-8 flex-1">
                  <div className="w-12 h-12 bg-[#eef5ff] rounded-xl flex items-center justify-center mb-6 border border-[#d6e6ff]">
                    <svg className="w-6 h-6 text-[#0052FF]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" /></svg>
                  </div>
                  <h3 className="text-lg font-bold text-[#071321] mb-3">Secure Cash Drawers</h3>
                  <p className="text-[13px] text-[#2d7f8d] leading-relaxed mb-6 font-medium">
                    Heavy-duty steel cash drawers with RJ11/12 printer kick interfaces for secure shift reconciliation and cash management.
                  </p>
                  <ul className="space-y-2 mb-6">
                    <li className="flex items-start gap-2 text-[12.5px] text-gray-600 font-medium">
                      <span className="text-[#00c6b5] font-bold mt-0.5">✓</span> 5 bill slots / 8 coin compartments
                    </li>
                    <li className="flex items-start gap-2 text-[12.5px] text-gray-600 font-medium">
                      <span className="text-[#00c6b5] font-bold mt-0.5">✓</span> 3-position key lock security
                    </li>
                  </ul>
                </div>
                <div className="px-8 py-5 border-t border-gray-100 bg-gray-50/50 rounded-b-2xl">
                  <span className="text-[10px] font-black tracking-widest text-[#2d7f8d] uppercase">IN STOCK / SOURCED ON DEMAND</span>
                </div>
              </div>

            </div>

            {/* Bottom CTA Banner */}
            <div className="mt-20 bg-white rounded-3xl p-8 lg:p-12 shadow-[0_10px_40px_-10px_rgba(0,0,0,0.08)] border border-gray-100 flex flex-col md:flex-row items-center justify-between gap-8">
              <div className="space-y-3 max-w-xl text-center md:text-left">
                <span className="bg-[#eef5ff] text-[#0052FF] text-[10px] font-black tracking-widest uppercase px-3 py-1.5 rounded-full">
                  Hardware Solutions
                </span>
                <h3 className="text-2xl lg:text-3xl font-black text-[#071321]">
                  Need Us to Handle Your Hardware Procurement?
                </h3>
                <p className="text-sm text-[#2d7f8d] font-medium">
                  Contact our team to outline your outlet's technical brief. We will procure, configure, and install everything on-site.
                </p>
              </div>
              <div className="shrink-0">
                <a 
                  href="#contact" 
                  className="px-8 py-3.5 text-sm font-bold text-white bg-[#0052FF] hover:bg-[#0043ce] rounded-xl shadow-lg transition-colors inline-block"
                >
                  Request Procurement Brief
                </a>
              </div>
            </div>

          </div>
        </section>

        <Footer />
      </div>
    </>
  );
}