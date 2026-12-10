import React, { createContext, useContext, useState } from 'react';
import { authService } from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => authService.getCurrentUser());

  const login = (credentials) => {
    const loggedUser = authService.login(credentials);
    setUser(loggedUser);
    return loggedUser;
  };

  const signUp = (payload) => {
    const newUser = authService.signUp(payload);
    setUser(newUser);
    return newUser;
  };

  const loginWithDemo = () => {
    const demoUser = authService.loginWithDemo();
    setUser(demoUser);
    return demoUser;
  };

  const logout = () => {
    authService.logout();
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        login,
        signUp,
        loginWithDemo,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
