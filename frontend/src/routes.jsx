import { lazy } from 'react';

const page = (load) => Object.assign(lazy(load), { load });

export const LandingPage = page(() => import('./pages/LandingPage'));
export const ExplorePage = page(() => import('./pages/ExplorePage'));
export const LoginPage = page(() => import('./pages/LoginPage'));
export const SignUpPage = page(() => import('./pages/SignUpPage'));
export const ForgotPasswordPage = page(() => import('./pages/ForgotPasswordPage'));
export const ResetPasswordPage = page(() => import('./pages/ResetPasswordPage'));
export const VerifyEmailPage = page(() => import('./pages/VerifyEmailPage'));
export const AccountSettingsPage = page(() => import('./pages/AccountSettingsPage'));
export const DashboardPage = page(() => import('./pages/DashboardPage'));
export const ExpensesPage = page(() => import('./pages/ExpensesPage'));
export const GroupPage = page(() => import('./pages/GroupPage'));
export const CreateTripPage = page(() => import('./pages/CreateTripPage'));
export const TripDetailsPage = page(() => import('./pages/TripDetailsPage'));
export const TripPreferencesPage = page(() => import('./pages/TripPreferencesPage'));
export const InvitationAcceptPage = page(() => import('./pages/InvitationAcceptPage'));

const PATHS = [
  [/^\/$/, LandingPage],
  [/^\/explore/, ExplorePage],
  [/^\/login/, LoginPage],
  [/^\/signup/, SignUpPage],
  [/^\/forgot-password/, ForgotPasswordPage],
  [/^\/reset-password/, ResetPasswordPage],
  [/^\/verify-email/, VerifyEmailPage],
  [/^\/settings/, AccountSettingsPage],
  [/^\/(dashboard|trips\/?$)/, DashboardPage],
  [/^\/expenses/, ExpensesPage],
  [/^\/group/, GroupPage],
  [/^\/trips\/new/, CreateTripPage],
  [/^\/trips\/[^/]+\/preferences/, TripPreferencesPage],
  [/^\/trips\//, TripDetailsPage],
  [/^\/invitations/, InvitationAcceptPage],
];

/** Fetches the code for a path ahead of showing it. */
export const loadPage = (path) => PATHS.find(([match]) => match.test(path))?.[1].load() || Promise.resolve();
