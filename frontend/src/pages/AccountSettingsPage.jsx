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
  Save,
  MapPin,
  Phone,
  CalendarDays,
  Heart,
  User,
} from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import Button from '../components/Button';
import MemberAvatar from '../components/MemberAvatar';
import PasswordRequirementsChecklist from '../components/PasswordRequirementsChecklist';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { authService } from '../services/authService';
import { isValidEmail, validateChangePassword } from '../utils/validators';

const PROFILE_INPUT_CLASS = 'w-full rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-sm text-[#102A50] placeholder:text-[#8393A8] focus:border-[#0866E9] focus:outline-none focus:ring-4 focus:ring-[#0866E9]/10';

function createProfileForm(user) {
  return {
    name: user?.name || '',
    homeCity: user?.homeCity || '',
    phoneNumber: user?.phoneNumber || '',
    bio: user?.bio || '',
    pronouns: user?.pronouns || '',
    dateOfBirth: user?.dateOfBirth || '',
    travelInterests: (user?.travelInterests || []).join(', '),
    foodPreferences: (user?.foodPreferences || []).join(', '),
    emergencyContactName: user?.emergencyContactName || '',
    emergencyContactPhone: user?.emergencyContactPhone || '',
    avatarColor: user?.avatarColor || '#0866E9',
  };
}

