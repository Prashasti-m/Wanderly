import React from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { TripProvider } from './context/TripContext';
import { ToastProvider } from './context/ToastContext';
import Detour from './components/Detour';
import PageStage from './components/PageStage';
import ProtectedRoute from './components/ProtectedRoute';
import {
  AccountSettingsPage, CreateTripPage, DashboardPage, ExpensesPage, ExplorePage, ForgotPasswordPage, GroupPage,
  InvitationAcceptPage, LandingPage, LoginPage, ResetPasswordPage, SignUpPage, TripDetailsPage, TripPreferencesPage,
  VerifyEmailPage,
} from './routes';

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <TripProvider>
            <PageStage>
              {(location) => (
            <Routes location={location}>
              <Route path="/" element={<LandingPage />} />
              <Route path="/explore" element={<ExplorePage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/signup" element={<SignUpPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="/reset-password/:token" element={<ResetPasswordPage />} />
              <Route path="/verify-email" element={<VerifyEmailPage />} />
              <Route path="/verify-email/:token" element={<VerifyEmailPage />} />
              <Route path="/verify-email-change/:token" element={<VerifyEmailPage />} />
              <Route path="/invitations/:token" element={<InvitationAcceptPage />} />
              <Route
                path="/settings"
                element={
                  <ProtectedRoute>
                    <AccountSettingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <DashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/trips"
                element={
                  <ProtectedRoute>
                    <DashboardPage tripsOnly />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/expenses"
                element={
                  <ProtectedRoute>
                    <ExpensesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/group"
                element={
                  <ProtectedRoute>
                    <GroupPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/trips/new"
                element={
                  <ProtectedRoute>
                    <CreateTripPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/trips/:tripId/preferences"
                element={
                  <ProtectedRoute>
                    <TripPreferencesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/trips/:tripId"
                element={
                  <ProtectedRoute>
                    <TripDetailsPage />
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<Detour title="We could not find that page" text="The link may be old, or part of it is missing." />} />
            </Routes>
              )}
            </PageStage>
          </TripProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
