const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { OAuth2Client } = require('google-auth-library');
const User = require('../models/User');
const Trip = require('../models/Trip');
const {
  normalizeEmail,
  isValidEmailFormat,
  validatePasswordStrength,
} = require('../utils/authValidation');
const emailService = require('../services/emailService');

const EMAIL_VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const PASSWORD_RESET_TTL_MS = 20 * 60 * 1000; // 20 minutes
const AUTH_TOKEN_REGEX = /^[A-Za-z0-9_-]{32,128}$/;

function createExpiringToken(ttlMs) {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  return {
    token,
    tokenHash,
    expiresAt: new Date(Date.now() + ttlMs),
  };
}

function hashToken(rawToken) {
  const token = typeof rawToken === 'string' ? rawToken.trim() : '';
  if (!AUTH_TOKEN_REGEX.test(token)) return '';
  return crypto.createHash('sha256').update(token).digest('hex');
}

function getClientBaseUrl(req) {
  const configured = (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((entry) => entry.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  const requestOrigin = typeof req?.headers?.origin === 'string'
    ? req.headers.origin.trim().replace(/\/+$/, '')
    : '';
  if (requestOrigin && configured.includes(requestOrigin)) {
    return requestOrigin;
  }
  return configured[0] || 'http://localhost:5173';
}

function getJwtConfig() {
  const secret = process.env.JWT_SECRET ? process.env.JWT_SECRET.trim() : '';
  if (!secret) {
    const error = new Error('Server authentication configuration is missing.');
    error.statusCode = 500;
    throw error;
  }
  const expiresIn = (process.env.JWT_EXPIRES_IN || '7d').trim();
  return { secret, expiresIn };
}

function signToken(userOrId) {
  const { secret, expiresIn } = getJwtConfig();
  const isObj = userOrId && typeof userOrId === 'object' && userOrId._id;
  const userId = isObj ? userOrId._id.toString() : String(userOrId);
  const tokenVersion = isObj && Number.isInteger(userOrId.tokenVersion) ? userOrId.tokenVersion : 0;
  return jwt.sign({ sub: userId, tv: tokenVersion }, secret, { algorithm: 'HS256', expiresIn });
}

function formatUserResponse(user, options = {}) {
  const hasPassword =
    typeof options.hasPassword === 'boolean'
      ? options.hasPassword
      : Boolean(user.passwordHash || user.authProvider === 'local');
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    pendingEmail: user.pendingEmail || '',
    emailChangeStage: user.emailChangeTokenStage || '',
    avatarColor: user.avatarColor,
    homeCity: user.homeCity,
    phoneNumber: user.phoneNumber || '',
    bio: user.bio || '',
    pronouns: user.pronouns || '',
    dateOfBirth: user.dateOfBirth || '',
    travelInterests: user.travelInterests || [],
    foodPreferences: user.foodPreferences || [],
    emergencyContactName: user.emergencyContactName || '',
    emergencyContactPhone: user.emergencyContactPhone || '',
    authProvider: user.authProvider || 'local',
    hasGoogleLinked: Boolean(user.googleId),
    hasPassword,
    isEmailVerified: Boolean(user.isEmailVerified),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function clearEmailChange(user) {
  user.pendingEmail = undefined;
  user.emailChangeTokenHash = undefined;
  user.emailChangeTokenStage = undefined;
  user.emailChangeExpiresAt = undefined;
}

function parseProfileUpdates(body) {
  const updates = {};
  const errors = [];
  const textFields = [
    ['name', 'Full name', 80],
    ['avatarColor', 'Profile color', 7],
    ['homeCity', 'Home city', 80],
    ['phoneNumber', 'Phone number', 30],
    ['bio', 'Short bio', 500],
    ['pronouns', 'Pronouns', 50],
    ['dateOfBirth', 'Date of birth', 10],
    ['emergencyContactName', 'Emergency contact name', 80],
    ['emergencyContactPhone', 'Emergency contact phone', 30],
  ];

  for (const [field, label, maxLength] of textFields) {
    if (!Object.prototype.hasOwnProperty.call(body, field)) continue;
    if (typeof body[field] !== 'string') {
      errors.push(`${label} must be text.`);
      continue;
    }

    const value = body[field].trim();
    if (value.length > maxLength) {
      errors.push(`${label} must be ${maxLength} characters or fewer.`);
      continue;
    }
    if (field === 'name' && value.length < 2) {
      errors.push('Full name must be at least 2 characters.');
      continue;
    }
    if (field === 'avatarColor' && !/^#[0-9a-f]{6}$/i.test(value)) {
      errors.push('Choose a valid profile color.');
      continue;
    }
    if (['phoneNumber', 'emergencyContactPhone'].includes(field) && value) {
      const digits = value.replace(/\D/g, '');
      if (!/^[+()\d\s.-]+$/.test(value) || digits.length < 7 || digits.length > 15) {
        errors.push(`${label} must contain 7 to 15 digits.`);
        continue;
      }
    }
    if (field === 'dateOfBirth' && value) {
      const parsedDate = new Date(`${value}T00:00:00Z`);
      const validDate = /^\d{4}-\d{2}-\d{2}$/.test(value) &&
        !Number.isNaN(parsedDate.getTime()) &&
        parsedDate.toISOString().slice(0, 10) === value &&
        value <= new Date().toISOString().slice(0, 10);
      if (!validDate) {
        errors.push('Date of birth must be a valid date that is not in the future.');
        continue;
      }
    }
    updates[field] = value;
  }

  for (const [field, label] of [
    ['travelInterests', 'Travel interests'],
    ['foodPreferences', 'Food preferences'],
  ]) {
    if (!Object.prototype.hasOwnProperty.call(body, field)) continue;
    const values = body[field];
    if (!Array.isArray(values) || values.length > 20) {
      errors.push(`${label} must contain no more than 20 items.`);
      continue;
    }

    const normalizedValues = [];
    const seenValues = new Set();
    let valid = true;
    for (const entry of values) {
      if (typeof entry !== 'string' || entry.trim().length > 50) {
        errors.push(`Each ${label.toLowerCase()} item must be 50 characters or fewer.`);
        valid = false;
        break;
      }
      const value = entry.trim();
      const normalized = value.toLowerCase();
      if (value && !seenValues.has(normalized)) {
        normalizedValues.push(value);
        seenValues.add(normalized);
      }
    }
    if (valid) updates[field] = normalizedValues;
  }

  return { updates, errors };
}

async function isEmailInUseByAnotherAccount(email, userId) {
  const existingUser = await User.findOne({ email });
  if (existingUser && existingUser._id.toString() !== userId.toString()) return true;

  const existingRequest = await User.findOne({ pendingEmail: email });
  return Boolean(existingRequest && existingRequest._id.toString() !== userId.toString());
}

function handleUniqueEmailError(error, res) {
  if (error?.code !== 11000) return false;
  res.status(409).json({ message: 'That email address is already in use or awaiting verification.' });
  return true;
}

function ensureDbConnected(res) {
  if (mongoose.connection.readyState !== 1) {
    res.status(503).json({ message: 'Database is unavailable. Please try again.' });
    return false;
  }
  return true;
}

async function verifyGoogleCredential(rawToken, res) {
  const credential = typeof rawToken === 'string' ? rawToken.trim() : '';
  if (!credential) {
    res.status(400).json({ message: 'Google ID token is required.' });
    return null;
  }

  const googleClientId = process.env.GOOGLE_CLIENT_ID ? process.env.GOOGLE_CLIENT_ID.trim() : '';
  if (!googleClientId) {
    res.status(503).json({
      message: 'Google Sign-In is not configured on the server yet. Please set GOOGLE_CLIENT_ID.',
    });
    return null;
  }

  const client = new OAuth2Client(googleClientId);
  let payload;
  try {
    const ticket = await client.verifyIdToken({
      idToken: credential,
      audience: googleClientId,
    });
    payload = ticket.getPayload();
  } catch {
    res.status(401).json({ message: 'Invalid or expired Google ID token.' });
    return null;
  }

  if (!payload || !payload.email || payload.email_verified !== true || !payload.sub) {
    res.status(401).json({ message: 'Google account email could not be verified.' });
    return null;
  }

  const verifiedEmail = payload.email.trim().toLowerCase();
  const verifiedName =
    (typeof payload.name === 'string' && payload.name.trim()) ||
    (typeof payload.given_name === 'string' && payload.given_name.trim()) ||
    verifiedEmail.split('@')[0];

  return {
    googleId: payload.sub,
    verifiedEmail,
    verifiedName,
  };
}

/**
 * POST /api/v1/auth/register
 */
async function register(req, res, next) {
  try {
    const { name, email, password, confirmPassword, homeCity, avatarColor } = req.body || {};

    const trimmedName = typeof name === 'string' ? name.trim() : '';
    const normalizedEmail = normalizeEmail(email);
    const rawPassword = typeof password === 'string' ? password : '';

    if (!trimmedName || trimmedName.length < 2) {
      return res.status(400).json({ message: 'Name must be at least 2 characters.' });
    }
    if (!normalizedEmail || !isValidEmailFormat(normalizedEmail)) {
      return res.status(400).json({ message: 'Enter a valid email address.' });
    }

    const strength = validatePasswordStrength(rawPassword);
    if (!strength.valid) {
      return res.status(400).json({ message: strength.message });
    }
    if (typeof confirmPassword === 'string' && confirmPassword !== rawPassword) {
      return res.status(400).json({ message: 'Passwords do not match.' });
    }

    if (!ensureDbConnected(res)) return undefined;

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(rawPassword, 12);
    const verification = createExpiringToken(EMAIL_VERIFICATION_TTL_MS);

    const user = await User.create({
      name: trimmedName,
      email: normalizedEmail,
      passwordHash,
      authProvider: 'local',
      isEmailVerified: false,
      emailVerificationTokenHash: verification.tokenHash,
      emailVerificationExpiresAt: verification.expiresAt,
      tokenVersion: 0,
      ...(typeof avatarColor === 'string' && avatarColor.trim()
        ? { avatarColor: avatarColor.trim() }
        : {}),
      ...(typeof homeCity === 'string' && homeCity.trim()
        ? { homeCity: homeCity.trim() }
        : {}),
    });

    const verifyUrl = `${getClientBaseUrl(req)}/verify-email/${verification.token}`;
    let verificationEmailSent = false;
    try {
      await emailService.sendVerificationEmail({
        to: user.email,
        name: user.name,
        verifyUrl,
        expiresHours: 24,
      });
      verificationEmailSent = true;
    } catch {
      verificationEmailSent = false;
    }

    const token = signToken(user);

    return res.status(201).json({
      token,
      verificationEmailSent,
      message: verificationEmailSent
        ? 'Your account is ready! Please verify your email to secure your account.'
        : 'Your account is ready!',
      user: formatUserResponse(user, { hasPassword: true }),
    });
  } catch (error) {
    if (error && error.code === 11000) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }
    if (error && error.statusCode) {
      res.status(error.statusCode);
    }
    return next(error);
  }
}

/**
 * POST /api/v1/auth/verify-email
 */
async function verifyEmail(req, res, next) {
  try {
    const rawToken = req.body?.token || req.params?.token;
    const tokenHash = hashToken(rawToken);
    if (!tokenHash) {
      return res.status(400).json({ message: 'Verification link is invalid or malformed.' });
    }

    if (!ensureDbConnected(res)) return undefined;

    const user = await User.findOne({
      emailVerificationTokenHash: tokenHash,
      emailVerificationExpiresAt: { $gt: new Date() },
    }).select('+emailVerificationTokenHash +emailVerificationExpiresAt');

    if (!user) {
      return res.status(400).json({
        message: 'Verification link is invalid or has expired. Please request a new verification email.',
      });
    }

    user.isEmailVerified = true;
    user.emailVerificationTokenHash = undefined;
    user.emailVerificationExpiresAt = undefined;
    await user.save();

    const hasPassword = Boolean(
      await User.exists({ _id: user._id, passwordHash: { $exists: true, $nin: [null, ''] } })
    );
    const token = signToken(user);

    return res.status(200).json({
      message: 'Email verified successfully! Your Wanderly account is now active.',
      token,
      user: formatUserResponse(user, { hasPassword }),
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/v1/auth/resend-verification
 */
async function resendVerification(req, res, next) {
  try {
    const normalizedEmail = normalizeEmail(req.body?.email);
    if (!normalizedEmail || !isValidEmailFormat(normalizedEmail)) {
      return res.status(400).json({ message: 'Enter a valid email address.' });
    }

    if (!emailService.isEmailConfigured()) {
      return res.status(503).json({
        message: 'Email delivery service is not configured on the server right now.',
      });
    }

    if (!ensureDbConnected(res)) return undefined;

    const genericMessage =
      'If an unverified account exists with this email, a verification link has been sent.';

    const user = await User.findOne({ email: normalizedEmail }).select(
      '+emailVerificationTokenHash +emailVerificationExpiresAt'
    );
    if (!user || user.isEmailVerified) {
      return res.status(200).json({ message: genericMessage });
    }

    const verification = createExpiringToken(EMAIL_VERIFICATION_TTL_MS);
    user.emailVerificationTokenHash = verification.tokenHash;
    user.emailVerificationExpiresAt = verification.expiresAt;
    await user.save();

    const verifyUrl = `${getClientBaseUrl(req)}/verify-email/${verification.token}`;
    try {
      await emailService.sendVerificationEmail({
        to: user.email,
        name: user.name,
        verifyUrl,
        expiresHours: 24,
      });
    } catch {
      return res.status(502).json({
        message: 'Could not send verification email right now. Please try again shortly.',
      });
    }

    return res.status(200).json({ message: genericMessage });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/v1/auth/login
 */
async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};

    const normalizedEmail = normalizeEmail(email);
    const rawPassword = typeof password === 'string' ? password : '';

    if (!normalizedEmail || !isValidEmailFormat(normalizedEmail)) {
      return res.status(400).json({ message: 'Enter a valid email address.' });
    }
    if (!rawPassword) {
      return res.status(400).json({ message: 'Password is required.' });
    }

    if (!ensureDbConnected(res)) return undefined;

    const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }
    if (!user.passwordHash) {
      return res.status(401).json({
        message: 'This account uses Google Sign-In. Please continue with Google.',
      });
    }

    const isMatch = await bcrypt.compare(rawPassword, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const token = signToken(user);

    return res.status(200).json({
      token,
      user: formatUserResponse(user, { hasPassword: true }),
    });
  } catch (error) {
    if (error && error.statusCode) {
      res.status(error.statusCode);
    }
    return next(error);
  }
}

/**
 * POST /api/v1/auth/google
 * Verifies a Google ID token, creates a new Google user if none exists,
 * or signs into an existing Google/explicitly-linked account.
 * Never auto-links unlinked password-based accounts on email match alone.
 */
async function googleAuth(req, res, next) {
  try {
    if (!ensureDbConnected(res)) return undefined;

    const verified = await verifyGoogleCredential(
      req.body?.credential || req.body?.idToken,
      res
    );
    if (!verified) return undefined;

    const { googleId, verifiedEmail, verifiedName } = verified;

    // 1. Existing user explicitly linked to this Google subject ID
    let user = await User.findOne({ googleId });

    if (!user) {
      // 2. Check by verified email to prevent duplicate accounts or unauthorized auto-linking
      const existingByEmail = await User.findOne({ email: verifiedEmail });

     if (existingByEmail) {
  // Automatically link the verified Google account
  // to the existing Wanderly account.
  if (
    existingByEmail.googleId &&
    existingByEmail.googleId !== googleId
  ) {
    return res.status(409).json({
      message: 'This email is already linked to another Google account.',
    });
  }

  existingByEmail.googleId = googleId;
  existingByEmail.isEmailVerified = true;
  existingByEmail.emailVerificationTokenHash = undefined;
  existingByEmail.emailVerificationExpiresAt = undefined;

  await existingByEmail.save();

  user = existingByEmail;
}else {
        user = await User.create({
          name: verifiedName,
          email: verifiedEmail,
          authProvider: 'google',
          googleId,
          isEmailVerified: true,
        });
      }
    }

    const hasPassword = Boolean(
      await User.exists({ _id: user._id, passwordHash: { $exists: true, $nin: [null, ''] } })
    );
    const token = signToken(user);

    return res.status(200).json({
      token,
      user: formatUserResponse(user, { hasPassword }),
    });
  } catch (error) {
    if (error && error.code === 11000) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }
    if (error && error.statusCode) {
      res.status(error.statusCode);
    }
    return next(error);
  }
}

/**
 * POST /api/v1/auth/google/link
 * Securely links Google Sign-In to an already-authenticated password account
 * after verifying both the user's current password and the Google ID token.
 */
async function linkGoogleAccount(req, res, next) {
  try {
    if (!ensureDbConnected(res)) return undefined;

    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';

    const user = await User.findById(req.user._id).select('+passwordHash');
    if (!user) {
      return res.status(401).json({ message: 'Authentication required.' });
    }

    if (user.passwordHash) {
      if (!currentPassword) {
        return res.status(400).json({
          message: 'Current password is required to link Google Sign-In.',
        });
      }
      const passwordMatches = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!passwordMatches) {
        return res.status(401).json({ message: 'Current password is incorrect.' });
      }
    }

    const verified = await verifyGoogleCredential(
      req.body?.credential || req.body?.idToken,
      res
    );
    if (!verified) return undefined;

    if (verified.verifiedEmail !== user.email) {
      return res.status(403).json({
        message: 'Google account email must match your Wanderly account email.',
      });
    }

    const conflictingUser = await User.findOne({ googleId: verified.googleId });
    if (conflictingUser && conflictingUser._id.toString() !== user._id.toString()) {
      return res.status(409).json({
        message: 'This Google account is already linked to another Wanderly user.',
      });
    }

    user.googleId = verified.googleId;
    await user.save();

    return res.status(200).json({
      message: 'Google Sign-In linked successfully.',
      user: formatUserResponse(user, { hasPassword: Boolean(user.passwordHash) }),
    });
  } catch (error) {
    if (error && error.statusCode) {
      res.status(error.statusCode);
    }
    return next(error);
  }
}

/**
 * POST /api/v1/auth/forgot-password
 */
async function forgotPassword(req, res, next) {
  try {
    const normalizedEmail = normalizeEmail(req.body?.email);
    if (!normalizedEmail || !isValidEmailFormat(normalizedEmail)) {
      return res.status(400).json({ message: 'Enter a valid email address.' });
    }

    if (!ensureDbConnected(res)) return undefined;

    const genericMessage =
      'If an account exists with this email, you will receive a password reset link.';

    const user = await User.findOne({ email: normalizedEmail }).select(
      '+passwordResetTokenHash +passwordResetExpiresAt'
    );
    if (!user) {
      return res.status(200).json({ message: genericMessage });
    }

    const reset = createExpiringToken(PASSWORD_RESET_TTL_MS);
    user.passwordResetTokenHash = reset.tokenHash;
    user.passwordResetExpiresAt = reset.expiresAt;
    await user.save();

    const resetUrl = `${getClientBaseUrl(req)}/reset-password/${reset.token}`;
    try {
      await emailService.sendPasswordResetEmail({
        to: user.email,
        name: user.name,
        resetUrl,
        expiresMinutes: 20,
      });
    } catch {
      // Keep generic response so account existence cannot be inferred from mail errors
    }

    return res.status(200).json({ message: genericMessage });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/v1/auth/reset-password
 */
async function resetPassword(req, res, next) {
  try {
    const rawToken = req.body?.token || req.params?.token;
    const rawPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    const confirmPassword = req.body?.confirmPassword;

    const tokenHash = hashToken(rawToken);
    if (!tokenHash) {
      return res.status(400).json({
        message: 'This password reset link is invalid or malformed. Please request a new one.',
      });
    }

    const strength = validatePasswordStrength(rawPassword);
    if (!strength.valid) {
      return res.status(400).json({ message: strength.message });
    }
    if (typeof confirmPassword === 'string' && confirmPassword !== rawPassword) {
      return res.status(400).json({ message: 'Passwords do not match.' });
    }

    if (!ensureDbConnected(res)) return undefined;

    const user = await User.findOne({
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: { $gt: new Date() },
    }).select('+passwordHash +passwordResetTokenHash +passwordResetExpiresAt');

    if (!user) {
      return res.status(400).json({
        message: 'This password reset link is invalid or has expired. Please request a new one.',
      });
    }

    user.passwordHash = await bcrypt.hash(rawPassword, 12);
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpiresAt = undefined;
    user.passwordChangedAt = new Date();
    user.isEmailVerified = true;
    user.emailVerificationTokenHash = undefined;
    user.emailVerificationExpiresAt = undefined;
    user.tokenVersion = (Number.isInteger(user.tokenVersion) ? user.tokenVersion : 0) + 1;
    await user.save();

    return res.status(200).json({
      message: 'Your password has been reset successfully. Please log in with your new password.',
    });
  } catch (error) {
    return next(error);
  }
}

/**
 * POST /api/v1/auth/change-password (Protected)
 */
async function changePassword(req, res, next) {
  try {
    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword =
      typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const confirmNewPassword =
      typeof req.body?.confirmNewPassword === 'string'
        ? req.body.confirmNewPassword
        : typeof req.body?.confirmPassword === 'string'
        ? req.body.confirmPassword
        : '';

    if (!ensureDbConnected(res)) return undefined;

    const user = await User.findById(req.user._id).select('+passwordHash');
    if (!user) {
      return res.status(401).json({ message: 'Authentication required.' });
    }

    if (!user.passwordHash) {
      return res.status(400).json({
        message:
          'Your account currently uses Google Sign-In without a local password. Use Forgot Password from the login page to set a password.',
      });
    }

    if (!currentPassword) {
      return res.status(400).json({ message: 'Current password is required.' });
    }

    const matchesCurrent = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matchesCurrent) {
      return res.status(401).json({ message: 'Current password is incorrect.' });
    }

    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      return res.status(400).json({ message: strength.message });
    }

    if (!confirmNewPassword) {
      return res.status(400).json({ message: 'Please confirm your new password.' });
    }
    if (newPassword !== confirmNewPassword) {
      return res.status(400).json({ message: 'New passwords do not match.' });
    }

    const isSameAsCurrent = await bcrypt.compare(newPassword, user.passwordHash);
    if (isSameAsCurrent) {
      return res.status(400).json({
        message: 'New password must be different from your current password.',
      });
    }

    user.passwordHash = await bcrypt.hash(newPassword, 12);
    user.passwordChangedAt = new Date();
    user.tokenVersion = (Number.isInteger(user.tokenVersion) ? user.tokenVersion : 0) + 1;
    await user.save();

    const freshToken = signToken(user);

    return res.status(200).json({
      message: 'Password updated successfully. Other active sessions have been signed out.',
      token: freshToken,
      user: formatUserResponse(user, { hasPassword: true }),
    });
  } catch (error) {
    if (error && error.statusCode) {
      res.status(error.statusCode);
    }
    return next(error);
  }
}

/**
 * PATCH /api/v1/auth/profile
 */
async function updateProfile(req, res, next) {
  try {
    if (!ensureDbConnected(res)) return undefined;

    const { updates, errors } = parseProfileUpdates(req.body || {});
    if (errors.length > 0) {
      return res.status(400).json({ message: errors[0], errors });
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: 'Enter at least one profile detail to save.' });
    }

    Object.assign(req.user, updates);
    await req.user.save();
    return res.status(200).json({
      message: 'Profile details saved.',
      user: formatUserResponse(req.user),
    });
  } catch (error) {
    if (handleUniqueEmailError(error, res)) return undefined;
    return next(error);
  }
}

/**
 * POST /api/v1/auth/email-change
 */
async function requestEmailChange(req, res, next) {
  try {
    const newEmail = normalizeEmail(req.body?.email);
    if (!newEmail || !isValidEmailFormat(newEmail)) {
      return res.status(400).json({ message: 'Enter a valid email address.' });
    }
    if (newEmail === req.user.email) {
      return res.status(400).json({ message: 'That is already your current email address.' });
    }
    if (!emailService.isEmailConfigured()) {
      return res.status(503).json({
        message: 'Email delivery is not configured, so your address cannot be changed right now.',
      });
    }
    if (!ensureDbConnected(res)) return undefined;

    if (await isEmailInUseByAnotherAccount(newEmail, req.user._id)) {
      return res.status(409).json({ message: 'That email address is already in use or awaiting verification.' });
    }

    const verification = createExpiringToken(EMAIL_VERIFICATION_TTL_MS);
    req.user.pendingEmail = newEmail;
    req.user.emailChangeTokenHash = verification.tokenHash;
    req.user.emailChangeTokenStage = 'current';
    req.user.emailChangeExpiresAt = verification.expiresAt;
    await req.user.save();

    try {
      await emailService.sendEmailChangeAuthorizationEmail({
        to: req.user.email,
        name: req.user.name,
        pendingEmail: newEmail,
        verifyUrl: `${getClientBaseUrl(req)}/verify-email-change/${verification.token}`,
        expiresHours: 24,
      });
    } catch {
      clearEmailChange(req.user);
      await req.user.save();
      return res.status(502).json({
        message: 'Could not send the confirmation email. Your current email address has not changed.',
      });
    }

    return res.status(200).json({
      message: `Confirm the request from ${req.user.email}. We will then send a verification link to ${newEmail}.`,
      user: formatUserResponse(req.user),
    });
  } catch (error) {
    if (handleUniqueEmailError(error, res)) return undefined;
    return next(error);
  }
}

/**
 * POST /api/v1/auth/verify-email-change
 */
async function verifyEmailChange(req, res, next) {
  try {
    const tokenHash = hashToken(req.body?.token || req.params?.token);
    if (!tokenHash) {
      return res.status(400).json({ message: 'Email change link is invalid or malformed.' });
    }
    if (!ensureDbConnected(res)) return undefined;

    const user = await User.findOne({
      emailChangeTokenHash: tokenHash,
      emailChangeExpiresAt: { $gt: new Date() },
    }).select('+emailChangeTokenHash +emailChangeTokenStage +emailChangeExpiresAt');
    if (!user || !user.pendingEmail) {
      return res.status(400).json({ message: 'Email change link is invalid or has expired. Please request a new one.' });
    }

    if (await isEmailInUseByAnotherAccount(user.pendingEmail, user._id)) {
      clearEmailChange(user);
      await user.save();
      return res.status(409).json({ message: 'That email address is no longer available. Request a change to another address.' });
    }

    if (user.emailChangeTokenStage === 'current') {
      const previousTokenHash = user.emailChangeTokenHash;
      const previousExpiresAt = user.emailChangeExpiresAt;
      const verification = createExpiringToken(EMAIL_VERIFICATION_TTL_MS);
      user.emailChangeTokenHash = verification.tokenHash;
      user.emailChangeTokenStage = 'new';
      user.emailChangeExpiresAt = verification.expiresAt;
      await user.save();

      try {
        await emailService.sendEmailChangeVerificationEmail({
          to: user.pendingEmail,
          name: user.name,
          verifyUrl: `${getClientBaseUrl(req)}/verify-email-change/${verification.token}`,
          expiresHours: 24,
        });
      } catch {
        user.emailChangeTokenHash = previousTokenHash;
        user.emailChangeTokenStage = 'current';
        user.emailChangeExpiresAt = previousExpiresAt;
        await user.save();
        return res.status(502).json({
          message: 'Your current email was confirmed, but we could not send the link to the new address. Open the Settings page and request the change again.',
        });
      }

      return res.status(200).json({
        stage: 'current-confirmed',
        message: `Your current email is confirmed. A verification link has been sent to ${user.pendingEmail}.`,
      });
    }

    if (user.emailChangeTokenStage !== 'new') {
      return res.status(400).json({ message: 'Email change link is invalid or has expired. Please request a new one.' });
    }

    const newEmail = user.pendingEmail;
    user.email = newEmail;
    user.isEmailVerified = true;
    user.emailVerificationTokenHash = undefined;
    user.emailVerificationExpiresAt = undefined;
    clearEmailChange(user);
    await user.save();

    const userId = user._id.toString();
    await Trip.updateMany(
      {
        $or: [
          { 'members.userId': user._id },
          { 'members.id': userId },
        ],
      },
      {
        $set: { 'members.$[member].email': newEmail },
      },
      {
        arrayFilters: [{
          $or: [
            { 'member.userId': user._id },
            { 'member.id': userId },
          ],
        }],
      }
    );

    return res.status(200).json({
      stage: 'updated',
      message: `Your email address has been changed to ${newEmail}.`,
    });
  } catch (error) {
    if (handleUniqueEmailError(error, res)) return undefined;
    return next(error);
  }
}

/**
 * GET /api/v1/auth/me
 */
async function getMe(req, res, next) {
  try {
    const hasPassword = Boolean(
      await User.exists({ _id: req.user._id, passwordHash: { $exists: true, $nin: [null, ''] } })
    );
    return res.status(200).json({
      user: formatUserResponse(req.user, { hasPassword }),
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  register,
  verifyEmail,
  resendVerification,
  login,
  googleAuth,
  linkGoogleAccount,
  forgotPassword,
  resetPassword,
  changePassword,
  updateProfile,
  requestEmailChange,
  verifyEmailChange,
  getMe,
};
