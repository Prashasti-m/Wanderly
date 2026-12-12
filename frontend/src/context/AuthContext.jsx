import React, { createContext, useContext, useState, useEffect } from 'react';
import { authService } from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => authService.getCurrentUser());
  const [isLoading, setIsLoading] = useState(() => Boolean(authService.getToken()));

  useEffect(() => {
    let isMounted = true;
    const token = authService.getToken();

    if (!token) {
      setIsLoading(false);
      return undefined;
    }

    authService
      .getMe()
      .then((verifiedUser) => {
        if (isMounted) {
          setUser(verifiedUser);
        }
      })
      .catch(() => {
        if (isMounted) {
          authService.logout();
          setUser(null);
        }
      })
      .finally(() => {
        if (isMounted) {
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const login = async (credentials) => {
    const loggedUser = await authService.login(credentials);
    setUser(loggedUser);
    return loggedUser;
  };

  const signUp = async (payload) => {
    const newUser = await authService.signUp(payload);
    setUser(newUser);
    return newUser;
  };

  const loginWithDemo = () => {
    const demoUser = authService.loginWithDemo();
    setUser(demoUser);
    setIsLoading(false);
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
        isLoading,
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
