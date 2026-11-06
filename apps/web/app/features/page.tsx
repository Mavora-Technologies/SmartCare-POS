'use client';

import Head from 'next/head';
import Link from 'next/link';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';

export default function FeaturesPage() {
  return (
    <>
      <Head>
        <title>Platform Features | SmartCare POS</title>
      </Head>
      <div className="min-h-screen flex flex-col bg-white font-sans text-gray-900">
        <Navbar />
        
        {/* Top Hero Section */}
        <main className="w-full flex flex-col items-center justify-center text-center px-6 lg:px-16 py-20 lg:py-28 space-y-8">
          <div className="space-y-4 max-w-4xl mx-auto">
            <span className="text-xs font-black tracking-[0.2em] text-[#00c6b5] uppercase">Platform Capabilities</span>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-[1.1]">
              <span className="text-[#071321]">Engineered for Complete</span><br/>
              <span className="text-[#00a3ff]">Pharmacy & POS Control</span>
            </h1>
            <p className="text-lg lg:text-xl text-[#2d7f8d] max-w-3xl mx-auto pt-2 font-medium leading-relaxed">
              Discover how SmartCare unifies dispensary checkout, prescription verification, stock room procurement, M-Pesa payments, and multi-branch management into a single cloud platform.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-4 pt-4">
            <Link 
              href="/register" 
              className="w-full sm:w-auto px-8 py-3.5 text-sm font-bold text-white bg-[#0052FF] hover:bg-[#0043ce] rounded-lg shadow-md transition-colors"
            >
              Start Free Trial
            </Link>
            <Link 
              href="#pricing" 
              className="w-full sm:w-auto px-8 py-3.5 text-sm font-bold text-[#071321] bg-white border border-gray-200 hover:border-gray-300 hover:bg-gray-50 rounded-lg shadow-sm transition-all"
            >
              View Pricing Plans
            </Link>
          </div>
        </main>

        {/* Feature Grid Section */}
        <section className="w-full bg-[#f8f9fc] px-6 lg:px-16 py-20 lg:py-28">
          <div className="max-w-7xl mx-auto space-y-12">
            
            <div className="text-center space-y-3">
              <span className="text-xs font-black tracking-[0.2em] text-[#00c6b5] uppercase">Core Modules</span>
              <h2 className="text-3xl lg:text-4xl font-black text-[#071321]">
                Built for the Realities of Kenyan Healthcare
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8 pt-8">
              
              {/* Feature 1 */}
              <div className="bg-white p-8 rounded-2xl shadow-[0_4px_20px_-4px_rgba(0,0,0,0.05)] border border-gray-100 hover:shadow-lg transition-shadow">
                <div className="w-12 h-12 bg-[#eef5ff] rounded-xl flex items-center justify-center mb-6 border border-[#d6e6ff]">
                  <span className="text-[#0052FF] text-xl font-black">🖥️</span>
                </div>
                <h3 className="text-[17px] font-bold text-[#071321] mb-2.5">High-Speed Touch POS</h3>
                <p className="text-[13.5px] text-gray-500 leading-relaxed font-medium">
                  Lightning-fast order entry, intuitive catalog grids, barcode scanner support, and offline-aware resilience designed for busy dispensary rush hours.
                </p>
              </div>

              {/* Feature 2 */}
              <div className="bg-white p-8 rounded-2xl shadow-[0_4px_20px_-4px_rgba(0,0,0,0.05)] border border-gray-100 hover:shadow-lg transition-shadow">
                <div className="w-12 h-12 bg-[#eef5ff] rounded-xl flex items-center justify-center mb-6 border border-[#d6e6ff]">
                  <span className="text-[#0052FF] text-xl font-black">📋</span>
                </div>
                <h3 className="text-[17px] font-bold text-[#071321] mb-2.5">Prescription Verification</h3>
                <p className="text-[13.5px] text-gray-500 leading-relaxed font-medium">
                  Replace paper logs with digital verification screens. Secure pharmacist override protocols ensure controlled substances are dispensed accurately.
                </p>
              </div>

              {/* Feature 3 */}
              <div className="bg-white p-8 rounded-2xl shadow-[0_4px_20px_-4px_rgba(0,0,0,0.05)] border border-gray-100 hover:shadow-lg transition-shadow">
                <div className="w-12 h-12 bg-[#eef5ff] rounded-xl flex items-center justify-center mb-6 border border-[#d6e6ff]">
                  <span className="text-[#0052FF] text-xl font-black">💸</span>
                </div>
                <h3 className="text-[17px] font-bold text-[#071321] mb-2.5">M-Pesa Daraja Integration</h3>
                <p className="text-[13.5px] text-gray-500 leading-relaxed font-medium">
                  Native STK push checkout and automated transaction reconciliation to verify customer payments instantly directly at the retail register.
                </p>
              </div>

              {/* Feature 4 */}
              <div className="bg-white p-8 rounded-2xl shadow-[0_4px_20px_-4px_rgba(0,0,0,0.05)] border border-gray-100 hover:shadow-lg transition-shadow">
                <div className="w-12 h-12 bg-[#eef5ff] rounded-xl flex items-center justify-center mb-6 border border-[#d6e6ff]">
                  <span className="text-[#0052FF] text-xl font-black">📦</span>
                </div>
                <h3 className="text-[17px] font-bold text-[#071321] mb-2.5">Inventory & Batch Tracking</h3>
                <p className="text-[13.5px] text-gray-500 leading-relaxed font-medium">
                  Automatic stock deduction per item sold, strict FEFO (First Expire, First Out) batch tracking, and early warning low-stock threshold alerts.
                </p>
              </div>

              {/* Feature 5 */}
              <div className="bg-white p-8 rounded-2xl shadow-[0_4px_20px_-4px_rgba(0,0,0,0.05)] border border-gray-100 hover:shadow-lg transition-shadow">
                <div className="w-12 h-12 bg-[#eef5ff] rounded-xl flex items-center justify-center mb-6 border border-[#d6e6ff]">
                  <span className="text-[#0052FF] text-xl font-black">🏢</span>
                </div>
                <h3 className="text-[17px] font-bold text-[#071321] mb-2.5">Multi-Branch Management</h3>
                <p className="text-[13.5px] text-gray-500 leading-relaxed font-medium">
                  Manage multiple pharmacies, regional catalogs, centralized procurement, and consolidated executive reporting from a single dashboard.
                </p>
              </div>

              {/* Feature 6 */}
              <div className="bg-white p-8 rounded-2xl shadow-[0_4px_20px_-4px_rgba(0,0,0,0.05)] border border-gray-100 hover:shadow-lg transition-shadow">
                <div className="w-12 h-12 bg-[#eef5ff] rounded-xl flex items-center justify-center mb-6 border border-[#d6e6ff]">
                  <span className="text-[#0052FF] text-xl font-black">📊</span>
                </div>
                <h3 className="text-[17px] font-bold text-[#071321] mb-2.5">Real-Time Analytics</h3>
                <p className="text-[13.5px] text-gray-500 leading-relaxed font-medium">
                  Track hourly sales velocity, top-performing retail items, blind cashier shift reconciliation, and KRA-ready tax levy reports instantly.
                </p>
              </div>

            </div>

            {/* Bottom CTA Banner */}
            <div className="mt-20 bg-white rounded-3xl p-8 lg:p-12 shadow-[0_10px_40px_-10px_rgba(0,0,0,0.08)] border border-gray-100 flex flex-col md:flex-row items-center justify-between gap-8">
              <div className="space-y-3 max-w-xl text-center md:text-left">
                <span className="bg-[#eef5ff] text-[#0052FF] text-[10px] font-black tracking-widest uppercase px-3 py-1.5 rounded-full">
                  Get Started Today
                </span>
                <h3 className="text-2xl lg:text-3xl font-black text-[#071321]">
                  Ready to Experience SmartCare in Action?
                </h3>
                <p className="text-sm text-gray-500 font-medium">
                  Contact our Kilimani team or schedule a personalized walkthrough to see how SmartCare elevates pharmacy operations.
                </p>
              </div>
              <div className="shrink-0">
                <a 
                  href="#contact" 
                  className="px-8 py-3.5 text-sm font-bold text-white bg-[#0052FF] hover:bg-[#0043ce] rounded-xl shadow-lg transition-colors inline-block"
                >
                  Contact Sales Team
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