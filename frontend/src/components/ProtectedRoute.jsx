import React, { useMemo } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import Loader from './Loader';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children }) {
  const { isAuthenticated, isLoading, pendingRedirect } = useAuth();
  const location = useLocation();
  // One object per place, or the redirect would run again on every render.
  const cameFrom = useMemo(() => ({ from: location }), [location.pathname, location.search, location.hash]);

  if (isLoading) {
    return <main><Loader full title="Finding your trips" /></main>;
  }

  if (!isAuthenticated) {
    if (pendingRedirect) {
      return <Navigate to={pendingRedirect} replace />;
    }
    return <Navigate to="/login" state={cameFrom} replace />;
  }

  return children;
}
