import { request } from './apiClient';

const USER_STORAGE_KEY = 'wanderly_user';
const TOKEN_STORAGE_KEY = 'wanderly_token';

function persistSession(token, user) {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  }
  if (user) {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
  }
}

function clearSession() {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  localStorage.removeItem(USER_STORAGE_KEY);
}

export const authService = {
  getToken() {
    try {
      return localStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  },

  getCurrentUser() {
    try {
      const token = this.getToken();
      if (!token) return null;
      const raw = localStorage.getItem(USER_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  async login({ email, password }) {
    const data = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    persistSession(data.token, data.user);
    return data.user;
  },

  async signUp({ name, email, password }) {
    const data = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    });
    persistSession(data.token, data.user);
    return data.user;
  },

  async loginWithGoogle(credential) {
    const data = await request('/auth/google', {
      method: 'POST',
      body: JSON.stringify({ credential }),
    });
    persistSession(data.token, data.user);
    return data.user;
  },

  async getMe() {
    const data = await request('/auth/me');
    if (data?.user) {
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data.user));
      return data.user;
    }
    return null;
  },

  logout() {
    clearSession();
  },
};
