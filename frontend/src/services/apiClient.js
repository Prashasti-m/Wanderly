/**
 * Shared API client for the Express/MongoDB backend.
 */
export const API_CONFIG = {
  baseUrl: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1',
};

export async function request(endpoint, options = {}) {
  const root = API_CONFIG.baseUrl;
  const token = localStorage.getItem('wanderly_token');

  const response = await fetch(`${root}${endpoint}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
    ...options,
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({ message: 'Request failed' }));
    const requestError = new Error(err.message || `HTTP ${response.status}`);
    requestError.status = response.status;
    requestError.payload = err;
    if (err && typeof err === 'object') Object.assign(requestError, err);
    throw requestError;
  }
  return response.json();
}
