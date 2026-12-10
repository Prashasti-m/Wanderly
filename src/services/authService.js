import { DEFAULT_USER } from '../data/mockData';

const USER_STORAGE_KEY = 'wanderly_user';
const REGISTERED_USERS_KEY = 'wanderly_registered_users';

function readRegisteredUsers() {
  try {
    const raw = localStorage.getItem(REGISTERED_USERS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export const authService = {
  getCurrentUser() {
    try {
      const raw = localStorage.getItem(USER_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  login({ email }) {
    const users = readRegisteredUsers();
    const existing = users.find((u) => u.email.toLowerCase() === email.toLowerCase());
    const user = existing || {
      ...DEFAULT_USER,
      id: `user-${email.split('@')[0].toLowerCase().replace(/[^a-z0-9]/g, '') || 'guest'}`,
      name: email.toLowerCase() === DEFAULT_USER.email ? DEFAULT_USER.name : email.split('@')[0],
      email,
    };
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    return user;
  },

  signUp({ name, email }) {
    const user = {
      id: `user-${Date.now()}`,
      name: name.trim(),
      email: email.trim().toLowerCase(),
      avatarColor: '#087E83',
      homeCity: 'New York, NY',
    };
    const users = readRegisteredUsers();
    const updated = [user, ...users.filter((u) => u.email !== user.email)];
    localStorage.setItem(REGISTERED_USERS_KEY, JSON.stringify(updated));
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
    return user;
  },

  loginWithDemo() {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(DEFAULT_USER));
    return DEFAULT_USER;
  },

  logout() {
    localStorage.removeItem(USER_STORAGE_KEY);
  },
};
