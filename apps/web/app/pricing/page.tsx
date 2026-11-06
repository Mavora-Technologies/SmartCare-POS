'use client';

import Head from 'next/head';
import Link from 'next/link';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';

export default function PricingPage() {
  return (
    <>
      <Head>
        <title>Pricing Plans | SmartCare POS</title>
      </Head>
      <div className="min-h-screen flex flex-col bg-[#f8f9fc] font-sans text-gray-900">
        <Navbar />
        
        <main className="flex-1 w-full max-w-7xl mx-auto px-6 lg:px-16 py-20 lg:py-28 space-y-16">
          
          {/* Header Section */}
          <div className="text-center space-y-5 max-w-3xl mx-auto">
            <span className="text-[11px] font-black tracking-[0.2em] text-[#00c6b5] uppercase">
              Transparent SaaS Plans
            </span>
            <h1 className="text-4xl lg:text-6xl font-black text-[#071321] tracking-tight">
              Simple Pricing for Every Pharmacy Size
            </h1>
            <p className="text-[#2d7f8d] text-[17px] font-medium leading-relaxed">
              Choose the ideal tier for your single-outlet pharmacy, clinic, or multi-branch dispensary group. Scale resources seamlessly as your operations expand.
            </p>
            
            {/* Billing Toggle */}
            <div className="inline-flex items-center bg-white border border-gray-200 rounded-lg p-1.5 mt-4 shadow-sm">
              <button className="px-6 py-2 text-sm font-bold text-white bg-[#0052FF] rounded-md shadow-sm">
                Monthly Billing
              </button>
              <button className="px-6 py-2 text-sm font-bold text-gray-600 hover:text-gray-900 transition-colors">
                Bi-Annual <span className="text-[10px] text-gray-400 font-semibold ml-1">(6 Mos)</span>
              </button>
              <button className="px-6 py-2 text-sm font-bold text-gray-600 hover:text-gray-900 transition-colors">
                Annual <span className="text-[10px] text-[#00c6b5] font-black ml-1 uppercase">Save 17%</span>
              </button>
            </div>
          </div>

          {/* Pricing Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-4 items-end">
            
            {/* 1. Starter Plan */}
            <div className="bg-white rounded-2xl p-8 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)] border border-gray-100 flex flex-col h-[520px]">
              <div className="mb-4">
                <span className="bg-[#eef5ff] text-[#0052FF] text-[10px] font-black tracking-wider uppercase px-2.5 py-1 rounded">Starter</span>
              </div>
              <h3 className="text-2xl font-bold text-[#071321] mb-2">Single Outlet</h3>
              <p className="text-[13px] text-gray-500 font-medium leading-relaxed mb-6 flex-1">
                Core POS & inventory management for independent pharmacies and chemists.
              </p>
              <div className="mb-8">
                <span className="text-3xl font-black text-[#071321]">KSh 2,500</span>
                <span className="text-sm text-gray-500 font-medium"> / month</span>
              </div>
              <ul className="space-y-3 mb-8">
                <li className="flex items-center gap-2.5 text-[13px] text-[#071321] font-medium"><span className="text-[#00c6b5] font-bold">✓</span> Core POS & Checkout</li>
                <li className="flex items-center gap-2.5 text-[13px] text-[#071321] font-medium"><span className="text-[#00c6b5] font-bold">✓</span> Basic Inventory Tracking</li>
                <li className="flex items-center gap-2.5 text-[13px] text-[#071321] font-medium"><span className="text-[#00c6b5] font-bold">✓</span> 1 Terminal Connection</li>
                <li className="flex items-center gap-2.5 text-[13px] text-[#071321] font-medium"><span className="text-[#00c6b5] font-bold">✓</span> Standard Email Support</li>
              </ul>
              <Link href="/register" className="w-full py-3.5 text-sm font-bold text-[#0052FF] border border-[#0052FF]/20 hover:border-[#0052FF] hover:bg-[#eef5ff] text-center rounded-xl transition-all">
                Get Started
              </Link>
            </div>

            {/* 2. Business Plan (Highlighted) */}
            <div className="bg-[#071321] rounded-2xl p-8 shadow-2xl border border-[#1e3a5f] flex flex-col relative h-[560px] transform lg:-translate-y-4">
              <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-[#0052FF] text-white text-[10px] font-black tracking-wider uppercase px-4 py-1.5 rounded-full shadow-lg">
                Most Popular
              </div>
              <div className="mb-4 pt-2">
                <span className="bg-[#112338] text-[#00c6b5] border border-[#00c6b5]/20 text-[10px] font-black tracking-wider uppercase px-2.5 py-1 rounded">Business</span>
              </div>
              <h3 className="text-2xl font-bold text-white mb-2">Growing Pharmacy</h3>
              <p className="text-[13px] text-slate-400 font-medium leading-relaxed mb-6 flex-1">
                Multi-user operations for busy dispensaries and busy clinics.
              </p>
              <div className="mb-8">
                <span className="text-3xl font-black text-white">KSh 4,500</span>
                <span className="text-sm text-slate-400 font-medium"> / month</span>
              </div>
              <ul className="space-y-3 mb-8">
                <li className="flex items-center gap-2.5 text-[13px] text-white font-medium"><span className="text-[#00c6b5] font-bold">✓</span> Multi-User Operations</li>
                <li className="flex items-center gap-2.5 text-[13px] text-white font-medium"><span className="text-[#00c6b5] font-bold">✓</span> Prescription Verification</li>
                <li className="flex items-center gap-2.5 text-[13px] text-white font-medium"><span className="text-[#00c6b5] font-bold">✓</span> M-Pesa Daraja Integration</li>
                <li className="flex items-center gap-2.5 text-[13px] text-white font-medium"><span className="text-[#00c6b5] font-bold">✓</span> Shift Reconciliation</li>
              </ul>
              <Link href="/register" className="w-full py-3.5 text-sm font-bold text-white bg-[#0052FF] hover:bg-[#0043ce] text-center rounded-xl shadow-[0_0_20px_rgba(0,82,255,0.4)] transition-all">
                Start Business Trial
              </Link>
            </div>

            {/* 3. Professional Plan */}
            <div className="bg-white rounded-2xl p-8 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)] border border-gray-100 flex flex-col h-[520px]">
              <div className="mb-4">
                <span className="bg-[#eef5ff] text-[#0052FF] text-[10px] font-black tracking-wider uppercase px-2.5 py-1 rounded">Professional</span>
              </div>
              <h3 className="text-2xl font-bold text-[#071321] mb-2">Advanced Venue</h3>
              <p className="text-[13px] text-gray-500 font-medium leading-relaxed mb-6 flex-1">
                Advanced reporting, batch tracking, and deep analytics for high-volume pharmacies.
              </p>
              <div className="mb-8">
                <span className="text-3xl font-black text-[#071321]">KSh 8,000</span>
                <span className="text-sm text-gray-500 font-medium"> / month</span>
              </div>
              <ul className="space-y-3 mb-8">
                <li className="flex items-center gap-2.5 text-[13px] text-[#071321] font-medium"><span className="text-[#00c6b5] font-bold">✓</span> Advanced Reporting & Analytics</li>
                <li className="flex items-center gap-2.5 text-[13px] text-[#071321] font-medium"><span className="text-[#00c6b5] font-bold">✓</span> Batch & FEFO Expiry Tracking</li>
                <li className="flex items-center gap-2.5 text-[13px] text-[#071321] font-medium"><span className="text-[#00c6b5] font-bold">✓</span> Spoilage & Breakage Tracking</li>
                <li className="flex items-center gap-2.5 text-[13px] text-[#071321] font-medium"><span className="text-[#00c6b5] font-bold">✓</span> Priority 24/7 Support</li>
              </ul>
              <Link href="/register" className="w-full py-3.5 text-sm font-bold text-[#0052FF] border border-[#0052FF]/20 hover:border-[#0052FF] hover:bg-[#eef5ff] text-center rounded-xl transition-all">
                Get Started
              </Link>
            </div>

            {/* 4. Enterprise Plan */}
            <div className="bg-white rounded-2xl p-8 shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)] border border-gray-100 flex flex-col h-[520px]">
              <div className="mb-4">
                <span className="bg-[#eef5ff] text-[#0052FF] text-[10px] font-black tracking-wider uppercase px-2.5 py-1 rounded">Enterprise</span>
              </div>
              <h3 className="text-2xl font-bold text-[#071321] mb-2">Pharmacy Group</h3>
              <p className="text-[13px] text-gray-500 font-medium leading-relaxed mb-6 flex-1">
                Multi-branch management, centralized procurement, and custom integrations.
              </p>
              <div className="mb-8">
                <span className="text-3xl font-black text-[#071321]">KSh 15,000</span>
                <span className="text-sm text-gray-500 font-medium"> / month</span>
              </div>
              <ul className="space-y-3 mb-8">
                <li className="flex items-center gap-2.5 text-[13px] text-[#071321] font-medium"><span className="text-[#00c6b5] font-bold">✓</span> Multi-Branch Management</li>
                <li className="flex items-center gap-2.5 text-[13px] text-[#071321] font-medium"><span className="text-[#00c6b5] font-bold">✓</span> Centralized Procurement</li>
                <li className="flex items-center gap-2.5 text-[13px] text-[#071321] font-medium"><span className="text-[#00c6b5] font-bold">✓</span> Dedicated Account Manager</li>
                <li className="flex items-center gap-2.5 text-[13px] text-[#071321] font-medium"><span className="text-[#00c6b5] font-bold">✓</span> Custom API & ERP Integrations</li>
              </ul>
              <a href="#contact" className="w-full py-3.5 text-sm font-bold text-[#0052FF] border border-[#0052FF]/20 hover:border-[#0052FF] hover:bg-[#eef5ff] text-center rounded-xl transition-all">
                Contact Sales
              </a>
            </div>

          </div>
        </main>
        
        {/* FAQ & Hardware Banner */}
        <section className="w-full bg-white px-6 lg:px-16 py-20 lg:py-24 border-t border-gray-100">
          <div className="max-w-4xl mx-auto text-center space-y-6">
            <span className="text-[11px] font-black tracking-[0.2em] text-[#00c6b5] uppercase">
              Flexible & Transparent
            </span>
            <h2 className="text-3xl lg:text-4xl font-black text-[#071321] tracking-tight">
              Frequently Asked Questions
            </h2>
            <p className="text-[15px] text-[#2d7f8d] font-medium pt-2 pb-6">
              Need help deciding which plan fits your branch setup? Reach out to our Kilimani office or explore our hardware bundles.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <a 
                href="#contact" 
                className="w-full sm:w-auto px-8 py-3.5 text-sm font-bold text-white bg-[#0052FF] hover:bg-[#0043ce] rounded-xl shadow-lg transition-colors"
              >
                Speak with Sales
              </a>
              <Link 
                href="/hardware" 
                className="w-full sm:w-auto px-8 py-3.5 text-sm font-bold text-[#071321] bg-white border border-gray-200 hover:border-gray-300 hover:bg-gray-50 rounded-xl shadow-sm transition-all"
              >
                View POS Hardware Setup
              </Link>
            </div>
          </div>
        </section>

        <Footer />
      </div>
    </>
  );
}