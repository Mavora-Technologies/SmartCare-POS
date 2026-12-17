const RAW_API_URL =
  process.env.NEXT_PUBLIC_API_URL || 'https://smart-care-pos.vercel.app';

const BASE_URL = RAW_API_URL.replace(/\/+$/, '');

export const apiClient = async (endpoint: string, options: RequestInit = {}) => {
  // Retrieve the stored JWT token (supporting both 'token' and 'smartcare_token' keys)
  const token = typeof window !== 'undefined' 
    ? localStorage.getItem('token') || localStorage.getItem('smartcare_token') 
    : null;

  // SECURITY: Do not send browser-supplied tenantId headers. 
  // The backend extracts and validates the true tenantId securely from the verified JWT Bearer token.
  const defaultHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
  };

  const normalizedPath = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const targetUrl =
    BASE_URL.endsWith('/api') && normalizedPath.startsWith('/api/')
      ? `${BASE_URL}${normalizedPath.slice(4)}`
      : `${BASE_URL}${normalizedPath}`;

  const response = await fetch(targetUrl, {
    ...options,
    headers: {
      ...defaultHeaders,
      ...options.headers,
    },
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(errorData.error || 'An error occurred during the API request');
  }

  if (response.status === 204) return null;
  
  return response.json();
};

const API_URL = BASE_URL.endsWith('/api') ? BASE_URL : `${BASE_URL}/api`;

// Pass tenantId via headers to maintain architectural isolation
export const fetchMedicines = async (search?: string, tenantId: string = "1") => {
  const queryParams = new URLSearchParams();
  if (search) queryParams.append('search', search);

  const res = await fetch(`${API_URL}/medicines?${queryParams.toString()}`, {
    headers: { 'x-tenant-id': tenantId }
  });
  
  if (!res.ok) throw new Error('Failed to fetch medicines');
  return res.json();
};
