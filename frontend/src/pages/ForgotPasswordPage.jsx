import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, ArrowRight, CheckCircle2, ArrowLeft } from 'lucide-react';
import AuthFormShell from '../features/auth/AuthFormShell';
import Button from '../components/Button';
import { authService } from '../services/authService';
import { useToast } from '../context/ToastContext';
import { validateForgotPassword } from '../utils/validators';

export default function ForgotPasswordPage() {
  const { showToast, clearToasts } = useToast();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    setError('');
    setSubmitError('');
    clearToasts('error');

    const validationErrors = validateForgotPassword({ email });
    if (validationErrors.email) {
      setError(validationErrors.email);
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await authService.forgotPassword(email.trim());
      const msg =
        response?.message ||
        'If an account exists with this email, you will receive a password reset link.';
      setSuccessMessage(msg);
      showToast('Check your inbox for password reset instructions.');
    } catch (err) {
      const msg = err.message || 'Could not process password reset right now. Please try again.';
      setSubmitError(msg);
      showToast(msg, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthFormShell
      centeredTravel
      title="Forgot password?"
      subtitle="Enter your account email and we’ll send you a secure reset link."
      footerText="Remembered your password?"
      footerLinkLabel="Back to Log In"
      footerLinkTo="/login"
    >
      {successMessage ? (
        <div className="space-y-4">
          <div
            role="status"
            className="rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-4 text-sm text-emerald-900"
          >
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <p className="font-bold">Reset instructions sent</p>
                <p className="mt-1 text-xs leading-relaxed">{successMessage}</p>
                <p className="mt-2 text-[11px] text-emerald-800/80">
                  Reset links expire in 20 minutes and can only be used once.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => {
                setSuccessMessage('');
                setEmail('');
              }}
            >
              Try a different email
            </Button>
            <Link to="/login" className="block">
              <Button
                variant="blue"
                className="w-full"
                size="lg"
                iconLeft={<ArrowLeft className="h-4 w-4" />}
              >
                Return to Log In
              </Button>
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {submitError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
            >
              {submitError}
            </div>
          )}

          <div>
            <label htmlFor="forgot-email" className="mb-2 block text-xs font-bold text-[#285A99]">
              Registered Email Address
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                id="forgot-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError('');
                  setSubmitError('');
                }}
                placeholder="name@example.com"
                className="h-12 w-full rounded-xl border border-white/70 bg-white/80 py-3 pl-11 pr-4 text-sm text-[#174E9C] placeholder:text-[#4C7FB2] focus:border-[#82AFE4] focus:bg-white focus:outline-none"
              />
            </div>
            {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
          </div>

          <Button
            type="submit"
            variant="blue"
            className="h-[50px] w-full"
            size="lg"
            disabled={isSubmitting}
            iconRight={<ArrowRight className="h-4 w-4" />}
          >
            {isSubmitting ? 'Sending reset link...' : 'Send Reset Link'}
          </Button>
        </form>
      )}
    </AuthFormShell>
  );
}
