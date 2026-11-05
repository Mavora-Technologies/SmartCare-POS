'use client';

import { useEffect } from 'react';

export default function FetchInterceptor() {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const originalFetch = window.fetch;

    window.fetch = async (...args) => {
      let [resource, config] = args;
      
      // Only intercept requests going to our backend API
      const urlString = typeof resource === 'string' ? resource : (resource instanceof Request ? resource.url : '');
      
      if (urlString.includes('/api/') || urlString.includes('smartcare-flame-seven.vercel.app')) {
        const token = localStorage.getItem('token') || localStorage.getItem('smartcare_token');
        const tenantId = localStorage.getItem('tenantId') || '1';

        config = config || {};
        const newHeaders = new Headers(config.headers || {});
        
        if (token && !newHeaders.has('Authorization')) {
          newHeaders.set('Authorization', `Bearer ${token}`);
        }
        if (!newHeaders.has('x-tenant-id')) {
          newHeaders.set('x-tenant-id', tenantId);
        }

        config.headers = newHeaders;
      }
      
      return originalFetch(resource, config);
    };
  }, []);

  return null;
}