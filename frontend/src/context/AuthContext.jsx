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
    const result = await authService.signUp(payload);
    if (result?.token && result?.user) {
      setUser(result.user);
    }
    return result;
  };

  const verifyEmail = async (token) => {
    setPendingRedirect(null);
    const result = await authService.verifyEmail(token);
    if (result?.token && result?.user) {
      setUser(result.user);
    }
    return result;
  };

  const changePassword = async (payload) => {
    const result = await authService.changePassword(payload);
    if (result?.user) {
      setUser(result.user);
    }
    return result;
  };

  const updateProfile = async (payload) => {
    const result = await authService.updateProfile(payload);
    if (result?.user) {
      setUser(result.user);
    }
    return result;
  };

  const requestEmailChange = async (email) => {
    const result = await authService.requestEmailChange(email);
    if (result?.user) {
      setUser(result.user);
    }
    return result;
  };

  const verifyEmailChange = async (token) => {
    const result = await authService.verifyEmailChange(token);
    if (result?.stage === 'updated' && authService.getToken()) {
      setUser(authService.getCurrentUser());
    }
    return result;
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

  const refreshUser = async () => {
    const verifiedUser = await authService.getMe();
    if (verifiedUser) {
      setUser(verifiedUser);
    }
    return verifiedUser;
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
        verifyEmail,
        changePassword,
        updateProfile,
        requestEmailChange,
        verifyEmailChange,
        refreshUser,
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
