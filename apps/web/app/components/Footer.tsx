'use client';

export default function Footer() {
  return (
    <footer className="w-full px-6 lg:px-16 py-10 border-t border-[#366498]/30 bg-[#366498] text-white text-xs sm:text-sm">
      <div className="w-full flex flex-col md:flex-row justify-between items-center gap-6 mb-8">
        <div className="flex items-center gap-3.5">
          <div className="flex-shrink-0 bg-white rounded-xl shadow border border-white/40 p-1 flex items-center justify-center">
            <img 
              src="/logo/smartcare-logo.jpg" 
              alt="SmartCare POS Logo" 
              className="h-10 w-auto object-contain"
            />
          </div>
          <span className="text-xl font-bold text-white tracking-tight">SmartCare-POS</span>
        </div>

        {/* Social Media Handles */}
        <div className="flex items-center gap-4 text-white">
          <span className="text-xs font-semibold uppercase tracking-wider text-white/80">Connect with us:</span>
          <div className="flex items-center gap-3">
            <a 
              href="https://linkedin.com/company/mavora-technologies" 
              target="_blank" 
              rel="noopener noreferrer" 
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors text-sm font-bold"
              title="LinkedIn"
            >
              in
            </a>
            <a 
              href="https://facebook.com/mavoratechnologies" 
              target="_blank" 
              rel="noopener noreferrer" 
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors text-sm font-bold"
              title="Facebook"
            >
              fb
            </a>
            <a 
              href="https://tiktok.com/@mavoratechnologies" 
              target="_blank" 
              rel="noopener noreferrer" 
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors text-sm font-bold"
              title="TikTok"
            >
              tt
            </a>
            <a 
              href="https://instagram.com/mavoratechnologies" 
              target="_blank" 
              rel="noopener noreferrer" 
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors text-sm font-bold"
              title="Instagram"
            >
              ig
            </a>
          </div>
        </div>
      </div>

      <div className="w-full pt-6 border-t border-white/20 flex flex-col sm:flex-row justify-between items-center gap-4 text-center sm:text-left">
        <p className="text-white/90">
          &copy; 2026 Developed and maintained by <span className="text-[#8BCBF0] font-bold">Mavora Technologies</span>. All rights reserved.
        </p>
      </div>
    </footer>
  );
}