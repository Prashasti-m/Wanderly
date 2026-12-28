import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CheckCircle2, AlertCircle, Mail, ArrowRight } from 'lucide-react';
import AuthFormShell from '../features/auth/AuthFormShell';
import Button from '../components/Button';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { authService } from '../services/authService';
import { isValidEmail } from '../utils/validators';

// Deduplicates React 18 StrictMode double-effects so single-use tokens aren't consumed twice.
const verifyAttemptCache = new Map();

export default function VerifyEmailPage() {
  const { token: paramToken } = useParams();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const isEmailChangeFlow = location.pathname.startsWith('/verify-email-change/');
  const token = (paramToken || searchParams.get('token') || '').trim();
  const navigate = useNavigate();
  const { user, verifyEmail, verifyEmailChange } = useAuth();
  const { showToast } = useToast();

  const [status, setStatus] = useState(token ? 'verifying' : 'missing');
  const [message, setMessage] = useState('');
  const [verificationStage, setVerificationStage] = useState('');
  const [resendEmail, setResendEmail] = useState('');
  const [resendError, setResendError] = useState('');
  const [resendFeedback, setResendFeedback] = useState('');
  const [isResending, setIsResending] = useState(false);

  useEffect(() => {
    let mounted = true;
    if (!token) {
      setStatus('missing');
      setMessage('Verification link is incomplete. Please request a new verification email.');
      return undefined;
    }

    const attemptKey = `${isEmailChangeFlow ? 'email-change' : 'email-verification'}:${token}`;
    let attempt = verifyAttemptCache.get(attemptKey);
    if (!attempt) {
      attempt = (isEmailChangeFlow ? verifyEmailChange(token) : verifyEmail(token))
        .then((res) => ({ ok: true, res }))
        .catch((err) => ({ ok: false, err }));
      verifyAttemptCache.set(attemptKey, attempt);
    }

    attempt.then((outcome) => {
      if (!mounted) return;
      if (outcome.ok) {
        setStatus('verified');
        setMessage(outcome.res?.message || 'Your email address has been verified!');
        setVerificationStage(outcome.res?.stage || '');
      } else {
        verifyAttemptCache.delete(attemptKey);
        setStatus('error');
        setMessage(
          outcome.err?.message ||
            'Verification link is invalid or has expired. Please request a new one.'
        );
      }
    });

    return () => {
      mounted = false;
    };
  }, [isEmailChangeFlow, token, verifyEmail, verifyEmailChange]);

  const handleResend = async (e) => {
    e.preventDefault();
    setResendError('');
    setResendFeedback('');
    if (!resendEmail.trim()) {
      setResendError('Enter your registered email address.');
      return;
    }
    if (!isValidEmail(resendEmail)) {
      setResendError('Enter a valid email address.');
      return;
    }

    setIsResending(true);
    try {
      const res = await authService.resendVerification(resendEmail.trim());
      const msg = res?.message || 'Verification link sent if an unverified account exists.';
      setResendFeedback(msg);
      showToast(msg);
    } catch (error) {
      const msg = error.message || 'Unable to resend verification email right now.';
      setResendError(msg);
      showToast(msg, 'error');
    } finally {
      setIsResending(false);
    }
  };

  return (
    <AuthFormShell
      centeredTravel
      title={isEmailChangeFlow ? 'Email change confirmation' : 'Email verification'}
      subtitle={isEmailChangeFlow
        ? 'Confirm both email addresses to safely update your Wanderly account.'
        : 'Confirming your email address keeps your Wanderly group trips secure.'}
      footerText="Ready to sign in?"
      footerLinkLabel="Go to Log In"
      footerLinkTo="/login"
    >
      {status === 'verifying' && (
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#397FC5] border-t-transparent" />
          <p className="text-sm font-medium text-[#174E9C]">Verifying your email link...</p>
        </div>
      )}

      {status === 'verified' && (
        <div className="space-y-4">
          <div
            role="status"
            className="rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-4 text-sm text-emerald-900"
          >
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <p className="font-bold">
                  {isEmailChangeFlow
                    ? verificationStage === 'current-confirmed'
                      ? 'Request confirmed'
                      : 'Email address updated!'
                    : 'Email verified!'}
                </p>
                <p className="mt-1 text-xs leading-relaxed">{message}</p>
              </div>
            </div>
          </div>

          <Button
            type="button"
            variant="blue"
            className="h-[50px] w-full"
            size="lg"
            onClick={() => navigate(
              isEmailChangeFlow ? (user ? '/settings' : '/login') : '/dashboard',
              { replace: true }
            )}
            iconRight={<ArrowRight className="h-4 w-4" />}
          >
            {isEmailChangeFlow
              ? user ? 'Back to Settings' : 'Sign in'
              : 'Continue to Dashboard'}
          </Button>
        </div>
      )}

      {(status === 'error' || status === 'missing') && (
        <div className="space-y-4">
          <div
            role="alert"
            className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-xs font-medium text-rose-700"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{message}</span>
            </div>
          </div>

          <form onSubmit={handleResend} className="space-y-3" noValidate>
            <div>
              <label htmlFor="verify-resend-email" className="mb-1.5 block text-xs font-bold text-[#285A99]">
                Request a new verification link
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="verify-resend-email"
                  type="email"
                  value={resendEmail}
                  onChange={(e) => {
                    setResendEmail(e.target.value);
                    setResendError('');
                  }}
                  placeholder="Enter your email address"
                  className="h-11 w-full rounded-xl border border-white/70 bg-white/80 py-2.5 pl-10 pr-3.5 text-sm text-[#172B45] focus:border-[#82AFE4] focus:bg-white focus:outline-none"
                />
              </div>
              {resendError && <p className="mt-1 text-xs text-rose-600">{resendError}</p>}
              {resendFeedback && <p className="mt-1 text-xs font-medium text-emerald-700">{resendFeedback}</p>}
            </div>

            <Button
              type="submit"
              variant="blue"
              className="h-11 w-full"
              disabled={isResending}
            >
              {isResending ? 'Sending link...' : 'Resend Verification Email'}
            </Button>
          </form>

          <p className="text-center text-xs text-slate-600">
            Need a new account?{' '}
            <Link to="/signup" className="font-semibold text-[#1E72C9] hover:underline">
              Sign up
            </Link>
          </p>
        </div>
      )}
    </AuthFormShell>
  );
}
