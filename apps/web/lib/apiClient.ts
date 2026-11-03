export const apiClient = async (endpoint: string, options: RequestInit = {}) => {
  // Retrieve the dynamic tenant ID set during login, fallback to '1' for safety
  const tenantId = typeof window !== 'undefined' ? localStorage.getItem('tenantId') || '1' : '1';
  
  const defaultHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-tenant-id': tenantId,
  };

  // Dynamically use the Cloudflare environment variable, falling back to localhost for local dev
  const baseURL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000';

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

  // Handle empty responses (like 204 No Content)
  if (response.status === 204) return null;
  
  return response.json();
};