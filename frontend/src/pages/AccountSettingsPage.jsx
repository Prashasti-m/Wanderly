import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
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
  User,
} from 'lucide-react';
import TagPicker from '../components/TagPicker';
import { FOOD_PREFERENCES, TRAVEL_INTERESTS } from '../data/mockData';
import PageHeader from '../components/PageHeader';
import DashboardLayout from '../layouts/DashboardLayout';
import LogoutConfirmModal from '../components/LogoutConfirmModal';
import PhoneSettings from '../features/settings/PhoneSettings';
import { usePhone } from '../hooks/usePhone';
import DayPicker from '../components/DayPicker';
import Button from '../components/Button';
import MemberAvatar from '../components/MemberAvatar';
import PasswordRequirementsChecklist from '../components/PasswordRequirementsChecklist';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { authService } from '../services/authService';
import { isValidEmail, validateChangePassword } from '../utils/validators';

const PROFILE_INPUT_CLASS = 'field';
const AVATAR_COLOURS = [['#123B63', 'Navy'], ['#3072B5', 'Blue'], ['#4C7FA8', 'Slate blue'], ['#087E8B', 'Teal'], ['#8A5A2B', 'Brown'], ['#A6483F', 'Brick']];
const toList = (text) => String(text || '').split(/[,\n]/).map((item) => item.trim()).filter(Boolean);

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
    avatarColor: user?.avatarColor || '#087E83',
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
    logout,
  } = useAuth();
  const phone = usePhone();
  const location = useLocation();
  const navigate = useNavigate();
  const [logoutOpen, setLogoutOpen] = useState(false);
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
      // On a phone a saved part closes, back to the menu that now shows it.
      if (phone && location.search) navigate(...(location.state?.fromMenu ? [-1] : ['/settings', { replace: true }]));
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

  // Each part of the page is written once; a laptop shows them together, a phone one at a time.
  const colourField = (
    <div>
      <p className="field-label">Your colour</p>
      <div role="group" aria-label="Your colour" className="flex flex-wrap items-center gap-3">
        {!phone && <MemberAvatar name={profileForm.name || user?.name} color={profileForm.avatarColor} size="lg" />}
        {AVATAR_COLOURS.map(([colour, name]) => (
          <button
            key={colour}
            type="button"
            aria-label={name}
            aria-pressed={profileForm.avatarColor.toUpperCase() === colour}
            onClick={() => updateProfileField('avatarColor', colour)}
            style={{ backgroundColor: colour }}
            className="tap h-11 w-11 rounded-full aria-pressed:shadow-[0_0_0_3px_#fff,0_0_0_6px_#3072B5]"
          />
        ))}
        <label className="relative flex h-11 cursor-pointer items-center rounded-xl px-3 max-sm:-ml-3 text-base font-semibold text-action hover:bg-wash" htmlFor="profile-avatar-color">
          Any other
          <input id="profile-avatar-color" type="color" value={profileForm.avatarColor} onChange={(event) => updateProfileField('avatarColor', event.target.value)} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
        </label>
      </div>
    </div>
  );

  const detailFields = (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <label htmlFor="profile-name" className="field-label">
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
        <label htmlFor="profile-home-city" className="field-label">
          Home city
        </label>
        <div className="relative">
          <MapPin className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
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
        <label htmlFor="profile-phone" className="field-label">
          Phone number
        </label>
        <div className="relative">
          <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            id="profile-phone"
            type="tel"
            autoComplete="tel"
            maxLength={30}
            value={profileForm.phoneNumber}
            onChange={(event) => updateProfileField('phoneNumber', event.target.value)}
            className={`${PROFILE_INPUT_CLASS} pl-10`}
            placeholder="+91 98765 43210"
          />
        </div>
      </div>
      <div>
        <label htmlFor="profile-pronouns" className="field-label">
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
        <label htmlFor="profile-birthday" className="field-label">
          Date of birth
        </label>
        <DayPicker far id="profile-birthday" label="Date of birth" max={new Date().toISOString().slice(0, 10)} value={profileForm.dateOfBirth} onChange={(date) => updateProfileField('dateOfBirth', date)} />
      </div>
      <div>
        <label htmlFor="profile-bio" className="field-label">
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
  );

  const likeFields = (
    <>
      <TagPicker label="What you travel for" presets={TRAVEL_INTERESTS} selected={toList(profileForm.travelInterests)} onChange={(list) => updateProfileField('travelInterests', list.join(', '))} placeholder="Temple architecture" />
      <TagPicker label="What you like to eat" presets={FOOD_PREFERENCES} selected={toList(profileForm.foodPreferences)} onChange={(list) => updateProfileField('foodPreferences', list.join(', '))} placeholder="Filter coffee" />
    </>
  );

  const emergencyFields = (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <label htmlFor="profile-emergency-name" className="field-label">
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
        <label htmlFor="profile-emergency-phone" className="field-label">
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
          placeholder="+91 98765 43210"
        />
      </div>
    </div>
  );

  const profileNotice = (
    <>
      {profileError && (
        <div role="alert" className="rounded border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700">
          {profileError}
        </div>
      )}
      {profileSuccess && (
        <div role="status" className="rounded border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-800">
          {profileSuccess}
        </div>
      )}
    </>
  );

  const emailBody = (
    <>
      {user?.pendingEmail && (
        <div role="status" className="mt-4 rounded border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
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
          <label htmlFor="settings-new-email" className="field-label">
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
          <p role="alert" className="text-sm font-medium text-rose-700">{emailChangeError}</p>
        )}
        {emailChangeFeedback && (
          <p role="status" className="text-sm font-medium text-emerald-700">{emailChangeFeedback}</p>
        )}
        <Button type="submit" variant="secondary" size="md" disabled={emailChangeSubmitting}>
          {emailChangeSubmitting ? 'Sending confirmation...' : 'Request email change'}
        </Button>
      </form>
    </>
  );

  const passwordBody = (
    <>
      {!hasLocalPassword ? (
        <div className="mt-5 space-y-4 rounded border border-line bg-paper p-5 text-sm text-ink">
          <p className="font-semibold">This account uses Google Sign-In.</p>
          <p className="text-sm leading-relaxed text-slate-600">
            You don’t currently have a local Wanderly password configured. If you’d also like to sign in with your email and password, request a password setup link from the Forgot password page.
          </p>
          <Link to="/forgot-password" className="inline-block">
            <Button variant="secondary" size="sm">
              Set a local password
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 max-w-lg space-y-4" noValidate>
          {submitError && (
            <div
              role="alert"
              className="rounded border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-700"
            >
              {submitError}
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm font-medium text-emerald-800"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{successMessage}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="settings-current-password"
              className="field-label"
            >
              Current password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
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
                className="field pl-10 pr-11"
              />
              <button
                type="button"
                onClick={() => setShowCurrent((v) => !v)}
                className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded text-muted transition-colors hover:bg-slate-100 hover:text-ink"
                aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
              >
                {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.currentPassword && (
              <p className="mt-1 text-sm text-rose-600">{errors.currentPassword}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="settings-new-password"
              className="field-label"
            >
              New password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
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
                className="field pl-10 pr-11"
              />
              <button
                type="button"
                onClick={() => setShowNew((v) => !v)}
                className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded text-muted transition-colors hover:bg-slate-100 hover:text-ink"
                aria-label={showNew ? 'Hide new password' : 'Show new password'}
              >
                {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.newPassword && (
              <p className="mt-1 text-sm text-rose-600">{errors.newPassword}</p>
            )}
            <PasswordRequirementsChecklist password={form.newPassword} />
          </div>

          <div>
            <label
              htmlFor="settings-confirm-password"
              className="field-label"
            >
              Confirm new password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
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
                className="field pl-10 pr-11"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded text-muted transition-colors hover:bg-slate-100 hover:text-ink"
                aria-label={showConfirm ? 'Hide confirm new password' : 'Show confirm new password'}
              >
                {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {errors.confirmNewPassword && (
              <p className="mt-1 text-sm text-rose-600">{errors.confirmNewPassword}</p>
            )}
          </div>

          <div className="pt-1">
            <Button type="submit" variant="blue" size="lg" disabled={isSubmitting}>
              {isSubmitting ? 'Updating password...' : 'Update password'}
            </Button>
          </div>
        </form>
      )}
    </>
  );

  const verifyNotice = (
    <>
      {!user?.isEmailVerified && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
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
            {isResendingVerify ? 'Sending...' : 'Resend verification email'}
          </Button>
          {verifyFeedback && (
            <p className="w-full text-sm font-medium text-ink">{verifyFeedback}</p>
          )}
        </div>
      )}
    </>
  );

  if (phone) {
    const saved = createProfileForm(user);
    const changed = (...fields) => fields.some((field) => String(profileForm[field]) !== String(saved[field]));
    return (
      <DashboardLayout>
        <PhoneSettings
          user={user}
          name={profileForm.name || user?.name}
          colour={profileForm.avatarColor}
          section={new URLSearchParams(location.search).get('section')}
          notice={profileError || profileLoadError ? <div role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-[15px] font-medium text-rose-700 [h1+&]:mt-4">{profileError || profileLoadError}</div> : null}
          verify={verifyNotice}
          saving={profileSaving}
          onSave={handleProfileSubmit}
          onLogout={() => setLogoutOpen(true)}
          unsaved={{
            you: changed('avatarColor', 'name', 'homeCity', 'phoneNumber', 'pronouns', 'dateOfBirth', 'bio'),
            likes: changed('travelInterests', 'foodPreferences'),
            emergency: changed('emergencyContactName', 'emergencyContactPhone'),
          }}
          sections={{
            you: { title: 'About you', profile: true, body: <>{colourField}{detailFields}</> },
            likes: { title: 'What you like', text: 'Pick as many as you like.', profile: true, body: <div className="panel space-y-7 p-4">{likeFields}</div> },
            emergency: { title: 'In an emergency', profile: true, body: emergencyFields },
            email: { title: 'Email address', text: `You use ${user?.email} now. A change only counts once you confirm it from both addresses.`, body: emailBody },
            password: { title: 'Password', says: hasLocalPassword ? 'Change your password' : 'You log in with Google', text: 'Changing it logs you out everywhere else.', body: passwordBody },
          }}
        />
        <LogoutConfirmModal isOpen={logoutOpen} onClose={() => setLogoutOpen(false)} onConfirm={() => { setLogoutOpen(false); logout('/'); }} userEmail={user?.email} />
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="mx-auto max-w-5xl space-y-4 sm:space-y-7">
        <PageHeader title="Settings" description="Your details, travel preferences and account security." />

        {profileLoadError && (
          <div role="alert" className="rounded border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            {profileLoadError}
          </div>
        )}

        {/* Profile Overview */}
        <section className="panel p-4 sm:p-7">
          <div className="flex flex-col gap-3 sm:gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4 min-w-0">
              <MemberAvatar name={profileForm.name || user?.name} color={profileForm.avatarColor} size="lg" />
              <div className="min-w-0">
                <h2 className="truncate text-xl font-bold text-ink">
                  {user?.name}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <Mail className="h-3.5 w-3.5 text-action" />
                    {user?.email}
                  </span>
                  {user?.isEmailVerified ? (
                    <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-2.5 py-0.5 text-sm font-semibold text-emerald-700 ring-1 ring-emerald-200">
                      <CheckCircle2 className="h-3 w-3" />
                      Email verified
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-2.5 py-0.5 text-sm font-semibold text-amber-800 ring-1 ring-amber-200">
                      <AlertCircle className="h-3 w-3" />
                      Email not verified
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded bg-paper px-3 py-1.5 text-sm font-semibold text-ink ring-1 ring-line">
                <KeyRound className="h-3.5 w-3.5 text-action" />
                {user?.hasGoogleLinked
                  ? hasLocalPassword
                    ? 'Email + Google linked'
                    : 'Google Sign-In'
                  : 'Email & password'}
              </span>
            </div>
          </div>

          {verifyNotice}
        </section>

        <section className="panel p-4 sm:p-8">
          <div className="flex items-start gap-3 border-b border-line pb-3.5 sm:pb-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-action/10 text-action">
              <User className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-ink">Personal profile</h2>
              <p className="mt-0.5 text-sm text-muted">
                Add the details you want saved to your Wanderly account.
              </p>
            </div>
          </div>

          <form onSubmit={handleProfileSubmit} className="mt-4 space-y-6 sm:mt-7 sm:space-y-9" noValidate>
            {profileNotice}

            {colourField}

            {detailFields}

            {likeFields}

            <div>
              <div className="mb-4">
                <h3 className="text-xl font-bold tracking-[-0.025em]">In an emergency</h3>
              </div>
              {emergencyFields}
            </div>

            <div className="flex justify-end border-t border-line pt-4">
              <Button type="submit" variant="blue" size="lg" disabled={profileSaving} iconLeft={<Save className="h-4 w-4" />}>
                {profileSaving ? 'Saving profile...' : 'Save profile'}
              </Button>
            </div>
          </form>
        </section>

        <section className="panel p-4 sm:p-8">
          <div className="flex items-start gap-3 border-b border-line pb-3.5 sm:pb-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-action/10 text-action">
              <Mail className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-ink">Email address</h2>
              <p className="mt-0.5 text-sm text-muted">
                A change is applied only after confirming your current and new email addresses.
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2 text-sm">
            <span className="font-semibold text-ink">{user?.email}</span>
            <span className="text-sm text-muted">Current email</span>
          </div>

          {emailBody}
        </section>

        {/* Password Security */}
        <section className="panel p-4 sm:p-8">
          <div className="flex items-start gap-3 border-b border-line pb-3.5 sm:pb-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded bg-action/10 text-action">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-ink">Change password</h2>
              <p className="mt-0.5 text-sm text-muted">
                Updating your password automatically signs out all other active sessions for security.
              </p>
            </div>
          </div>

          {passwordBody}
        </section>
      </div>
    </DashboardLayout>
  );
}
