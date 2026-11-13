'use client';

import { useState, useEffect, useRef } from 'react';
import { 
  Building2, 
  ShieldCheck, 
  Mail, 
  Phone, 
  Globe, 
  DollarSign, 
  Clock, 
  UploadCloud, 
  Store, 
  Save, 
  Lock, 
  Bell, 
  CreditCard,
  ExternalLink
} from 'lucide-react';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://smartcare-flame-seven.vercel.app';

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState('general');
  const [loading, setLoading] = useState(false);
  const [fetching, setFetching] = useState(true);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Logo Upload State & Ref
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);

  // Dynamic Business & Profile State
  const [formData, setFormData] = useState({
    tradingName: '',
    legalName: '',
    slug: '',
    kraPin: '',
    email: '',
    phone: '',
    currency: 'KES - Kenyan Shilling (KES)',
    timezone: 'Africa/Nairobi (EAT - UTC+3)',
    logoUrl: '',
    branchName: 'Main Branch'
  });

  const [passwordData, setPasswordData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  const [notifications, setNotifications] = useState({
    emailAlerts: true,
    smsAlerts: false,
    lowStock: true,
    dailyReport: true,
  });

  // Fetch real profile and business information on load
  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const token = localStorage.getItem('smartcare_token') || localStorage.getItem('token');
        const tenantId = localStorage.getItem('tenantId') || '1';
        
        const res = await fetch(`${API_URL}/api/settings`, {
          headers: {
            'Authorization': `Bearer ${token}`,
            'x-tenant-id': tenantId
          }
        });

        if (res.ok) {
          const tenantData = await res.json();
          
          setFormData(prev => ({
            ...prev,
            tradingName: tenantData.tradingName || '',
            legalName: tenantData.legalName || `${tenantData.tradingName || ''} Limited`,
            slug: (tenantData.tradingName || '').toLowerCase().replace(/[^a-z0-9]/g, '-'),
            kraPin: tenantData.kraPin || '',
            email: tenantData.email || '',
            phone: tenantData.phone || '',
            branchName: tenantData.branchName || 'Main Branch'
          }));
        }
      } catch (err) {
        console.error('Failed to load corporate entity data:', err);
      } finally {
        setFetching(false);
      }
    };

    fetchSettings();
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPasswordData({ ...passwordData, [e.target.name]: e.target.value });
  };

  // Handle Logo File Selection
  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      // Generate a local preview URL
      const objectUrl = URL.createObjectURL(file);
      setLogoPreview(objectUrl);
      
      // Note: For a full production implementation, you would upload `file` to AWS S3/Cloudinary 
      // here and set formData.logoUrl to the returned remote URL.
    }
  };

  const handleSaveGeneral = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);

    try {
      const token = localStorage.getItem('smartcare_token') || localStorage.getItem('token');
      const tenantId = localStorage.getItem('tenantId') || '1';

      // Post to the exact update settings handler we secured
      const res = await fetch(`${API_URL}/api/settings`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'x-tenant-id': tenantId
        },
        body: JSON.stringify({
          pharmacyName: formData.tradingName, // Maps to tradingName in backend
          kraPin: formData.kraPin,
          email: formData.email,
          phone: formData.phone,
          logoUrl: logoPreview || formData.logoUrl // Assuming backend eventually handles logo
        }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to update corporate entity profile');
      }

      setMessage({ type: 'success', text: 'Corporate entity profile updated successfully!' });
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Something went wrong.' });
    } finally {
      setLoading(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      setMessage({ type: 'error', text: 'New passwords do not match.' });
      return;
    }

    setLoading(true);
    setMessage(null);

    try {
      const token = localStorage.getItem('smartcare_token') || localStorage.getItem('token');
      const res = await fetch(`${API_URL}/api/auth/update-password`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          currentPassword: passwordData.currentPassword,
          newPassword: passwordData.newPassword,
        }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Failed to update password');
      }

      setMessage({ type: 'success', text: 'Security credentials updated successfully!' });
      setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err: any) {
      setMessage({ type: 'error', text: err.message || 'Failed to update password.' });
    } finally {
      setLoading(false);
    }
  };

  if (fetching) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center">
        <div className="w-12 h-12 border-4 border-[#0052ff] border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  return (
    <div className="w-full space-y-6 pb-12 font-sans">
      
      {/* Top Header matching screenshot */}
      <div className="bg-white p-6 sm:p-8 rounded-2xl shadow-sm border border-gray-100 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-gray-400 mb-1">
            <span>Settings</span>
            <span>/</span>
            <span className="text-[#0a2540]">Corporate Entity</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#0a2540] tracking-tight">
            Business Profile & Entity Identity
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Configure legal trading identity, KRA fiscal PIN compliance, regional billing currency, and storefront branding.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="px-3 py-1 bg-blue-50 text-[#0052ff] text-xs font-extrabold rounded-full border border-blue-100 uppercase tracking-wider">
            Plan: STARTER
          </span>
          <span className="px-3 py-1 bg-emerald-50 text-emerald-700 text-xs font-extrabold rounded-full border border-emerald-100 uppercase tracking-wider">
            ACTIVE
          </span>
        </div>
      </div>

      {message && (
        <div className={`p-4 rounded-xl text-sm font-bold ${message.type === 'success' ? 'bg-green-50 text-green-700 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
          {message.text}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex gap-2 border-b border-gray-200 pb-px overflow-x-auto">
        {[
          { id: 'general', name: 'Corporate Entity', icon: Building2 },
          { id: 'security', name: 'Security & Access', icon: Lock },
          { id: 'notifications', name: 'Alert Preferences', icon: Bell },
          { id: 'billing', name: 'Billing & Plan', icon: CreditCard },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => { setActiveTab(tab.id); setMessage(null); }}
              className={`flex items-center gap-2 px-5 py-3 rounded-t-xl text-sm font-bold transition-all whitespace-nowrap border-b-2 ${
                activeTab === tab.id
                  ? 'bg-white text-[#0052ff] border-[#0052ff] shadow-sm'
                  : 'text-gray-500 border-transparent hover:text-gray-800 hover:bg-gray-50'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.name}</span>
            </button>
          );
        })}
      </div>

      {/* GENERAL TAB CONTENT */}
      {activeTab === 'general' && (
        <form onSubmit={handleSaveGeneral} className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          
          {/* Left 2 Columns: Details */}
          <div className="lg:col-span-2 space-y-6">
            
            {/* Card 1: Trading & Legal Entity Details */}
            <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-sm border border-gray-100 space-y-5">
              <div className="flex items-center gap-3 border-b border-gray-100 pb-4">
                <div className="p-2 bg-blue-50 text-[#0052ff] rounded-xl">
                  <Building2 className="w-5 h-5" />
                </div>
                <h3 className="text-base font-extrabold text-[#0a2540]">Trading & Legal Entity Details</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-extrabold text-gray-700 mb-2">
                    Trading Name (Displays on POS & Bills) <span className="text-red-500">*</span>
                  </label>
                  <input 
                    type="text" 
                    name="tradingName"
                    value={formData.tradingName}
                    onChange={handleChange}
                    required
                    className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-gray-900 focus:ring-2 focus:ring-[#0052ff] focus:border-[#0052ff] outline-none transition-all shadow-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-gray-700 mb-2">Registered Legal Corporate Name</label>
                  <input 
                    type="text" 
                    name="legalName"
                    value={formData.legalName}
                    onChange={handleChange}
                    className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-gray-900 focus:ring-2 focus:ring-[#0052ff] focus:border-[#0052ff] outline-none transition-all shadow-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-extrabold text-gray-700 mb-2">Business Web Slug / URL Identifier</label>
                  <div className="flex rounded-xl shadow-sm border border-gray-200 overflow-hidden bg-white">
                    <span className="inline-flex items-center px-3 bg-gray-50 text-gray-400 text-xs font-bold border-r border-gray-200">
                      smartcare.app/
                    </span>
                    <input 
                      type="text" 
                      name="slug"
                      value={formData.slug}
                      onChange={handleChange}
                      className="flex-1 px-3 py-3 text-sm font-semibold text-gray-900 outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-gray-700 mb-2">KRA Tax PIN (TIMS/eTIMS Compliance)</label>
                  <input 
                    type="text" 
                    name="kraPin"
                    value={formData.kraPin}
                    onChange={handleChange}
                    className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-gray-900 focus:ring-2 focus:ring-[#0052ff] focus:border-[#0052ff] outline-none transition-all shadow-sm uppercase font-mono"
                  />
                  <p className="text-[11px] text-gray-400 mt-1">Used for electronic fiscal tax invoices (bhfld / VSCU).</p>
                </div>
              </div>
            </div>

            {/* Card 2: Official Communications & Contact */}
            <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-sm border border-gray-100 space-y-5">
              <div className="flex items-center gap-3 border-b border-gray-100 pb-4">
                <div className="p-2 bg-blue-50 text-[#0052ff] rounded-xl">
                  <Mail className="w-5 h-5" />
                </div>
                <h3 className="text-base font-extrabold text-[#0a2540]">Official Communications & Contact</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-extrabold text-gray-700 mb-2">Primary Corporate Email</label>
                  <input 
                    type="email" 
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-gray-900 focus:ring-2 focus:ring-[#0052ff] focus:border-[#0052ff] outline-none transition-all shadow-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-gray-700 mb-2">Headquarters Phone Contact</label>
                  <input 
                    type="text" 
                    name="phone"
                    value={formData.phone}
                    onChange={handleChange}
                    className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-gray-900 focus:ring-2 focus:ring-[#0052ff] focus:border-[#0052ff] outline-none transition-all shadow-sm"
                  />
                </div>
              </div>
            </div>

            {/* Card 3: Fiscal Currency & Regional Settings */}
            <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-sm border border-gray-100 space-y-5">
              <div className="flex items-center gap-3 border-b border-gray-100 pb-4">
                <div className="p-2 bg-blue-50 text-[#0052ff] rounded-xl">
                  <DollarSign className="w-5 h-5" />
                </div>
                <h3 className="text-base font-extrabold text-[#0a2540]">Fiscal Currency & Regional Settings</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-extrabold text-gray-700 mb-2">Base Ledger Currency *</label>
                  <select 
                    name="currency"
                    value={formData.currency}
                    onChange={handleChange}
                    className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-gray-900 focus:ring-2 focus:ring-[#0052ff] focus:border-[#0052ff] outline-none transition-all shadow-sm"
                  >
                    <option value="KES - Kenyan Shilling (KES)">KES - Kenyan Shilling (KES)</option>
                    <option value="USD - US Dollar (USD)">USD - US Dollar (USD)</option>
                    <option value="EUR - Euro (EUR)">EUR - Euro (EUR)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-gray-700 mb-2">Operating Timezone *</label>
                  <select 
                    name="timezone"
                    value={formData.timezone}
                    onChange={handleChange}
                    className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-gray-900 focus:ring-2 focus:ring-[#0052ff] focus:border-[#0052ff] outline-none transition-all shadow-sm"
                  >
                    <option value="Africa/Nairobi (EAT - UTC+3)">Africa/Nairobi (EAT - UTC+3)</option>
                    <option value="UTC (GMT)">UTC (GMT)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Save Button Bar */}
            <div className="flex justify-end pt-2">
              <button 
                type="submit" 
                disabled={loading}
                className="flex items-center gap-2 bg-[#0052ff] hover:bg-blue-700 text-white px-8 py-3.5 rounded-xl font-bold text-sm shadow-md transition-all disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {loading ? 'Saving Corporate Entity...' : 'Save Corporate Entity'}
              </button>
            </div>

          </div>

          {/* Right 1 Column: Brand Assets & Branch Nodes */}
          <div className="space-y-6">
            
            {/* Corporate Brand Asset Card */}
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 space-y-4">
              <h3 className="text-sm font-extrabold text-[#0a2540]">Corporate Brand Asset</h3>
              
              {/* Clickable file upload container */}
              <div 
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-gray-200 rounded-2xl p-6 text-center hover:bg-gray-50 transition-colors cursor-pointer group relative overflow-hidden flex flex-col items-center justify-center min-h-[140px]"
              >
                <input 
                  type="file" 
                  ref={fileInputRef} 
                  onChange={handleLogoChange} 
                  accept="image/png, image/jpeg, image/svg+xml" 
                  className="hidden" 
                />
                
                {logoPreview ? (
                  <>
                    <img src={logoPreview} alt="Corporate Logo Preview" className="h-16 w-auto object-contain mb-3" />
                    <p className="text-xs font-bold text-[#0052ff] group-hover:underline">Change Logo</p>
                  </>
                ) : (
                  <>
                    <div className="w-10 h-10 bg-blue-50 text-[#0052ff] rounded-full flex items-center justify-center mx-auto mb-3 group-hover:scale-110 transition-transform">
                      <UploadCloud className="w-5 h-5" />
                    </div>
                    <p className="text-xs font-bold text-gray-800">No Logo Configured</p>
                    <p className="text-[10px] text-gray-400 mt-1">Click to upload PNG, SVG or JPEG</p>
                  </>
                )}
              </div>

              <div>
                <label className="block text-xs font-extrabold text-gray-700 mb-1.5">Hosted Logo URL</label>
                <input 
                  type="url" 
                  name="logoUrl"
                  value={formData.logoUrl}
                  onChange={handleChange}
                  placeholder="https://example.com/logo.png"
                  className="w-full px-3 py-2.5 bg-white border border-gray-200 rounded-xl text-xs font-medium text-gray-900 outline-none focus:ring-1 focus:ring-[#0052ff]"
                />
              </div>
            </div>

            {/* Active Branch Nodes Card */}
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Store className="w-4 h-4 text-[#0052ff]" />
                  <h3 className="text-sm font-extrabold text-[#0a2540]">Active Branch Nodes</h3>
                </div>
                <a href="/dashboard/settings/branches" className="text-xs font-bold text-[#0052ff] hover:underline flex items-center gap-1">
                  Manage <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/50 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-[#0a2540]">{formData.branchName}</span>
                  <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 text-[10px] font-black rounded uppercase">ACTIVE</span>
                </div>
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">MAIN</p>
              </div>
            </div>

          </div>

        </form>
      )}

      {/* SECURITY TAB CONTENT */}
      {activeTab === 'security' && (
        <form onSubmit={handleUpdatePassword} className="bg-white rounded-2xl p-6 sm:p-8 shadow-sm border border-gray-100 max-w-3xl space-y-6">
          <div className="flex items-center gap-3 border-b border-gray-100 pb-4">
            <div className="p-2 bg-blue-50 text-[#0052ff] rounded-xl">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#0a2540]">Change Password & Credentials</h3>
              <p className="text-xs text-gray-500">Secure your administrator session with a robust password.</p>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-extrabold text-gray-700 mb-2">Current Password</label>
              <input 
                type="password" 
                name="currentPassword"
                value={passwordData.currentPassword}
                onChange={handlePasswordChange}
                required
                placeholder="••••••••"
                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0052ff] focus:border-[#0052ff]"
              />
            </div>
            <div>
              <label className="block text-xs font-extrabold text-gray-700 mb-2">New Password (Min 8 characters)</label>
              <input 
                type="password" 
                name="newPassword"
                value={passwordData.newPassword}
                onChange={handlePasswordChange}
                required
                placeholder="Enter new strong password"
                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0052ff] focus:border-[#0052ff]"
              />
            </div>
            <div>
              <label className="block text-xs font-extrabold text-gray-700 mb-2">Confirm New Password</label>
              <input 
                type="password" 
                name="confirmPassword"
                value={passwordData.confirmPassword}
                onChange={handlePasswordChange}
                required
                placeholder="Repeat new password"
                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-gray-900 outline-none focus:ring-2 focus:ring-[#0052ff] focus:border-[#0052ff]"
              />
            </div>
          </div>

          <div className="flex justify-end pt-4 border-t border-gray-100">
            <button 
              type="submit" 
              disabled={loading}
              className="bg-[#0052ff] hover:bg-blue-700 text-white px-6 py-3 rounded-xl font-bold text-sm shadow-md transition-all disabled:opacity-50"
            >
              {loading ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </form>
      )}

      {/* NOTIFICATIONS TAB CONTENT */}
      {activeTab === 'notifications' && (
        <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-sm border border-gray-100 max-w-4xl space-y-6">
          <div className="flex items-center gap-3 border-b border-gray-100 pb-4">
            <div className="p-2 bg-blue-50 text-[#0052ff] rounded-xl">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#0a2540]">Alert & Notification Preferences</h3>
              <p className="text-xs text-gray-500">Configure how and when you receive inventory and business reports.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {Object.entries({
              emailAlerts: { label: 'Email Notifications', desc: 'Receive system alerts directly in your inbox.' },
              smsAlerts: { label: 'SMS Alerts', desc: 'Get critical alerts via SMS (charges apply).' },
              lowStock: { label: 'Low Stock Warnings', desc: 'Trigger alerts when inventory falls below minimum threshold.' },
              dailyReport: { label: 'Daily End-of-Day Report', desc: 'Automated sales and shift summaries sent at midnight.' }
            }).map(([key, info]) => (
              <div key={key} className="flex items-center justify-between p-5 bg-gray-50 rounded-2xl border border-gray-100">
                <div className="pr-4">
                  <h4 className="text-sm font-extrabold text-[#0a2540]">{info.label}</h4>
                  <p className="text-xs text-gray-500 mt-1">{info.desc}</p>
                </div>
                <button 
                  type="button"
                  onClick={() => setNotifications(prev => ({ ...prev, [key]: !prev[key as keyof typeof prev] }))}
                  className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                    notifications[key as keyof typeof notifications] ? 'bg-[#0052ff]' : 'bg-gray-300'
                  }`}
                >
                  <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                    notifications[key as keyof typeof notifications] ? 'translate-x-5' : 'translate-x-0'
                  }`} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* BILLING TAB CONTENT */}
      {activeTab === 'billing' && (
        <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-sm border border-gray-100 max-w-4xl space-y-6">
          <div className="flex items-center gap-3 border-b border-gray-100 pb-4">
            <div className="p-2 bg-blue-50 text-[#0052ff] rounded-xl">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-[#0a2540]">Subscription & Billing</h3>
              <p className="text-xs text-gray-500">Manage your active tier and payment integration.</p>
            </div>
          </div>

          <div className="p-8 bg-gradient-to-br from-blue-50 to-indigo-50/50 rounded-2xl border border-blue-100 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
            <div>
              <span className="px-3 py-1 bg-[#0052ff] text-white text-xs font-black rounded-full uppercase tracking-wider">
                Enterprise Tier
              </span>
              <h3 className="text-3xl font-black text-[#0a2540] mt-3">
                KES 15,000 <span className="text-sm font-bold text-gray-500">/ month</span>
              </h3>
              <p className="text-xs font-semibold text-gray-600 mt-1">Active Enterprise Workspace Subscription</p>
            </div>
            <button className="bg-white text-[#0052ff] border border-blue-200 hover:bg-blue-50 px-6 py-3 rounded-xl font-bold text-sm shadow-sm transition-all whitespace-nowrap">
              Manage Billing via M-Pesa
            </button>
          </div>
        </div>
      )}

    </div>
  );
}