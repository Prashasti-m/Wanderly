import React, { useState } from 'react';
import { Link, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { Mail, Lock, ArrowRight, Eye, EyeOff, RefreshCw } from 'lucide-react';
import AuthFormShell from '../features/auth/AuthFormShell';
import Button from '../components/Button';
import GoogleSignInButton from '../components/GoogleSignInButton';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { authService } from '../services/authService';
import { validateLogin } from '../utils/validators';

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, isLoading, login, loginWithGoogle } = useAuth();
  const { showToast, clearToasts } = useToast();

  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [unverifiedEmail, setUnverifiedEmail] = useState('');
  const [resendStatus, setResendStatus] = useState('');
  const [isResending, setIsResending] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const destination = location.state?.from
    ? `${location.state.from.pathname || '/dashboard'}${location.state.from.search || ''}${location.state.from.hash || ''}`
    : '/dashboard';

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
    setSubmitError('');
    setUnverifiedEmail('');
    setResendStatus('');
    clearToasts('error');
    const validationErrors = validateLogin(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const user = await login(form);
      clearToasts('error');
      showToast(`Welcome back, ${user.name}!`);
      navigate(destination, { replace: true });
    } catch (error) {
      const message = error.message || 'Unable to log in. Please try again.';
      setSubmitError(message);
      if (error.code === 'EMAIL_NOT_VERIFIED' || error.status === 403) {
        setUnverifiedEmail(error.email || form.email.trim().toLowerCase());
      }
      showToast(message, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    if (!unverifiedEmail || isResending) return;
    setIsResending(true);
    setResendStatus('');
    try {
      const res = await authService.resendVerification(unverifiedEmail);
      const msg = res?.message || 'Verification email sent. Please check your inbox.';
      setResendStatus(msg);
      showToast(msg);
    } catch (error) {
      const msg = error.message || 'Could not resend verification email.';
      setResendStatus(msg);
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
      showToast(`Welcome back, ${user.name}!`);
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
      title="Welcome back"
      subtitle="Log in to manage your group trips, votes, and shared expenses."
      footerText="New to Wanderly?"
      footerLinkLabel="Create an account"
      footerLinkTo="/signup"
      footerLinkState={location.state?.from ? { from: location.state.from } : undefined}
    >
      <GoogleSignInButton
        label="Continue with Google"
        disabled={isSubmitting}
        onCredential={handleGoogleCredential}
        onError={handleGoogleError}
      />

      <div className="my-4 flex items-center gap-3 text-xs font-medium text-[#285A99]/75">
        <div className="h-px flex-1 bg-[#7DA2C9]/25" />
        <span>or sign in with email</span>
        <div className="h-px flex-1 bg-[#7DA2C9]/25" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-3" noValidate>
        {submitError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
          >
            <p>{submitError}</p>
            {unverifiedEmail && (
              <div className="mt-2 border-t border-rose-200/70 pt-2">
                <button
                  type="button"
                  onClick={handleResendVerification}
                  disabled={isResending}
                  className="inline-flex items-center gap-1.5 font-bold text-[#174E9C] underline-offset-2 hover:underline disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isResending ? 'animate-spin' : ''}`} />
                  {isResending ? 'Sending verification link...' : 'Resend verification email'}
                </button>
                {resendStatus && (
                  <p className="mt-1 text-[11px] font-medium text-emerald-700">{resendStatus}</p>
                )}
              </div>
            )}
          </div>
        )}

        <div>
          <label htmlFor="login-email" className="mb-2 block text-xs font-bold text-[#285A99]">
            Email Address
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={(e) => {
                setForm({ ...form, email: e.target.value });
                setErrors({ ...errors, email: '' });
                setSubmitError('');
              }}
              placeholder="Enter your email"
              className="h-12 w-full rounded-xl border border-white/70 bg-white/65 py-3 pl-11 pr-4 text-sm text-[#174E9C] placeholder:text-[#4C7FB2] focus:border-[#82AFE4] focus:bg-white"
            />
          </div>
          {errors.email && <p className="mt-1 text-xs text-rose-600">{errors.email}</p>}
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <label htmlFor="login-password" className="block text-xs font-bold text-[#285A99]">
              Password
            </label>
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={form.password}
              onChange={(e) => {
                setForm({ ...form, password: e.target.value });
                setErrors({ ...errors, password: '' });
                setSubmitError('');
              }}
              placeholder="Enter your password"
              className="h-12 w-full rounded-xl border border-white/70 bg-white/65 py-3 pl-11 pr-12 text-sm text-[#174E9C] placeholder:text-[#4C7FB2] focus:border-[#82AFE4] focus:bg-white"
            />
            <button
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              className="absolute right-3 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-[#EEF1E8] hover:text-[#172B45]"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && <p className="mt-1 text-xs text-rose-600">{errors.password}</p>}
          <div className="mt-1.5 flex justify-end">
            <Link
              to="/forgot-password"
              className="text-xs font-semibold text-[#1E72C9] hover:text-[#174E9C] hover:underline underline-offset-2"
            >
              Forgot Password?
            </Link>
          </div>
        </div>

        <Button
          type="submit"
          variant="blue"
          className="h-[52px] w-full"
          size="lg"
          disabled={isSubmitting}
          iconRight={<ArrowRight className="h-4 w-4" />}
        >
          {isSubmitting ? 'Logging in...' : 'Log In'}
        </Button>
      </form>
    </AuthFormShell>
  );
}
