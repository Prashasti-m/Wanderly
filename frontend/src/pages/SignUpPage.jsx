import React, { useState } from 'react';
import { Navigate, useNavigate, useLocation } from 'react-router-dom';
import { User, Mail, Lock, ArrowRight } from 'lucide-react';
import AuthFormShell from '../features/auth/AuthFormShell';
import Button from '../components/Button';
import GoogleSignInButton from '../components/GoogleSignInButton';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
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
    clearToasts('error');
    const validationErrors = validateSignUp(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const user = await signUp(form);
      clearToasts('error');
      showToast(`Account created! Welcome to Wanderly, ${user.name}.`);
      navigate(destination, { replace: true });
    } catch (error) {
      const message = error.message || 'Unable to create account. Please try again.';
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
      title="Create your Wanderly account"
      subtitle="Start planning smarter group trips in under two minutes."
      footerText="Already have an account?"
      footerLinkLabel="Log in"
      footerLinkTo="/login"
      footerLinkState={location.state?.from ? { from: location.state.from } : undefined}
    >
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
          <label className="block text-xs font-semibold text-[#172B45] mb-1">Full Name</label>
          <div className="relative">
            <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={form.name}
              onChange={(e) => {
                setForm({ ...form, name: e.target.value });
                setErrors({ ...errors, name: '' });
                setSubmitError('');
              }}
              placeholder="Enter your name"
              className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3.5 text-sm focus:border-[#397FC5] focus:outline-none focus:ring-2 focus:ring-[#397FC5]/15"
            />
          </div>
          {errors.name && <p className="mt-1 text-xs text-rose-600">{errors.name}</p>}
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#172B45] mb-1">
            Email Address
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="email"
              value={form.email}
              onChange={(e) => {
                setForm({ ...form, email: e.target.value });
                setErrors({ ...errors, email: '' });
                setSubmitError('');
              }}
              placeholder="Enter your email"
              className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3.5 text-sm focus:border-[#397FC5] focus:outline-none focus:ring-2 focus:ring-[#397FC5]/15"
            />
          </div>
          {errors.email && <p className="mt-1 text-xs text-rose-600">{errors.email}</p>}
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#172B45] mb-1">Password</label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="password"
              value={form.password}
              onChange={(e) => {
                setForm({ ...form, password: e.target.value });
                setErrors({ ...errors, password: '' });
                setSubmitError('');
              }}
              placeholder="Enter your password"
              className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3.5 text-sm focus:border-[#397FC5] focus:outline-none focus:ring-2 focus:ring-[#397FC5]/15"
            />
          </div>
          {errors.password && <p className="mt-1 text-xs text-rose-600">{errors.password}</p>}
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#172B45] mb-1">
            Confirm Password
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="password"
              value={form.confirmPassword}
              onChange={(e) => {
                setForm({ ...form, confirmPassword: e.target.value });
                setErrors({ ...errors, confirmPassword: '' });
                setSubmitError('');
              }}
              placeholder="Confirm your password"
              className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-3.5 text-sm focus:border-[#397FC5] focus:outline-none focus:ring-2 focus:ring-[#397FC5]/15"
            />
          </div>
          {errors.confirmPassword && (
            <p className="mt-1 text-xs text-rose-600">{errors.confirmPassword}</p>
          )}
        </div>

        <Button
          type="submit"
          className="w-full mt-2"
          size="lg"
          disabled={isSubmitting}
          iconRight={<ArrowRight className="h-4 w-4" />}
        >
          {isSubmitting ? 'Creating account...' : 'Create Account'}
        </Button>
      </form>
    </AuthFormShell>
  );
}
