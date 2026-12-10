/**
 * Modular API Client configured for future integration with:
 * - Node.js / Express.js REST API (MongoDB)
 * - Python FastAPI AI Service (CrewAI multi-agent orchestrator)
 *
 * Currently unused in mock mode; swap service methods to call apiClient when backend is ready.
 */
export const API_CONFIG = {
  baseUrl: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1',
  aiServiceUrl: import.meta.env.VITE_AI_SERVICE_URL || 'http://localhost:8000/ai/v1',
};

export async function request(endpoint, options = {}, useAiService = false) {
  const root = useAiService ? API_CONFIG.aiServiceUrl : API_CONFIG.baseUrl;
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
    throw new Error(err.message || `HTTP ${response.status}`);
  }
  return response.json();
}
