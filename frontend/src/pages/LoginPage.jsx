import React, { useState } from 'react';
import { Link, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { Mail, Lock, ArrowRight, Eye, EyeOff } from 'lucide-react';
import AuthFormShell from '../features/auth/AuthFormShell';
import Button from '../components/Button';
import GoogleSignInButton from '../components/GoogleSignInButton';
import Loader from '../components/Loader';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { validateLogin } from '../utils/validators';

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated, isLoading, login, loginWithGoogle } = useAuth();
  const { showToast, clearToasts } = useToast();

  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const destination = location.state?.from
    ? `${location.state.from.pathname || '/dashboard'}${location.state.from.search || ''}${location.state.from.hash || ''}`
    : '/dashboard';

  if (isLoading) {
    return <main><Loader full title="One moment" /></main>;
  }

  if (isAuthenticated) {
    return <Navigate to={destination} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    setSubmitError('');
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
      showToast(message, 'error');
    } finally {
      setIsSubmitting(false);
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

      <div className="my-6 flex items-center gap-4 text-sm text-muted">
        <div className="h-px flex-1 bg-line" />
        <span>or sign in with email</span>
        <div className="h-px flex-1 bg-line" />
      </div>

      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {submitError && (
          <div
            role="alert"
            className="rounded border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700"
          >
            {submitError}
          </div>
        )}

        <div>
          <label htmlFor="login-email" className="field-label">
            Email
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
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
              className="field pl-11"
            />
          </div>
          {errors.email && <p className="mt-1.5 text-sm text-rose-700">{errors.email}</p>}
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <label htmlFor="login-password" className="block text-sm font-semibold text-ink">
              Password
            </label>
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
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
              className="field pl-11 pr-12"
            />
            <button
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              className="absolute right-3 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded text-muted transition-colors hover:bg-paper hover:text-ink"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && <p className="mt-1.5 text-sm text-rose-700">{errors.password}</p>}
          <div className="mt-1.5 flex justify-end">
            <Link
              to="/forgot-password"
              className="link-draw text-sm font-medium text-action hover:text-navy"
            >
              Forgot your password?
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
          {isSubmitting ? 'Logging in' : 'Log in'}
        </Button>
      </form>
    </AuthFormShell>
  );
}
