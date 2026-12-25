import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Lock, ArrowRight, Eye, EyeOff, CheckCircle2, AlertCircle } from 'lucide-react';
import AuthFormShell from '../features/auth/AuthFormShell';
import Button from '../components/Button';
import PasswordRequirementsChecklist from '../components/PasswordRequirementsChecklist';
import { authService } from '../services/authService';
import { useToast } from '../context/ToastContext';
import { validateResetPassword } from '../utils/validators';

export default function ResetPasswordPage() {
  const { token: paramToken } = useParams();
  const [searchParams] = useSearchParams();
  const token = (paramToken || searchParams.get('token') || '').trim();
  const navigate = useNavigate();
  const { showToast, clearToasts } = useToast();

  const [form, setForm] = useState({ password: '', confirmPassword: '' });
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  useEffect(() => {
    if (!successMessage) return undefined;
    const timer = setTimeout(() => {
      navigate('/login', { replace: true });
    }, 1800);
    return () => clearTimeout(timer);
  }, [successMessage, navigate]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting || !token) return;
    setSubmitError('');
    clearToasts('error');

    const validationErrors = validateResetPassword(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await authService.resetPassword({
        token,
        password: form.password,
        confirmPassword: form.confirmPassword,
      });
      const msg =
        response?.message ||
        'Your password has been reset successfully. Redirecting to login...';
      setSuccessMessage(msg);
      showToast('Password reset successful! You can now log in.');
    } catch (error) {
      const msg =
        error.message ||
        'This password reset link is invalid or has expired. Please request a new one.';
      setSubmitError(msg);
      showToast(msg, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthFormShell
      centeredTravel
      title="Set a new password"
      subtitle="Choose a strong, unique password for your Wanderly account."
      footerText="Remembered your password?"
      footerLinkLabel="Log in"
      footerLinkTo="/login"
    >
      {!token ? (
        <div className="space-y-4">
          <div
            role="alert"
            className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-xs font-medium text-rose-700"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>This password reset link is incomplete or missing a token.</span>
            </div>
          </div>
          <Link to="/forgot-password" className="block">
            <Button variant="blue" className="w-full" size="lg">
              Request New Reset Link
            </Button>
          </Link>
        </div>
      ) : successMessage ? (
        <div className="space-y-4">
          <div
            role="status"
            className="rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-4 text-sm text-emerald-900"
          >
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <p className="font-bold">Password updated</p>
                <p className="mt-1 text-xs leading-relaxed">{successMessage}</p>
              </div>
            </div>
          </div>
          <Link to="/login" className="block">
            <Button variant="blue" className="h-[50px] w-full" size="lg" iconRight={<ArrowRight className="h-4 w-4" />}>
              Continue to Log In
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3.5" noValidate>
          {submitError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
            >
              <p>{submitError}</p>
              <Link
                to="/forgot-password"
                className="mt-1.5 inline-block font-bold text-[#174E9C] underline underline-offset-2"
              >
                Request a fresh reset link
              </Link>
            </div>
          )}

          <div>
            <label htmlFor="reset-password" className="mb-1 block text-xs font-semibold text-[#172B45]">
              New Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="reset-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={form.password}
                onChange={(e) => {
                  setForm({ ...form, password: e.target.value });
                  setErrors({ ...errors, password: '' });
                  setSubmitError('');
                }}
                placeholder="Enter your new password"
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
            <label htmlFor="reset-confirm-password" className="mb-1 block text-xs font-semibold text-[#172B45]">
              Confirm New Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="reset-confirm-password"
                type={showConfirmPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={form.confirmPassword}
                onChange={(e) => {
                  setForm({ ...form, confirmPassword: e.target.value });
                  setErrors({ ...errors, confirmPassword: '' });
                  setSubmitError('');
                }}
                placeholder="Confirm your new password"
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
            {isSubmitting ? 'Updating password...' : 'Reset Password'}
          </Button>
        </form>
      )}
    </AuthFormShell>
  );
}
