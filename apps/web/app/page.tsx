'use client';

import Head from 'next/head';
import Navbar from './components/Navbar';
import Footer from './components/Footer';

export default function LandingPage() {
  return (
    <>
      <Head>
        <title>SmartCare-POS | Intelligent Pharmacy Management Platform</title>
        <meta name="description" content="Clinical-grade pharmacy operating system for Kenya, featuring multi-branch inventory, batch tracking, and M-Pesa integration." />
        <link rel="icon" href="/logo/smartcare-logo.jpg" />
      </Head>

      <div className="min-h-screen w-full bg-white text-gray-900 flex flex-col justify-between font-sans selection:bg-[#366498] selection:text-white overflow-x-hidden">
        
        {/* Render Separated Navbar Component */}
        <Navbar />
        
        <main className="flex-1 w-full flex flex-col items-center justify-start text-center px-6 lg:px-16 pt-12 pb-24 lg:pt-16 lg:pb-32 relative overflow-hidden bg-gradient-to-b from-[#8BCBF0]/20 via-[#CBEBD0]/30 to-white">
          <div className="relative z-10 w-full max-w-5xl mx-auto space-y-8">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#CBEBD0] text-[#366498] text-sm font-bold tracking-wide shadow-sm border border-[#8BCBF0]">
              <span>🛡️ Clinical-Grade Pharmacy Operating System for Kenya</span>
            </div>
            
            <h1 className="text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight leading-[1.15] text-gray-900">
              Intelligent Pharmacy Management & <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#366498] to-[#62C02A]">Dispensary Platform</span>
            </h1>
            
            <p className="text-gray-700 text-lg lg:text-xl max-w-3xl mx-auto font-normal leading-relaxed">
              Manage multi-branch inventory, real-time batch tracking, prescriptions, M-Pesa payments, and regulatory compliance seamlessly in one unified platform.
            </p>
          </div>
        </main>

        <section id="features" className="w-full px-6 lg:px-16 py-24 bg-[#CBEBD0]/20 border-t border-[#8BCBF0]/30">
          <div className="w-full space-y-16">
            <div className="text-center space-y-4 max-w-3xl mx-auto">
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight text-gray-900">What the POS Covers</h2>
              <p className="text-gray-600 text-lg lg:text-xl">Engineered specifically for clinical accuracy and high-speed retail checkout workflows.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 w-full">
              <div className="bg-white p-8 lg:p-10 rounded-3xl border border-[#8BCBF0]/50 shadow-xl flex flex-col justify-between hover:border-[#366498] transition-all group">
                <div className="space-y-5">
                  <div className="w-14 h-14 rounded-2xl bg-[#8BCBF0]/30 text-[#366498] flex items-center justify-center text-3xl font-bold border border-[#8BCBF0] group-hover:scale-110 transition-transform">⚡</div>
                  <h3 className="text-xl lg:text-2xl font-bold text-gray-900">Lightning-Fast POS Terminal</h3>
                  <p className="text-gray-600 text-base leading-relaxed">Process sales instantly with integrated M-Pesa, cash, and card checkout options, paired with instant thermal receipt generation.</p>
                </div>
              </div>

              <div className="bg-white p-8 lg:p-10 rounded-3xl border border-[#62C02A]/30 shadow-xl flex flex-col justify-between hover:border-[#62C02A] transition-all group">
                <div className="space-y-5">
                  <div className="w-14 h-14 rounded-2xl bg-[#CBEBD0] text-[#62C02A] flex items-center justify-center text-3xl font-bold border border-[#62C02A]/50 group-hover:scale-110 transition-transform">📦</div>
                  <h3 className="text-xl lg:text-2xl font-bold text-gray-900">Batch & Inventory Tracking</h3>
                  <p className="text-gray-600 text-base leading-relaxed">Never lose track of expiry dates or stock levels. Monitor batch numbers, quantities received, and automated low-stock alerts.</p>
                </div>
              </div>

              <div className="bg-white p-8 lg:p-10 rounded-3xl border border-[#8BCBF0]/50 shadow-xl flex flex-col justify-between hover:border-[#366498] transition-all group">
                <div className="space-y-5">
                  <div className="w-14 h-14 rounded-2xl bg-[#8BCBF0]/30 text-[#366498] flex items-center justify-center text-3xl font-bold border border-[#8BCBF0] group-hover:scale-110 transition-transform">📊</div>
                  <h3 className="text-xl lg:text-2xl font-bold text-gray-900">Executive Telemetry & Reports</h3>
                  <p className="text-gray-600 text-base leading-relaxed">Gain immediate visibility into gross revenue, completed orders, payment breakdowns, and branch performance metrics.</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="about" className="w-full px-6 lg:px-16 py-24 bg-white border-t border-[#8BCBF0]/30">
          <div className="w-full grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center">
            <div className="space-y-6">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#CBEBD0] text-[#366498] text-sm font-bold border border-[#8BCBF0]">
                <span>About SmartCare POS</span>
              </div>
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black text-gray-900 tracking-tight leading-tight">
                Empowering African Healthcare & Pharmacies
              </h2>
              <p className="text-gray-700 text-base lg:text-lg leading-relaxed">
                Developed by <strong className="text-gray-900">Mavora Technologies</strong>, SmartCare POS is built to solve the unique operational challenges faced by modern pharmacies in Nairobi and across the region. We combine enterprise-grade security with intuitive user interfaces to make dispensary management effortless.
              </p>
            </div>

            <div className="bg-gradient-to-br from-[#8BCBF0]/20 to-[#CBEBD0]/40 p-8 lg:p-12 rounded-3xl border border-[#366498]/30 shadow-xl space-y-6">
              <h3 className="text-2xl font-bold text-gray-900">Why Pharmacy Leaders Choose Us</h3>
              <ul className="space-y-5 text-base text-gray-700">
                <li className="flex items-start gap-4">
                  <span className="text-[#62C02A] font-bold text-xl flex-shrink-0">✓</span>
                  <span>Custom product imaging & catalog management with local uploads or Cloudinary support.</span>
                </li>
                <li className="flex items-start gap-4">
                  <span className="text-[#62C02A] font-bold text-xl flex-shrink-0">✓</span>
                  <span>Optimized receipt printing workflows with zero browser margin hassle.</span>
                </li>
                <li className="flex items-start gap-4">
                  <span className="text-[#62C02A] font-bold text-xl flex-shrink-0">✓</span>
                  <span>Secure role-based access control and live audit trails.</span>
                </li>
              </ul>
            </div>
          </div>
        </section>

        <section id="contact" className="w-full px-6 lg:px-16 py-24 bg-[#8BCBF0]/10 border-t border-[#8BCBF0]/30">
          <div className="w-full max-w-5xl mx-auto text-center space-y-12">
            <div className="space-y-4">
              <h2 className="text-3xl sm:text-4xl lg:text-5xl font-black text-gray-900 tracking-tight">Get in Touch with Mavora Technologies</h2>
              <p className="text-gray-600 text-lg lg:text-xl max-w-2xl mx-auto">Ready to elevate your pharmacy operations? Contact our team for onboarding, inquiries, or custom enterprise solutions.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 lg:gap-8 w-full pt-4">
              <a 
                href="tel:+254795707823"
                className="bg-white hover:border-[#366498] border border-[#8BCBF0]/50 p-8 rounded-3xl flex flex-col items-center justify-center text-center transition-all shadow-xl group"
              >
                <span className="text-4xl mb-3 group-hover:scale-110 transition-transform">📞</span>
                <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-1">Call / WhatsApp</span>
                <span className="text-lg lg:text-xl font-bold text-gray-900">+254 (0) 795 707 823</span>
              </a>

              <a 
                href="mailto:info@mavoratechnologies.com"
                className="bg-white hover:border-[#366498] border border-[#8BCBF0]/50 p-8 rounded-3xl flex flex-col items-center justify-center text-center transition-all shadow-xl group"
              >
                <span className="text-4xl mb-3 group-hover:scale-110 transition-transform">✉️</span>
                <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-1">Email Support</span>
                <span className="text-lg lg:text-xl font-bold text-gray-900 break-all">info@mavoratechnologies.com</span>
              </a>
            </div>
          </div>
        </section>

        {/* Render Separated Footer Component */}
        <Footer />
      </div>
    </>
  );
}