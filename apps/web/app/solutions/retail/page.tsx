'use client';

import Head from 'next/head';
import Link from 'next/link';
import Navbar from '../../components/Navbar';
import Footer from '../../components/Footer';

export default function RetailPharmacies() {
  return (
    <>
      <Head>
        <title>Retail Pharmacies | SmartCare POS</title>
      </Head>
      <div className="min-h-screen flex flex-col bg-white font-sans text-gray-900">
        <Navbar />
        
        <main className="flex-1 w-full max-w-7xl mx-auto px-6 lg:px-16 py-16 lg:py-24 space-y-16">
          <div className="text-center max-w-3xl mx-auto space-y-6">
            <h1 className="text-4xl lg:text-6xl font-black tracking-tight text-[#071321]">
              Built for <span className="text-[#366498]">Retail Pharmacies</span>
            </h1>
            <p className="text-lg lg:text-xl text-gray-600 leading-relaxed">
              High-speed POS checkout, split payments & multi-branch inventory sync. Keep your lines moving and your stock perfectly balanced across all your storefronts.
            </p>
            <div className="pt-4">
              <Link href="/register" className="px-8 py-3.5 text-base font-bold text-white bg-[#62C02A] hover:bg-[#57ad25] rounded-xl shadow-lg transition-all">
                Get Started Free
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="p-8 rounded-3xl bg-slate-50 border border-slate-100 hover:border-[#8BCBF0] transition-colors">
              <div className="text-4xl mb-4">🛒</div>
              <h3 className="text-xl font-bold mb-3">High-Speed Checkout</h3>
              <p className="text-gray-600 text-sm leading-relaxed">Process cash, M-Pesa, and card payments instantly. Support for barcode scanners and automated thermal receipt printing.</p>
            </div>
            <div className="p-8 rounded-3xl bg-slate-50 border border-slate-100 hover:border-[#8BCBF0] transition-colors">
              <div className="text-4xl mb-4">💳</div>
              <h3 className="text-xl font-bold mb-3">Split Payments</h3>
              <p className="text-gray-600 text-sm leading-relaxed">Allow customers to split bills seamlessly between insurance, M-Pesa, and cash without slowing down the queue.</p>
            </div>
            <div className="p-8 rounded-3xl bg-slate-50 border border-slate-100 hover:border-[#8BCBF0] transition-colors">
              <div className="text-4xl mb-4">🔄</div>
              <h3 className="text-xl font-bold mb-3">Multi-Branch Sync</h3>
              <p className="text-gray-600 text-sm leading-relaxed">Transfer stock between branches, view global inventory live, and prevent stockouts with automated reorder alerts.</p>
            </div>
          </div>
        </main>

        <Footer />
      </div>
    </>
  );
}