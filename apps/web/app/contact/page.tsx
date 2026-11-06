'use client';

import Head from 'next/head';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';

export default function ContactPage() {
  return (
    <>
      <Head>
        <title>Contact Us | SmartCare POS</title>
      </Head>
      <div className="min-h-screen flex flex-col bg-[#f8f9fc] font-sans text-gray-900">
        <Navbar />
        
        {/* Header Section */}
        <section className="w-full flex flex-col items-center justify-center text-center px-6 lg:px-16 pt-20 pb-16 lg:pt-24 lg:pb-20 bg-white">
          <div className="space-y-5 max-w-3xl mx-auto">
            <span className="text-[11px] font-black tracking-[0.2em] text-[#00c6b5] uppercase">
              Mavora Technologies Support & Sales
            </span>
            <h1 className="text-4xl lg:text-5xl font-black text-[#071321] tracking-tight">
              Get in Touch with Our Team
            </h1>
            <p className="text-[#2d7f8d] text-[16px] font-medium leading-relaxed">
              Have questions about SmartCare POS, M-Pesa integration, multi-branch deployment, or custom hardware setups? We are here to help your pharmacy grow.
            </p>
          </div>
        </section>

        {/* Contact Content Section */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-6 lg:px-16 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            
            {/* Left Column: Contact Info Cards */}
            <div className="lg:col-span-4 space-y-6">
              
              {/* Address Card */}
              <div className="bg-white p-8 rounded-2xl shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)] border border-gray-100 flex flex-col items-start">
                <div className="w-12 h-12 bg-[#eef5ff] rounded-xl flex items-center justify-center mb-5">
                  <svg className="w-6 h-6 text-[#0052FF]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.243-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                </div>
                <h3 className="text-lg font-bold text-[#071321] mb-2">HQ Address</h3>
                <p className="text-[14px] text-[#071321] font-bold">Mavora Technologies Ltd</p>
                <p className="text-[14px] text-[#2d7f8d] font-medium mt-1">Concert House, Wood Avenue,</p>
                <p className="text-[14px] text-[#2d7f8d] font-medium">Kilimani, Nairobi, Kenya</p>
              </div>

              {/* Phone Card */}
              <div className="bg-white p-8 rounded-2xl shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)] border border-gray-100 flex flex-col items-start">
                <div className="w-12 h-12 bg-[#eef5ff] rounded-xl flex items-center justify-center mb-5">
                  <svg className="w-6 h-6 text-[#0052FF]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" /></svg>
                </div>
                <h3 className="text-lg font-bold text-[#071321] mb-2">Phone / Call Desk</h3>
                <a href="tel:+254795707823" className="text-[15px] text-[#0052FF] font-bold hover:underline mb-2">+254 795 707 823</a>
                <p className="text-[12px] text-[#2d7f8d] font-medium">Available Monday – Friday</p>
                <p className="text-[12px] text-[#2d7f8d] font-medium">(8:30 AM – 5:00 PM EAT)</p>
              </div>

              {/* Email Card */}
              <div className="bg-white p-8 rounded-2xl shadow-[0_4px_20px_-4px_rgba(0,0,0,0.03)] border border-gray-100 flex flex-col items-start">
                <div className="w-12 h-12 bg-[#eef5ff] rounded-xl flex items-center justify-center mb-5">
                  <svg className="w-6 h-6 text-[#0052FF]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
                </div>
                <h3 className="text-lg font-bold text-[#071321] mb-2">Email Us</h3>
                <a href="mailto:info@mavoratechnologies.com" className="text-[15px] text-[#0052FF] font-bold hover:underline">info@mavoratechnologies.com</a>
              </div>

            </div>

            {/* Right Column: Contact Form */}
            <div className="lg:col-span-8 bg-white p-8 lg:p-12 rounded-3xl shadow-[0_10px_40px_-10px_rgba(0,0,0,0.05)] border border-gray-100">
              <div className="mb-8">
                <h2 className="text-2xl font-bold text-[#071321] mb-2">Send Us a Message</h2>
                <p className="text-[14px] text-[#2d7f8d] font-medium">Fill out the form below and our team will get back to you within 24 hours.</p>
              </div>

              <form className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-[13px] font-bold text-[#071321]">Full Name *</label>
                    <input type="text" placeholder="e.g. Amina Mohammed" className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-[#0052FF] focus:border-[#0052FF] outline-none transition-all placeholder:text-gray-400" required />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[13px] font-bold text-[#071321]">Pharmacy / Business Name *</label>
                    <input type="text" placeholder="e.g. CityHealth Chemists" className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-[#0052FF] focus:border-[#0052FF] outline-none transition-all placeholder:text-gray-400" required />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <label className="text-[13px] font-bold text-[#071321]">Email Address *</label>
                    <input type="email" placeholder="info@yourpharmacy.co.ke" className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-[#0052FF] focus:border-[#0052FF] outline-none transition-all placeholder:text-gray-400" required />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[13px] font-bold text-[#071321]">Phone Number *</label>
                    <input type="tel" placeholder="+254 700 000 000" className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-[#0052FF] focus:border-[#0052FF] outline-none transition-all placeholder:text-gray-400" required />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[13px] font-bold text-[#071321]">How can we help you? *</label>
                  <select className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-[#0052FF] focus:border-[#0052FF] outline-none transition-all text-[#071321]" required>
                    <option value="">Schedule a Live Demo / Walkthrough</option>
                    <option value="pricing">Pricing & Subscription Inquiry</option>
                    <option value="hardware">Hardware & Procurement Options</option>
                    <option value="support">Technical Support</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="text-[13px] font-bold text-[#071321]">Message / Details *</label>
                  <textarea rows={5} placeholder="Tell us about your pharmacy branches, setup, and specific requirements..." className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-[#0052FF] focus:border-[#0052FF] outline-none transition-all placeholder:text-gray-400 resize-none" required></textarea>
                </div>

                <button type="button" className="w-full py-4 text-sm font-bold text-white bg-[#0052FF] hover:bg-[#0043ce] rounded-xl shadow-lg shadow-blue-600/25 transition-all">
                  Submit Inquiry
                </button>
              </form>

            </div>
          </div>
        </main>

        <Footer />
      </div>
    </>
  );
}