function splitProfileItems(value) {
  return value
    .split(/[,\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export default function AccountSettingsPage() {
  const {
    user,
    changePassword,
    refreshUser,
    updateProfile,
    requestEmailChange,
  } = useAuth();
  const { showToast, clearToasts } = useToast();

  const [profileForm, setProfileForm] = useState(() => createProfileForm(user));
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');
  const [profileLoadError, setProfileLoadError] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailChangeError, setEmailChangeError] = useState('');
  const [emailChangeFeedback, setEmailChangeFeedback] = useState('');
  const [emailChangeSubmitting, setEmailChangeSubmitting] = useState(false);

  useEffect(() => {
    let mounted = true;
    refreshUser?.().catch((error) => {
      if (mounted) {
        setProfileLoadError(error.message || 'Unable to refresh your account details.');
      }
    });
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setProfileForm(createProfileForm(user));
  }, [user]);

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

  const updateProfileField = (field, value) => {
    setProfileForm((current) => ({ ...current, [field]: value }));
    setProfileError('');
    setProfileSuccess('');
  };

  const handleProfileSubmit = async (e) => {
    e.preventDefault();
    if (profileSaving) return;
    setProfileError('');
    setProfileSuccess('');

    if (profileForm.name.trim().length < 2) {
      setProfileError('Full name must be at least 2 characters.');
      return;
    }
    if (!/^#[0-9a-fA-F]{6}$/.test(profileForm.avatarColor)) {
      setProfileError('Choose a valid profile color.');
      return;
    }
    if (splitProfileItems(profileForm.travelInterests).length > 20 ||
        splitProfileItems(profileForm.foodPreferences).length > 20) {
      setProfileError('Enter no more than 20 items in each preference list.');
      return;
    }

    setProfileSaving(true);
    try {
      const response = await updateProfile({
        name: profileForm.name.trim(),
        homeCity: profileForm.homeCity.trim(),
        phoneNumber: profileForm.phoneNumber.trim(),
        bio: profileForm.bio.trim(),
        pronouns: profileForm.pronouns.trim(),
        dateOfBirth: profileForm.dateOfBirth,
        travelInterests: splitProfileItems(profileForm.travelInterests),
        foodPreferences: splitProfileItems(profileForm.foodPreferences),
        emergencyContactName: profileForm.emergencyContactName.trim(),
        emergencyContactPhone: profileForm.emergencyContactPhone.trim(),
        avatarColor: profileForm.avatarColor,
      });
      const message = response?.message || 'Profile details saved.';
      setProfileSuccess(message);
      showToast(message);
    } catch (error) {
      const message = error.message || 'Unable to save your profile details.';
      setProfileError(message);
      showToast(message, 'error');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleEmailChange = async (e) => {
    e.preventDefault();
    if (emailChangeSubmitting) return;
    setEmailChangeError('');
    setEmailChangeFeedback('');

    if (!isValidEmail(newEmail)) {
      setEmailChangeError('Enter a valid email address.');
      return;
    }

    setEmailChangeSubmitting(true);
    try {
      const response = await requestEmailChange(newEmail.trim());
      const message = response?.message || 'Check your current email to confirm this change.';
      setEmailChangeFeedback(message);
      setNewEmail('');
      showToast('Email change confirmation sent.');
    } catch (error) {
      const message = error.message || 'Unable to request an email change.';
      setEmailChangeError(message);
      showToast(message, 'error');
    } finally {
      setEmailChangeSubmitting(false);
    }
  };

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
    <DashboardLayout>
      <div className="mx-auto max-w-5xl space-y-6 sm:space-y-7">
        <section className="flex flex-col justify-between gap-4 rounded-[24px] border border-[#E2E8F0] bg-white p-5 shadow-[0_12px_34px_-24px_rgba(16,42,80,0.3)] sm:flex-row sm:items-center sm:p-6">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#E4EEFC] text-[#0866E9]">
              <User className="h-6 w-6" />
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#0866E9]">
                Your account
              </p>
              <h1 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-[#102A50] sm:text-[28px]">
                Settings &amp; profile
              </h1>
              <p className="mt-1 text-sm text-[#64748B]">
                Manage your personal details, email, and account security.
              </p>
            </div>
          </div>
          <span className="inline-flex w-fit items-center gap-2 rounded-full border border-[#E2E8F0] bg-[#F8FAFD] px-3.5 py-2 text-xs font-semibold text-[#526780]">
            <ShieldCheck className="h-4 w-4 text-[#0866E9]" />
            Account controls
          </span>
        </section>

        {profileLoadError && (
          <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            {profileLoadError}
          </div>
        )}

        <nav
          aria-label="Account settings sections"
          className="flex flex-wrap gap-2 rounded-2xl border border-[#E2E8F0] bg-white p-2 shadow-[0_8px_24px_-20px_rgba(16,42,80,0.3)]"
        >
          {[
            { href: '#personal-profile', label: 'Personal profile', icon: User },
            { href: '#email-settings', label: 'Email address', icon: Mail },
            { href: '#security-settings', label: 'Security', icon: ShieldCheck },
          ].map(({ href, label, icon: Icon }) => (
            <a
              key={href}
              href={href}
              className="inline-flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-[#526780] transition-colors hover:bg-[#F2F6FC] hover:text-[#0866E9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0866E9]"
            >
              <Icon className="h-4 w-4" />
              {label}
            </a>
          ))}
        </nav>

        {/* Profile Overview */}
        <section className="scroll-mt-24 rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-[0_12px_34px_-24px_rgba(16,42,80,0.3)] sm:p-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4 min-w-0">
              <MemberAvatar name={profileForm.name || user?.name} color={profileForm.avatarColor} size="lg" />
              <div className="min-w-0">
                <h2 className="truncate font-display text-xl font-bold text-[#102A50]">
                  {user?.name}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <Mail className="h-3.5 w-3.5 text-[#0866E9]" />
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
              <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#F2F6FC] px-3 py-1.5 text-xs font-semibold text-[#102A50] ring-1 ring-[#E2E8F0]">
                <KeyRound className="h-3.5 w-3.5 text-[#0866E9]" />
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
                <p className="w-full text-[11px] font-medium text-[#102A50]">{verifyFeedback}</p>
              )}
            </div>
          )}
        </section>

        <section id="personal-profile" className="scroll-mt-24 rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-[0_12px_34px_-24px_rgba(16,42,80,0.3)] sm:p-8">
          <div className="flex items-start gap-3 border-b border-slate-100 pb-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#0866E9]/10 text-[#0866E9]">
              <User className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#102A50]">Personal profile</h2>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Add the details you want saved to your Wanderly account.
              </p>
            </div>
          </div>

          <form onSubmit={handleProfileSubmit} className="mt-6 space-y-5" noValidate>
            {profileError && (
              <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {profileError}
              </div>
            )}
            {profileSuccess && (
              <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800">
                {profileSuccess}
              </div>
            )}

            <label className="block max-w-xs text-xs font-semibold text-[#102A50]" htmlFor="profile-avatar-color">
              Profile avatar color
              <div className="mt-1.5 flex items-center gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFD] px-3 py-2">
                <input
                  id="profile-avatar-color"
                  type="color"
                  value={profileForm.avatarColor}
                  onChange={(event) => updateProfileField('avatarColor', event.target.value)}
                  className="h-8 w-10 cursor-pointer rounded border-0 bg-transparent p-0"
                />
                <span className="font-mono text-xs font-medium uppercase">{profileForm.avatarColor}</span>
              </div>
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="profile-name" className="mb-1.5 block text-xs font-semibold text-[#102A50]">
                  Full name
                </label>
                <input
                  id="profile-name"
                  type="text"
                  autoComplete="name"
                  maxLength={80}
                  required
                  value={profileForm.name}
                  onChange={(event) => updateProfileField('name', event.target.value)}
                  className={PROFILE_INPUT_CLASS}
                  placeholder="Your full name"
                />
              </div>
              <div>
                <label htmlFor="profile-home-city" className="mb-1.5 block text-xs font-semibold text-[#102A50]">
                  Home city
                </label>
                <div className="relative">
                  <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8393A8]" />
                  <input
                    id="profile-home-city"
                    type="text"
                    autoComplete="address-level2"
                    maxLength={80}
                    value={profileForm.homeCity}
                    onChange={(event) => updateProfileField('homeCity', event.target.value)}
                    className={`${PROFILE_INPUT_CLASS} pl-10`}
                    placeholder="City, country"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="profile-phone" className="mb-1.5 block text-xs font-semibold text-[#102A50]">
                  Phone number
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8393A8]" />
                  <input
                    id="profile-phone"
                    type="tel"
                    autoComplete="tel"
                    maxLength={30}
                    value={profileForm.phoneNumber}
                    onChange={(event) => updateProfileField('phoneNumber', event.target.value)}
                    className={`${PROFILE_INPUT_CLASS} pl-10`}
                    placeholder="+1 555 123 4567"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="profile-pronouns" className="mb-1.5 block text-xs font-semibold text-[#102A50]">
                  Pronouns
                </label>
                <input
                  id="profile-pronouns"
                  type="text"
                  maxLength={50}
                  value={profileForm.pronouns}
                  onChange={(event) => updateProfileField('pronouns', event.target.value)}
                  className={PROFILE_INPUT_CLASS}
                  placeholder="e.g. they/them"
                />
              </div>
              <div>
                <label htmlFor="profile-birthday" className="mb-1.5 block text-xs font-semibold text-[#102A50]">
                  Date of birth
                </label>
                <div className="relative">
                  <CalendarDays className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8393A8]" />
                  <input
                    id="profile-birthday"
                    type="date"
                    max={new Date().toISOString().slice(0, 10)}
                    value={profileForm.dateOfBirth}
                    onChange={(event) => updateProfileField('dateOfBirth', event.target.value)}
                    className={`${PROFILE_INPUT_CLASS} pl-10`}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="profile-bio" className="mb-1.5 block text-xs font-semibold text-[#102A50]">
                  Short bio
                </label>
                <textarea
                  id="profile-bio"
                  rows={2}
                  maxLength={500}
                  value={profileForm.bio}
                  onChange={(event) => updateProfileField('bio', event.target.value)}
                  className={`${PROFILE_INPUT_CLASS} resize-y`}
                  placeholder="A little about you"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="profile-travel-interests" className="mb-1.5 block text-xs font-semibold text-[#102A50]">
                  Travel interests
                </label>
                <textarea
                  id="profile-travel-interests"
                  rows={3}
                  value={profileForm.travelInterests}
                  onChange={(event) => updateProfileField('travelInterests', event.target.value)}
                  className={`${PROFILE_INPUT_CLASS} resize-y`}
                  placeholder="Nature, hiking, museums"
                />
                <p className="mt-1 text-[11px] text-[#8393A8]">Separate items with commas or new lines.</p>
              </div>
              <div>
                <label htmlFor="profile-food-preferences" className="mb-1.5 block text-xs font-semibold text-[#102A50]">
                  Food preferences
                </label>
                <textarea
                  id="profile-food-preferences"
                  rows={3}
                  value={profileForm.foodPreferences}
                  onChange={(event) => updateProfileField('foodPreferences', event.target.value)}
                  className={`${PROFILE_INPUT_CLASS} resize-y`}
                  placeholder="Vegetarian, local cuisine"
                />
                <p className="mt-1 text-[11px] text-[#8393A8]">Separate items with commas or new lines.</p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFD] p-4">
              <div className="mb-3 flex items-center gap-2">
                <Heart className="h-4 w-4 text-rose-500" />
                <h3 className="text-sm font-bold text-[#102A50]">Emergency contact</h3>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="profile-emergency-name" className="mb-1.5 block text-xs font-semibold text-[#102A50]">
                    Contact name
                  </label>
                  <input
                    id="profile-emergency-name"
                    type="text"
                    autoComplete="off"
                    maxLength={80}
                    value={profileForm.emergencyContactName}
                    onChange={(event) => updateProfileField('emergencyContactName', event.target.value)}
                    className={PROFILE_INPUT_CLASS}
                    placeholder="Full name"
                  />
                </div>
                <div>
                  <label htmlFor="profile-emergency-phone" className="mb-1.5 block text-xs font-semibold text-[#102A50]">
                    Contact phone
                  </label>
                  <input
                    id="profile-emergency-phone"
                    type="tel"
                    autoComplete="off"
                    maxLength={30}
                    value={profileForm.emergencyContactPhone}
                    onChange={(event) => updateProfileField('emergencyContactPhone', event.target.value)}
                    className={PROFILE_INPUT_CLASS}
                    placeholder="+1 555 123 4567"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end border-t border-slate-100 pt-4">
              <Button type="submit" variant="blue" size="lg" disabled={profileSaving} iconLeft={<Save className="h-4 w-4" />}>
                {profileSaving ? 'Saving profile...' : 'Save Profile'}
              </Button>
            </div>
          </form>
        </section>

        <section id="email-settings" className="scroll-mt-24 rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-[0_12px_34px_-24px_rgba(16,42,80,0.3)] sm:p-8">
          <div className="flex items-start gap-3 border-b border-slate-100 pb-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#0866E9]/10 text-[#0866E9]">
              <Mail className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#102A50]">Email address</h2>
              <p className="mt-0.5 text-xs text-[#64748B]">
                A change is applied only after confirming your current and new email addresses.
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold text-[#102A50]">{user?.email}</span>
            <span className="text-xs text-[#64748B]">Current email</span>
          </div>

          {user?.pendingEmail && (
            <div role="status" className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              <p className="font-bold">Change requested: {user.pendingEmail}</p>
              <p className="mt-1">
                {user.emailChangeStage === 'new'
                  ? 'Your current email is confirmed. Check the new address to finish the change.'
                  : 'Check your current email to approve the request. We will then send a verification link to the new address.'}
              </p>
            </div>
          )}

          <form onSubmit={handleEmailChange} className="mt-5 max-w-xl space-y-3" noValidate>
            <div>
              <label htmlFor="settings-new-email" className="mb-1.5 block text-xs font-semibold text-[#102A50]">
                New email address
              </label>
              <input
                id="settings-new-email"
                type="email"
                autoComplete="email"
                maxLength={254}
                value={newEmail}
                onChange={(event) => {
                  setNewEmail(event.target.value);
                  setEmailChangeError('');
                  setEmailChangeFeedback('');
                }}
                className={PROFILE_INPUT_CLASS}
                placeholder="you@example.com"
              />
            </div>
            {emailChangeError && (
              <p role="alert" className="text-xs font-medium text-rose-700">{emailChangeError}</p>
            )}
            {emailChangeFeedback && (
              <p role="status" className="text-xs font-medium text-emerald-700">{emailChangeFeedback}</p>
            )}
            <Button type="submit" variant="secondary" size="md" disabled={emailChangeSubmitting}>
              {emailChangeSubmitting ? 'Sending confirmation...' : 'Request Email Change'}
            </Button>
          </form>
        </section>

        {/* Password Security */}
        <section id="security-settings" className="scroll-mt-24 rounded-3xl border border-[#E2E8F0] bg-white p-6 shadow-[0_12px_34px_-24px_rgba(16,42,80,0.3)] sm:p-8">
          <div className="flex items-start gap-3 border-b border-slate-100 pb-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#0866E9]/10 text-[#0866E9]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold text-[#102A50]">Change Password</h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Updating your password automatically signs out all other active sessions for security.
              </p>
            </div>
          </div>

          {!hasLocalPassword ? (
            <div className="mt-5 space-y-4 rounded-2xl border border-slate-200 bg-[#F2F6FC] p-5 text-sm text-[#102A50]">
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
                  className="mb-1.5 block text-xs font-semibold text-[#102A50]"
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
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-11 text-sm text-[#102A50] focus:border-[#0866E9] focus:outline-none focus:ring-2 focus:ring-[#0866E9]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrent((v) => !v)}
                    className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#102A50]"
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
                  className="mb-1.5 block text-xs font-semibold text-[#102A50]"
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
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-11 text-sm text-[#102A50] focus:border-[#0866E9] focus:outline-none focus:ring-2 focus:ring-[#0866E9]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNew((v) => !v)}
                    className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#102A50]"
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
                  className="mb-1.5 block text-xs font-semibold text-[#102A50]"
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
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-11 text-sm text-[#102A50] focus:border-[#0866E9] focus:outline-none focus:ring-2 focus:ring-[#0866E9]/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((v) => !v)}
                    className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#102A50]"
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
    </DashboardLayout>
  );
}
