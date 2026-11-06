'use client';

import Head from 'next/head';
import Link from 'next/link';
import Navbar from '../../components/Navbar';
import Footer from '../../components/Footer';

export default function WholesaleDistributors() {
  return (
    <>
      <Head>
        <title>Wholesale & Distributors | SmartCare POS</title>
      </Head>
      <div className="min-h-screen flex flex-col bg-white font-sans text-gray-900">
        <Navbar />
        
        <main className="flex-1 w-full max-w-7xl mx-auto px-6 lg:px-16 py-16 lg:py-24 space-y-16">
          <div className="text-center max-w-3xl mx-auto space-y-6">
            <h1 className="text-4xl lg:text-6xl font-black tracking-tight text-[#071321]">
              Scale Your <span className="text-[#366498]">Wholesale Operations</span>
            </h1>
            <p className="text-lg lg:text-xl text-gray-600 leading-relaxed">
              Multi-tier pricing matrices, automated purchase orders & batch expiration tracking engineered for massive inventory volumes.
            </p>
            <div className="pt-4">
              <Link href="/register" className="px-8 py-3.5 text-base font-bold text-white bg-[#62C02A] hover:bg-[#57ad25] rounded-xl shadow-lg transition-all">
                Get Started Free
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="p-8 rounded-3xl bg-slate-50 border border-slate-100 hover:border-[#366498] transition-colors">
              <div className="text-4xl mb-4">🏷️</div>
              <h3 className="text-xl font-bold mb-3">Multi-Tier Pricing</h3>
              <p className="text-gray-600 text-sm leading-relaxed">Set custom pricing matrices for different clients. Automatically apply volume discounts for bulk wholesale orders.</p>
            </div>
            <div className="p-8 rounded-3xl bg-slate-50 border border-slate-100 hover:border-[#366498] transition-colors">
              <div className="text-4xl mb-4">📅</div>
              <h3 className="text-xl font-bold mb-3">Batch & Expiry Control</h3>
              <p className="text-gray-600 text-sm leading-relaxed">Track FEFO (First Expire, First Out) precisely. Prevent selling expired stock with hard system blocks and early alerts.</p>
            </div>
            <div className="p-8 rounded-3xl bg-slate-50 border border-slate-100 hover:border-[#366498] transition-colors">
              <div className="text-4xl mb-4">📝</div>
              <h3 className="text-xl font-bold mb-3">Automated POs</h3>
              <p className="text-gray-600 text-sm leading-relaxed">Generate purchase orders instantly when stock hits minimum thresholds. Streamline supplier management.</p>
            </div>
          </div>
        </main>

        <Footer />
      </div>
    </>
  );
}