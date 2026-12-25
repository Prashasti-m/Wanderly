import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Mail,
  KeyRound,
  RefreshCw,
} from 'lucide-react';
import AppLayout from '../layouts/AppLayout';
import Button from '../components/Button';
import MemberAvatar from '../components/MemberAvatar';
import PasswordRequirementsChecklist from '../components/PasswordRequirementsChecklist';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { authService } from '../services/authService';
import { validateChangePassword } from '../utils/validators';

export default function AccountSettingsPage() {
  const { user, changePassword, refreshUser } = useAuth();
  const { showToast, clearToasts } = useToast();

  useEffect(() => {
    refreshUser?.().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [form, setForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmNewPassword: '',
  });
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [isResendingVerify, setIsResendingVerify] = useState(false);
  const [verifyFeedback, setVerifyFeedback] = useState('');

  const hasLocalPassword = user?.hasPassword !== false && !(user?.authProvider === 'google' && user?.hasPassword === false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    setSubmitError('');
    setSuccessMessage('');
    clearToasts('error');

    const validationErrors = validateChangePassword(form);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await changePassword(form);
      const msg =
        response?.message ||
        'Password updated successfully. Other active sessions have been signed out.';
      setSuccessMessage(msg);
      setForm({ currentPassword: '', newPassword: '', confirmNewPassword: '' });
      setErrors({});
      showToast('Password updated successfully!');
    } catch (error) {
      const msg = error.message || 'Unable to update password. Please try again.';
      setSubmitError(msg);
      showToast(msg, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    if (!user?.email || isResendingVerify) return;
    setIsResendingVerify(true);
    setVerifyFeedback('');
    try {
      const res = await authService.resendVerification(user.email);
      const msg = res?.message || 'Verification email sent. Please check your inbox.';
      setVerifyFeedback(msg);
      showToast(msg);
    } catch (error) {
      const msg = error.message || 'Could not send verification email right now.';
      setVerifyFeedback(msg);
      showToast(msg, 'error');
    } finally {
      setIsResendingVerify(false);
    }
  };

  return (
    <AppLayout
      title="Account Settings"
      subtitle="Manage your Wanderly profile, email verification, and password security."
    >
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Profile Overview */}
        <section className="rounded-3xl border border-[#DCE7F2] bg-white p-6 shadow-sm sm:p-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4 min-w-0">
              <MemberAvatar name={user?.name} color={user?.avatarColor} size="lg" />
              <div className="min-w-0">
                <h2 className="truncate font-display text-xl font-bold text-[#172B45]">
                  {user?.name}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <Mail className="h-3.5 w-3.5 text-[#397FC5]" />
                    {user?.email}
                  </span>
                  {user?.isEmailVerified ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                      <CheckCircle2 className="h-3 w-3" />
                      Email Verified
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-amber-200">
                      <AlertCircle className="h-3 w-3" />
                      Email Not Verified
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#F5F9FE] px-3 py-1.5 text-xs font-semibold text-[#172B45] ring-1 ring-[#DCE7F2]">
                <KeyRound className="h-3.5 w-3.5 text-[#397FC5]" />
                {user?.hasGoogleLinked
                  ? hasLocalPassword
                    ? 'Email + Google Linked'
                    : 'Google Sign-In'
                  : 'Email & Password'}
              </span>
            </div>
          </div>

          {!user?.isEmailVerified && (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <span>
                Verify your email address to unlock trip invitations and secure account recovery.
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleResendVerification}
                disabled={isResendingVerify}
                iconLeft={<RefreshCw className={`h-3.5 w-3.5 ${isResendingVerify ? 'animate-spin' : ''}`} />}
              >
                {isResendingVerify ? 'Sending...' : 'Resend Verification Email'}
              </Button>
              {verifyFeedback && (
                <p className="w-full text-[11px] font-medium text-[#172B45]">{verifyFeedback}</p>
              )}
            </div>
          )}
        </section>

        {/* Password Security */}
        <section className="rounded-3xl border border-[#DCE7F2] bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-start gap-3 border-b border-slate-100 pb-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#397FC5]/10 text-[#397FC5]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#172B45]">Change Password</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Updating your password automatically signs out all other active sessions for security.
              </p>
            </div>
          </div>

          {!hasLocalPassword ? (
            <div className="mt-5 space-y-4 rounded-2xl border border-slate-200 bg-[#F5F9FE] p-5 text-sm text-[#172B45]">
              <p className="font-semibold">This account uses Google Sign-In.</p>
              <p className="text-xs leading-relaxed text-slate-600">
                You don’t currently have a local Wanderly password configured. If you’d also like to sign in with your email and password, request a password setup link from the Forgot Password page.
              </p>
              <Link to="/forgot-password" className="inline-block">
                <Button variant="secondary" size="sm">
                  Set a Local Password
                </Button>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 max-w-lg space-y-4" noValidate>
              {submitError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
                >
                  {submitError}
                </div>
              )}

              {successMessage && (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-xs font-medium text-emerald-800"
                >
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{successMessage}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="settings-current-password"
                  className="mb-1.5 block text-xs font-semibold text-[#172B45]"
                >
                  Current Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="settings-current-password"
                    type={showCurrent ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={form.currentPassword}
                    onChange={(e) => {
                      setForm({ ...form, currentPassword: e.target.value });
                      setErrors({ ...errors, currentPassword: '' });
                      setSubmitError('');
                      setSuccessMessage('');
                    }}
                    placeholder="Enter your current password"
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-11 text-sm text-[#172B45] focus:border-[#397FC5] focus:outline-none focus:ring-2 focus:ring-[#397FC5]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrent((v) => !v)}
                    className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#172B45]"
                    aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                  >
                    {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.currentPassword && (
                  <p className="mt-1 text-xs text-rose-600">{errors.currentPassword}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="settings-new-password"
                  className="mb-1.5 block text-xs font-semibold text-[#172B45]"
                >
                  New Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="settings-new-password"
                    type={showNew ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={form.newPassword}
                    onChange={(e) => {
                      setForm({ ...form, newPassword: e.target.value });
                      setErrors({ ...errors, newPassword: '' });
                      setSubmitError('');
                      setSuccessMessage('');
                    }}
                    placeholder="Enter a strong new password"
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-11 text-sm text-[#172B45] focus:border-[#397FC5] focus:outline-none focus:ring-2 focus:ring-[#397FC5]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNew((v) => !v)}
                    className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#172B45]"
                    aria-label={showNew ? 'Hide new password' : 'Show new password'}
                  >
                    {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.newPassword && (
                  <p className="mt-1 text-xs text-rose-600">{errors.newPassword}</p>
                )}
                <PasswordRequirementsChecklist password={form.newPassword} />
              </div>

              <div>
                <label
                  htmlFor="settings-confirm-password"
                  className="mb-1.5 block text-xs font-semibold text-[#172B45]"
                >
                  Confirm New Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="settings-confirm-password"
                    type={showConfirm ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={form.confirmNewPassword}
                    onChange={(e) => {
                      setForm({ ...form, confirmNewPassword: e.target.value });
                      setErrors({ ...errors, confirmNewPassword: '' });
                      setSubmitError('');
                      setSuccessMessage('');
                    }}
                    placeholder="Re-enter your new password"
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-11 text-sm text-[#172B45] focus:border-[#397FC5] focus:outline-none focus:ring-2 focus:ring-[#397FC5]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((v) => !v)}
                    className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#172B45]"
                    aria-label={showConfirm ? 'Hide confirm new password' : 'Show confirm new password'}
                  >
                    {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {errors.confirmNewPassword && (
                  <p className="mt-1 text-xs text-rose-600">{errors.confirmNewPassword}</p>
                )}
              </div>

              <div className="pt-1">
                <Button type="submit" variant="blue" size="lg" disabled={isSubmitting}>
                  {isSubmitting ? 'Updating password...' : 'Update Password'}
                </Button>
              </div>
            </form>
          )}
        </section>
      </div>
    </AppLayout>
  );
}
