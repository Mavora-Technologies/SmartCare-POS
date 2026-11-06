'use client';

import { useState } from 'react';
import Link from 'next/link';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

  const handleResetRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!email.includes('@')) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch(`${API_URL}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });

      // Show success state regardless of whether the email exists to prevent email enumeration
      setIsSubmitted(true);
    } catch (error: any) {
      console.error('Password reset request failed:', error);
      setIsSubmitted(true); // Still show success for security
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex bg-white font-sans selection:bg-[#366498] selection:text-white overflow-x-hidden">
      <div className="hidden lg:flex lg:w-1/2 relative bg-[#071321] overflow-hidden flex-col justify-between p-12 lg:p-16">
        <div 
          className="absolute inset-0 bg-cover bg-center opacity-85" 
          style={{ backgroundImage: `url('https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?q=80&w=1400&auto=format&fit=crop')` }}
        ></div>
        <div className="absolute inset-0 bg-gradient-to-t from-[#071321]/95 via-[#071321]/50 to-transparent"></div>

        <div className="relative z-10 flex items-center gap-3">
          <Link href="/" className="flex items-center gap-3.5 group">
            <div className="bg-white rounded-xl shadow-lg border border-white/20 p-1.5 flex items-center justify-center transition-transform group-hover:scale-105">
              <img src="/logo/smartcare-logo.jpg" alt="Logo" className="h-10 w-auto object-contain mix-blend-multiply contrast-125" />
            </div>
            <span className="text-white text-2xl font-black tracking-tight drop-shadow-md">SmartCare-POS</span>
          </Link>
        </div>

        <div className="relative z-10 max-w-xl space-y-4 pb-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#62C02A]/20 border border-[#62C02A]/40 text-[#62C02A] text-xs font-semibold">
            <span>🛡️ Secure Account Recovery</span>
          </div>
          <h2 className="text-4xl lg:text-5xl font-black text-white tracking-tight leading-[1.15] drop-shadow-md">
            Regain access to your workspace securely.
          </h2>
        </div>
      </div>

      <div className="w-full lg:w-1/2 flex items-center justify-center p-8 lg:p-16 bg-white">
        <div className="w-full max-w-md space-y-8">
          
          {!isSubmitted ? (
            <>
              <div className="space-y-1.5 mb-8">
                <Link href="/login" className="inline-flex items-center text-sm font-bold text-gray-400 hover:text-gray-600 transition-colors mb-6">
                  ← Back to Login
                </Link>
                <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">Reset Password</h1>
                <p className="text-sm text-gray-500 font-normal">Enter the email associated with your account to receive a recovery link.</p>
              </div>

              {errorMessage && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-xs font-semibold mb-6">
                  {errorMessage}
                </div>
              )}

              <form onSubmit={handleResetRequest} className="space-y-5">
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">Registered Email Address</label>
                  <div className="relative">
                    <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400 text-sm">✉️</span>
                    <input 
                      type="email" 
                      required 
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full pl-10 pr-4 py-3 bg-[#8BCBF0]/15 border border-[#8BCBF0]/40 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#366498] focus:border-[#366498] outline-none transition-all shadow-sm" 
                      placeholder="admin@smartcare.co.ke"
                    />
                  </div>
                </div>

                <button 
                  type="submit" 
                  disabled={isLoading}
                  className="w-full bg-[#62C02A] hover:bg-[#57ad25] text-white py-3.5 rounded-xl font-bold text-sm shadow-md transition-all disabled:opacity-50 flex items-center justify-center gap-2 mt-2"
                >
                  {isLoading ? 'Sending Instructions...' : 'Send Reset Link →'}
                </button>
              </form>
            </>
          ) : (
            <div className="text-center space-y-6">
              <div className="mx-auto flex items-center justify-center h-20 w-20 rounded-full bg-green-50">
                <span className="text-4xl">✓</span>
              </div>
              <div>
                <h2 className="text-3xl font-extrabold text-gray-900 tracking-tight mb-3">Check your email</h2>
                <p className="text-sm text-gray-500 leading-relaxed">
                  We've sent a secure password reset link to <strong className="text-gray-900">{email}</strong>. 
                  Please check your inbox and spam folder.
                </p>
              </div>
              <Link
                href="/login"
                className="w-full inline-flex items-center justify-center py-3.5 px-4 border border-gray-200 rounded-xl shadow-sm text-sm font-bold text-gray-700 bg-white hover:bg-gray-50 transition-all mt-4"
              >
                Return to Login
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}