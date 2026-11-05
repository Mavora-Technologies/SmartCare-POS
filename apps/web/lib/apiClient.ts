export const apiClient = async (endpoint: string, options: RequestInit = {}) => {
  const tenantId = typeof window !== 'undefined' ? localStorage.getItem('tenantId') || '1' : '1';
  
  // Retrieve the stored JWT token (supporting both 'token' and 'smartcare_token' keys)
  const token = typeof window !== 'undefined' 
    ? localStorage.getItem('token') || localStorage.getItem('smartcare_token') 
    : null;

  const defaultHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-tenant-id': tenantId,
    ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
  };

  const baseURL = 'https://smartcare-flame-seven.vercel.app';

  const response = await fetch(`${baseURL}${endpoint}`, {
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