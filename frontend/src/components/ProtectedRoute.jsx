import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function ProtectedRoute({ children }) {
  const { isAuthenticated, isLoading, pendingRedirect } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] text-[#172B4D]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#087E83] border-t-transparent" />
          <p className="text-sm font-medium text-slate-500">Verifying your session...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    if (pendingRedirect) {
      return <Navigate to={pendingRedirect} replace />;
    }
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}
