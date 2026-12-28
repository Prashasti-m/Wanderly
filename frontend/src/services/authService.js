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

  async signUp({ name, email, password, confirmPassword }) {
    const data = await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password, confirmPassword }),
    });
    if (data.token && data.user) {
      persistSession(data.token, data.user);
    }
    return data;
  },

  async verifyEmail(token) {
    const data = await request('/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
    if (data.token && data.user) {
      persistSession(data.token, data.user);
    }
    return data;
  },

  async resendVerification(email) {
    return request('/auth/resend-verification', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  async forgotPassword(email) {
    return request('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  },

  async resetPassword({ token, password, confirmPassword }) {
    return request('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, password, confirmPassword }),
    });
  },

  async changePassword({ currentPassword, newPassword, confirmNewPassword }) {
    const data = await request('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword, confirmNewPassword }),
    });
    if (data.token && data.user) {
      persistSession(data.token, data.user);
    }
    return data;
  },

  async updateProfile(profile) {
    const data = await request('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(profile),
    });
    if (data?.user) {
      persistSession(this.getToken(), data.user);
    }
    return data;
  },

  async requestEmailChange(email) {
    const data = await request('/auth/email-change', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
    if (data?.user) {
      persistSession(this.getToken(), data.user);
    }
    return data;
  },

  async verifyEmailChange(token) {
    const data = await request('/auth/verify-email-change', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
    if (data?.stage === 'updated' && this.getToken()) {
      const currentUser = this.getCurrentUser();
      if (currentUser?.pendingEmail) {
        persistSession(this.getToken(), {
          ...currentUser,
          email: currentUser.pendingEmail,
          pendingEmail: '',
          emailChangeStage: '',
        });
      }
    }
    return data;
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
