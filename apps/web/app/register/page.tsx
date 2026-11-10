'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Eye, EyeOff } from 'lucide-react';

export default function RegisterPage() {
  const router = useRouter();
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    businessName: '',
    email: '',
    password: '',
    confirmPassword: ''
  });
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!formData.email.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }

    if (formData.password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    
    try {
      const response = await fetch(`${API_URL}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName: formData.firstName,
          lastName: formData.lastName,
          businessName: formData.businessName,
          email: formData.email,
          password: formData.password
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Registration failed');
      }

      setSuccess(true);
      setTimeout(() => {
        router.push('/login');
      }, 2000);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex bg-white font-sans selection:bg-[#366498] selection:text-white overflow-x-hidden">
      <div className="hidden lg:flex lg:w-1/2 relative bg-[#071321] overflow-hidden flex-col justify-between p-12 lg:p-16">
        <div 
          className="absolute inset-0 bg-cover bg-center opacity-85" 
          style={{ backgroundImage: `url('https://images.unsplash.com/photo-1587854692152-cbe660dbde88?q=80&w=1400&auto=format&fit=crop')` }}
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
            <span>🚀 Join the Platform</span>
          </div>
          <h2 className="text-4xl lg:text-5xl font-black text-white tracking-tight leading-[1.15] drop-shadow-md">
            Start managing your pharmacy intelligently.
          </h2>
        </div>
      </div>

      <div className="w-full lg:w-1/2 flex items-center justify-center p-8 lg:p-16 bg-white">
        <div className="w-full max-w-md space-y-8">
          <div className="space-y-1.5">
            <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">Create an Account</h1>
            <p className="text-sm text-gray-500 font-normal">Register to access your enterprise workspace.</p>
          </div>

          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-xs font-semibold">
              {error}
            </div>
          )}
          
          {success && (
            <div className="bg-green-50 border border-green-200 text-green-700 px-4 py-3 rounded-xl text-xs font-semibold">
              Account created successfully! Redirecting to login...
            </div>
          )}

          <form onSubmit={handleRegister} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">First Name</label>
                <input 
                  type="text" name="firstName" required value={formData.firstName} onChange={handleChange}
                  className="w-full px-4 py-3 bg-[#8BCBF0]/15 border border-[#8BCBF0]/40 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#366498] focus:border-[#366498] outline-none transition-all shadow-sm" 
                  placeholder="Femy"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">Last Name</label>
                <input 
                  type="text" name="lastName" required value={formData.lastName} onChange={handleChange}
                  className="w-full px-4 py-3 bg-[#8BCBF0]/15 border border-[#8BCBF0]/40 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#366498] focus:border-[#366498] outline-none transition-all shadow-sm" 
                  placeholder="Hugo"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1.5">Business / Pharmacy Name</label>
              <input 
                type="text" name="businessName" required value={formData.businessName} onChange={handleChange}
                className="w-full px-4 py-3 bg-[#8BCBF0]/15 border border-[#8BCBF0]/40 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#366498] focus:border-[#366498] outline-none transition-all shadow-sm" 
                placeholder="Hugo Mart Pharmacy"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1.5">Email address</label>
              <input 
                type="email" name="email" required value={formData.email} onChange={handleChange}
                className="w-full px-4 py-3 bg-[#8BCBF0]/15 border border-[#8BCBF0]/40 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#366498] focus:border-[#366498] outline-none transition-all shadow-sm" 
                placeholder="admin@smartcare.co.ke"
              />
            </div>

            <div className="relative">
              <label className="block text-xs font-bold text-gray-700 mb-1.5">Password</label>
              <input 
                type={showPassword ? "text" : "password"} 
                name="password" required value={formData.password} onChange={handleChange}
                className="w-full pl-4 pr-12 py-3 bg-[#8BCBF0]/15 border border-[#8BCBF0]/40 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#366498] focus:border-[#366498] outline-none transition-all shadow-sm tracking-widest" 
                placeholder="••••••••••••"
              />
              <button 
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-4 top-[28px] text-gray-500 hover:text-gray-700"
              >
                {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>

            <div className="relative">
              <label className="block text-xs font-bold text-gray-700 mb-1.5">Confirm Password</label>
              <input 
                type={showConfirmPassword ? "text" : "password"} 
                name="confirmPassword" required value={formData.confirmPassword} onChange={handleChange}
                className="w-full pl-4 pr-12 py-3 bg-[#8BCBF0]/15 border border-[#8BCBF0]/40 rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-2 focus:ring-[#366498] focus:border-[#366498] outline-none transition-all shadow-sm tracking-widest" 
                placeholder="••••••••••••"
              />
              <button 
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute right-4 top-[28px] text-gray-500 hover:text-gray-700"
              >
                {showConfirmPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
              </button>
            </div>

            <button 
              type="submit" 
              disabled={loading || success}
              className="w-full bg-[#366498] hover:bg-[#2a4d75] text-white py-3.5 rounded-xl font-bold text-sm shadow-md transition-all disabled:opacity-50 mt-2 flex justify-center items-center gap-2"
            >
              {loading ? (
                <>
                  <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Creating Account...
                </>
              ) : (
                'Register Account →'
              )}
            </button>
          </form>

          <div className="text-center mt-6 text-sm text-gray-600 font-medium">
            Already have an account?{' '}
            <Link href="/login" className="text-[#62C02A] font-bold hover:underline transition-colors">
              Sign in here
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}