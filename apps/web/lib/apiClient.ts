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