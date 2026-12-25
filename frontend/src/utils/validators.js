const SPECIAL_CHAR_REGEX = /[^A-Za-z0-9\s]/;
const TLD_REGEX = /^(?:[a-z]{2,24}|xn--[a-z0-9]{2,59})$/i;
const DOMAIN_LABEL_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;
const LOCAL_PART_REGEX = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i;

export const PASSWORD_REQUIREMENT_ITEMS = [
  { key: 'minLength', label: 'At least 8 characters' },
  { key: 'uppercase', label: 'At least one uppercase letter (A–Z)' },
  { key: 'lowercase', label: 'At least one lowercase letter (a–z)' },
  { key: 'number', label: 'At least one number (0–9)' },
  { key: 'specialChar', label: 'At least one special character (e.g. @, #, $, !)' },
];

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

export function isValidEmail(rawEmail) {
  const email = normalizeEmail(rawEmail);
  if (!email || email.length > 254 || /\s/.test(email)) return false;

  const atIndex = email.indexOf('@');
  if (atIndex <= 0 || atIndex !== email.lastIndexOf('@')) return false;

  const localPart = email.slice(0, atIndex);
  const domainPart = email.slice(atIndex + 1);

  if (
    localPart.length < 1 ||
    localPart.length > 64 ||
    localPart.startsWith('.') ||
    localPart.endsWith('.') ||
    localPart.includes('..') ||
    !LOCAL_PART_REGEX.test(localPart)
  ) {
    return false;
  }

  if (
    domainPart.length < 3 ||
    domainPart.length > 253 ||
    domainPart.startsWith('.') ||
    domainPart.endsWith('.') ||
    domainPart.includes('..') ||
    !domainPart.includes('.')
  ) {
    return false;
  }

  const labels = domainPart.split('.');
  if (labels.length < 2) return false;
  if (labels.some((label) => !DOMAIN_LABEL_REGEX.test(label))) return false;

  const tld = labels[labels.length - 1];
  return TLD_REGEX.test(tld);
}

export function isValidGmailAddress(email) {
  const normalized = normalizeEmail(email);
  return (
    /^[a-z0-9](?:[a-z0-9._%+-]*[a-z0-9])?@gmail\.com$/.test(normalized) &&
    !normalized.includes('..')
  );
}

export function getPasswordChecks(rawPassword) {
  const password = typeof rawPassword === 'string' ? rawPassword : '';
  return {
    minLength: password.length >= 8,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    number: /\d/.test(password),
    specialChar: SPECIAL_CHAR_REGEX.test(password),
  };
}

export function validatePasswordStrength(rawPassword) {
  const password = typeof rawPassword === 'string' ? rawPassword : '';
  const checks = getPasswordChecks(password);
  if (!password) {
    return { valid: false, message: 'Password is required.', checks };
  }

  const missing = [];
  if (!checks.minLength) missing.push('at least 8 characters');
  if (!checks.uppercase) missing.push('an uppercase letter');
  if (!checks.lowercase) missing.push('a lowercase letter');
  if (!checks.number) missing.push('a number');
  if (!checks.specialChar) missing.push('a special character');

  if (missing.length > 0) {
    return {
      valid: false,
      message: `Password must contain ${missing.join(', ')}.`,
      checks,
    };
  }
  return { valid: true, message: '', checks };
}

export function validateLogin({ email, password }) {
  const errors = {};
  if (!email.trim()) {
    errors.email = 'Email address is required.';
  } else if (!isValidEmail(email)) {
    errors.email = 'Enter a valid email address.';
  }

  // Keep login permissive on legacy password length so pre-existing accounts can still sign in.
  if (!password) {
    errors.password = 'Password is required.';
  }
  return errors;
}

export function validateSignUp({ name, email, password, confirmPassword }) {
  const errors = {};
  if (!name.trim()) {
    errors.name = 'Full name is required.';
  } else if (name.trim().length < 2) {
    errors.name = 'Name must be at least 2 characters.';
  }

  if (!email.trim()) {
    errors.email = 'Email address is required.';
  } else if (!isValidEmail(email)) {
    errors.email = 'Enter a valid email address.';
  }

  const strength = validatePasswordStrength(password);
  if (!strength.valid) {
    errors.password = strength.message;
  }

  if (!confirmPassword) {
    errors.confirmPassword = 'Please confirm your password.';
  } else if (password !== confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  return errors;
}

export function validateForgotPassword({ email }) {
  const errors = {};
  if (!email.trim()) {
    errors.email = 'Email address is required.';
  } else if (!isValidEmail(email)) {
    errors.email = 'Enter a valid email address.';
  }
  return errors;
}

export function validateResetPassword({ password, confirmPassword }) {
  const errors = {};
  const strength = validatePasswordStrength(password);
  if (!strength.valid) {
    errors.password = strength.message;
  }
  if (!confirmPassword) {
    errors.confirmPassword = 'Please confirm your new password.';
  } else if (password !== confirmPassword) {
    errors.confirmPassword = 'Passwords do not match.';
  }
  return errors;
}

export function validateChangePassword({ currentPassword, newPassword, confirmNewPassword }) {
  const errors = {};
  if (!currentPassword) {
    errors.currentPassword = 'Current password is required.';
  }
  const strength = validatePasswordStrength(newPassword);
  if (!strength.valid) {
    errors.newPassword = strength.message;
  } else if (currentPassword && newPassword === currentPassword) {
    errors.newPassword = 'New password must be different from your current password.';
  }
  if (!confirmNewPassword) {
    errors.confirmNewPassword = 'Please confirm your new password.';
  } else if (newPassword !== confirmNewPassword) {
    errors.confirmNewPassword = 'New passwords do not match.';
  }
  return errors;
}
