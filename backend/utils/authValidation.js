const SPECIAL_CHAR_REGEX = /[^A-Za-z0-9\s]/;
const TLD_REGEX = /^(?:[a-z]{2,24}|xn--[a-z0-9]{2,59})$/i;
const DOMAIN_LABEL_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;
const LOCAL_PART_REGEX = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i;

function normalizeEmail(rawEmail) {
  return typeof rawEmail === 'string' ? rawEmail.trim().toLowerCase() : '';
}

/**
 * Validates any legitimate email format (personal, educational such as @vnrvjiet.in,
 * corporate, or custom domain) without restricting to a hardcoded provider allowlist.
 */
function isValidEmailFormat(rawEmail) {
  const email = normalizeEmail(rawEmail);
  if (!email || email.length > 254 || /\s/.test(email)) {
    return false;
  }

  const atIndex = email.indexOf('@');
  if (atIndex <= 0 || atIndex !== email.lastIndexOf('@')) {
    return false;
  }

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
  if (labels.length < 2) {
    return false;
  }

  for (const label of labels) {
    if (!DOMAIN_LABEL_REGEX.test(label)) {
      return false;
    }
  }

  const tld = labels[labels.length - 1];
  if (!TLD_REGEX.test(tld)) {
    return false;
  }

  return true;
}

function getPasswordChecks(rawPassword) {
  const password = typeof rawPassword === 'string' ? rawPassword : '';
  return {
    minLength: password.length >= 8,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    number: /\d/.test(password),
    specialChar: SPECIAL_CHAR_REGEX.test(password),
  };
}

function validatePasswordStrength(rawPassword) {
  if (typeof rawPassword !== 'string' || !rawPassword) {
    return { valid: false, message: 'Password is required.', checks: getPasswordChecks('') };
  }

  const checks = getPasswordChecks(rawPassword);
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

module.exports = {
  normalizeEmail,
  isValidEmailFormat,
  getPasswordChecks,
  validatePasswordStrength,
};
