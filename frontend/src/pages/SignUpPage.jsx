import React, { useState } from 'react';
import { Link, Navigate, useNavigate, useLocation } from 'react-router-dom';
import {
  User,
  Mail,
  Lock,
  ArrowRight,
  Eye,
  EyeOff,
  CheckCircle2,
  RefreshCw,
} from 'lucide-react';
import AuthFormShell from '../features/auth/AuthFormShell';
import Button from '../components/Button';
import GoogleSignInButton from '../components/GoogleSignInButton';
import PasswordRequirementsChecklist from '../components/PasswordRequirementsChecklist';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { authService } from '../services/authService';
import { validateSignUp } from '../utils/validators';

export default function SignUpPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, isLoading, signUp, loginWithGoogle } = useAuth();
  const { showToast, clearToasts } = useToast();

  const destination = location.state?.from
    ? `${location.state.from.pathname || '/dashboard'}${location.state.from.search || ''}${location.state.from.hash || ''}`
    : '/dashboard';

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [verificationState, setVerificationState] = useState(null);
  const [isResending, setIsResending] = useState(false);
  const [resendFeedback, setResendFeedback] = useState('');

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F9FE] text-[#172B45]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#397FC5] border-t-transparent" />
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to={destination} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    setSubmitError('');
    clearToasts('error');
    const validationErrors = validateSignUp(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await signUp(form);
      clearToasts('error');
      if (result?.requiresEmailVerification) {
        setVerificationState({
          email: result.user?.email || form.email.trim().toLowerCase(),
          sent: Boolean(result.verificationEmailSent),
          message: result.message,
        });
        showToast(
          result.verificationEmailSent
            ? 'Verification email sent! Please check your inbox.'
            : 'Account created! Please verify your email before logging in.'
        );
        return;
      }

      const userName = result?.user?.name || form.name.trim();
      showToast(`Account created! Welcome to Wanderly, ${userName}.`);
      navigate(destination, { replace: true });
    } catch (error) {
      const message = error.message || 'Unable to create account. Please try again.';
      setSubmitError(message);
      showToast(message, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    if (!verificationState?.email || isResending) return;
    setIsResending(true);
    setResendFeedback('');
    try {
      const res = await authService.resendVerification(verificationState.email);
      const msg = res?.message || 'Verification link sent. Please check your inbox.';
      setResendFeedback(msg);
      showToast(msg);
    } catch (error) {
      const msg = error.message || 'Could not send verification email right now.';
      setResendFeedback(msg);
      showToast(msg, 'error');
    } finally {
      setIsResending(false);
    }
  };

  const handleGoogleCredential = async (credential) => {
    setSubmitError('');
    clearToasts('error');
    setIsSubmitting(true);
    try {
      const user = await loginWithGoogle(credential);
      clearToasts('error');
      showToast(`Welcome to Wanderly, ${user.name}!`);
      navigate(destination, { replace: true });
    } catch (error) {
      const message = error.message || 'Google Sign-In failed. Please try again.';
      setSubmitError(message);
      showToast(message, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleError = (message) => {
    setSubmitError(message);
    showToast(message, 'error');
  };

  return (
    <AuthFormShell
      centeredTravel
      title={verificationState ? 'Verify your email' : 'Create your Wanderly account'}
      subtitle={
        verificationState
          ? 'One quick step to confirm you own this email address.'
          : 'Start planning smarter group trips in under two minutes.'
      }
      footerText="Already have an account?"
      footerLinkLabel="Log in"
      footerLinkTo="/login"
      footerLinkState={location.state?.from ? { from: location.state.from } : undefined}
    >
      {verificationState ? (
        <div className="space-y-4">
          <div
            role="status"
            className={`rounded-2xl border px-4 py-4 text-sm ${
              verificationState.sent
                ? 'border-emerald-200 bg-emerald-50/90 text-emerald-900'
                : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            <div className="flex items-start gap-3">
              <CheckCircle2
                className={`mt-0.5 h-5 w-5 shrink-0 ${
                  verificationState.sent ? 'text-emerald-600' : 'text-amber-600'
                }`}
              />
              <div>
                <p className="font-bold">
                  {verificationState.sent ? 'Check your inbox' : 'Verification required'}
                </p>
                <p className="mt-1 text-xs leading-relaxed">
                  {verificationState.message}
                </p>
                <p className="mt-2 text-xs font-semibold">
                  Sent to: <span className="underline">{verificationState.email}</span>
                </p>
              </div>
            </div>
          </div>

          {resendFeedback && (
            <p className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-[#172B45]">
              {resendFeedback}
            </p>
          )}

          <div className="space-y-2.5">
            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={isResending}
              onClick={handleResendVerification}
              iconLeft={<RefreshCw className={`h-4 w-4 ${isResending ? 'animate-spin' : ''}`} />}
            >
              {isResending ? 'Sending link...' : 'Resend Verification Email'}
            </Button>

            <Link to="/login" state={location.state?.from ? { from: location.state.from } : undefined} className="block">
              <Button variant="blue" className="w-full" size="lg" iconRight={<ArrowRight className="h-4 w-4" />}>
                Go to Log In
              </Button>
            </Link>
          </div>
        </div>
      ) : (
        <>
          <GoogleSignInButton
            label="Sign up with Google"
            disabled={isSubmitting}
            onCredential={handleGoogleCredential}
            onError={handleGoogleError}
          />

          <div className="my-5 flex items-center gap-3 text-xs text-slate-400">
            <div className="h-px flex-1 bg-slate-200" />
            <span>or register with email</span>
            <div className="h-px flex-1 bg-slate-200" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
            {submitError && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
              >
                {submitError}
              </div>
            )}

            <div>
              <label htmlFor="signup-name" className="mb-1 block text-xs font-semibold text-[#172B45]">
                Full Name
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="signup-name"
                  type="text"
                  autoComplete="name"
                  value={form.name}
                  onChange={(e) => {
                    setForm({ ...form, name: e.target.value });
                    setErrors({ ...errors, name: '' });
                    setSubmitError('');
                  }}
                  placeholder="Enter your name"
                  className="w-full rounded-xl border border-slate-200 bg-white/80 py-2.5 pl-10 pr-3.5 text-sm text-[#172B45] focus:border-[#397FC5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#397FC5]/15"
                />
              </div>
              {errors.name && <p className="mt-1 text-xs text-rose-600">{errors.name}</p>}
            </div>

            <div>
              <label htmlFor="signup-email" className="mb-1 block text-xs font-semibold text-[#172B45]">
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="signup-email"
                  type="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={(e) => {
                    setForm({ ...form, email: e.target.value });
                    setErrors({ ...errors, email: '' });
                    setSubmitError('');
                  }}
                  placeholder="name@example.com"
                  className="w-full rounded-xl border border-slate-200 bg-white/80 py-2.5 pl-10 pr-3.5 text-sm text-[#172B45] focus:border-[#397FC5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#397FC5]/15"
                />
              </div>
              {errors.email && <p className="mt-1 text-xs text-rose-600">{errors.email}</p>}
            </div>

            <div>
              <label htmlFor="signup-password" className="mb-1 block text-xs font-semibold text-[#172B45]">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="signup-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={form.password}
                  onChange={(e) => {
                    setForm({ ...form, password: e.target.value });
                    setErrors({ ...errors, password: '' });
                    setSubmitError('');
                  }}
                  placeholder="Create a strong password"
                  className="w-full rounded-xl border border-slate-200 bg-white/80 py-2.5 pl-10 pr-11 text-sm text-[#172B45] focus:border-[#397FC5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#397FC5]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((visible) => !visible)}
                  className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-slate-100 hover:text-[#172B45]"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && <p className="mt-1 text-xs text-rose-600">{errors.password}</p>}
              <PasswordRequirementsChecklist password={form.password} />
            </div>

            <div>
              <label htmlFor="signup-confirm-password" className="mb-1 block text-xs font-semibold text-[#172B45]">
                Confirm Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="signup-confirm-password"
                  type={showConfirmPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={form.confirmPassword}
                  onChange={(e) => {
                    setForm({ ...form, confirmPassword: e.target.value });
                    setErrors({ ...errors, confirmPassword: '' });
                    setSubmitError('');
                  }}
                  placeholder="Confirm your password"
                  className="w-full rounded-xl border border-slate-200 bg-white/80 py-2.5 pl-10 pr-11 text-sm text-[#172B45] focus:border-[#397FC5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#397FC5]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((visible) => !visible)}
                  className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-slate-100 hover:text-[#172B45]"
                  aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                >
                  {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.confirmPassword && (
                <p className="mt-1 text-xs text-rose-600">{errors.confirmPassword}</p>
              )}
            </div>

            <Button
              type="submit"
              variant="blue"
              className="mt-2 h-[50px] w-full"
              size="lg"
              disabled={isSubmitting}
              iconRight={<ArrowRight className="h-4 w-4" />}
            >
              {isSubmitting ? 'Creating account...' : 'Create Account'}
            </Button>
          </form>
        </>
      )}
    </AuthFormShell>
  );
}
