'use client';

import Head from 'next/head';
import Link from 'next/link';
import Navbar from '../../components/Navbar';
import Footer from '../../components/Footer';

export default function ClinicalDispensaries() {
  return (
    <>
      <Head>
        <title>Clinical Dispensaries | SmartCare POS</title>
      </Head>
      <div className="min-h-screen flex flex-col bg-white font-sans text-gray-900">
        <Navbar />
        
        <main className="flex-1 w-full max-w-7xl mx-auto px-6 lg:px-16 py-16 lg:py-24 space-y-16">
          <div className="text-center max-w-3xl mx-auto space-y-6">
            <h1 className="text-4xl lg:text-6xl font-black tracking-tight text-[#071321]">
              Secure <span className="text-[#366498]">Clinical Dispensaries</span>
            </h1>
            <p className="text-lg lg:text-xl text-gray-600 leading-relaxed">
              Prescription verification, cashier shift reconciliation & compliance reporting to meet rigorous healthcare regulations.
            </p>
            <div className="pt-4">
              <Link href="/register" className="px-8 py-3.5 text-base font-bold text-white bg-[#62C02A] hover:bg-[#57ad25] rounded-xl shadow-lg transition-all">
                Get Started Free
              </Link>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="p-8 rounded-3xl bg-slate-50 border border-slate-100 hover:border-[#62C02A] transition-colors">
              <div className="text-4xl mb-4">🩺</div>
              <h3 className="text-xl font-bold mb-3">Prescription Verification</h3>
              <p className="text-gray-600 text-sm leading-relaxed">Mandatory pharmacist override protocols for controlled substances. Digitally log dispensing doctors and prescriptions.</p>
            </div>
            <div className="p-8 rounded-3xl bg-slate-50 border border-slate-100 hover:border-[#62C02A] transition-colors">
              <div className="text-4xl mb-4">👥</div>
              <h3 className="text-xl font-bold mb-3">Shift Reconciliation</h3>
              <p className="text-gray-600 text-sm leading-relaxed">Blind drawer counts and strict cashier shift management to eliminate shrinkage and ensure accounting accuracy.</p>
            </div>
            <div className="p-8 rounded-3xl bg-slate-50 border border-slate-100 hover:border-[#62C02A] transition-colors">
              <div className="text-4xl mb-4">📋</div>
              <h3 className="text-xl font-bold mb-3">Compliance Reporting</h3>
              <p className="text-gray-600 text-sm leading-relaxed">Generate instant, audit-ready reports for pharmacy boards and revenue authorities detailing tax bases and levies.</p>
            </div>
          </div>
        </main>

        <Footer />
      </div>
    </>
  );
}