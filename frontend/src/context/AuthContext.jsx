import React, { createContext, useContext, useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { authService } from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => authService.getCurrentUser());
  const [isLoading, setIsLoading] = useState(() => Boolean(authService.getToken()));
  const [pendingRedirect, setPendingRedirect] = useState(null);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    let isMounted = true;
    const token = authService.getToken();

    if (!token) {
      authService.logout();
      setUser(null);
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

  useEffect(() => {
    if (pendingRedirect && location.pathname === pendingRedirect) {
      setPendingRedirect(null);
    }
  }, [location.pathname, pendingRedirect]);

  const login = async (credentials) => {
    setPendingRedirect(null);
    const loggedUser = await authService.login(credentials);
    setUser(loggedUser);
    return loggedUser;
  };

  const signUp = async (payload) => {
    setPendingRedirect(null);
    const newUser = await authService.signUp(payload);
    setUser(newUser);
    return newUser;
  };

  const loginWithGoogle = async (credential) => {
    setPendingRedirect(null);
    const googleUser = await authService.loginWithGoogle(credential);
    setUser(googleUser);
    return googleUser;
  };

  const logout = (redirectTo = '/') => {
    authService.logout();
    setPendingRedirect(redirectTo || null);
    setUser(null);
    if (redirectTo) {
      navigate(redirectTo, { replace: true });
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        isLoading,
        pendingRedirect,
        login,
        signUp,
        loginWithGoogle,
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
