const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const { OAuth2Client } = require('google-auth-library');
const User = require('../models/User');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

function signToken(userId) {
  const { secret, expiresIn } = getJwtConfig();
  return jwt.sign({ sub: userId }, secret, { algorithm: 'HS256', expiresIn });
}

function formatUserResponse(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    avatarColor: user.avatarColor,
    homeCity: user.homeCity,
    authProvider: user.authProvider || 'local',
    hasGoogleLinked: Boolean(user.googleId),
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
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
    const { name, email, password, homeCity, avatarColor } = req.body || {};

    const trimmedName = typeof name === 'string' ? name.trim() : '';
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const rawPassword = typeof password === 'string' ? password : '';

    if (!trimmedName || trimmedName.length < 2) {
      return res.status(400).json({ message: 'Name must be at least 2 characters.' });
    }
    if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
      return res.status(400).json({ message: 'Enter a valid email address.' });
    }
    if (!rawPassword || rawPassword.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters.' });
    }

    if (!ensureDbConnected(res)) return undefined;

    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }

    const passwordHash = await bcrypt.hash(rawPassword, 12);

    const user = await User.create({
      name: trimmedName,
      email: normalizedEmail,
      passwordHash,
      authProvider: 'local',
      ...(typeof avatarColor === 'string' && avatarColor.trim()
        ? { avatarColor: avatarColor.trim() }
        : {}),
      ...(typeof homeCity === 'string' && homeCity.trim()
        ? { homeCity: homeCity.trim() }
        : {}),
    });

    const token = signToken(user._id.toString());

    return res.status(201).json({
      token,
      user: formatUserResponse(user),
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
 * POST /api/v1/auth/login
 */
async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};

    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const rawPassword = typeof password === 'string' ? password : '';

    if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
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

    const token = signToken(user._id.toString());

    return res.status(200).json({
      token,
      user: formatUserResponse(user),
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
        if (existingByEmail.authProvider !== 'google') {
          return res.status(409).json({
            message:
              'An account with this email already exists using email and password. Please log in with your password to link Google Sign-In.',
          });
        }

        existingByEmail.googleId = googleId;
        await existingByEmail.save();
        user = existingByEmail;
      } else {
        user = await User.create({
          name: verifiedName,
          email: verifiedEmail,
          authProvider: 'google',
          googleId,
        });
      }
    }

    const token = signToken(user._id.toString());

    return res.status(200).json({
      token,
      user: formatUserResponse(user),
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
      user: formatUserResponse(user),
    });
  } catch (error) {
    if (error && error.statusCode) {
      res.status(error.statusCode);
    }
    return next(error);
  }
}

/**
 * GET /api/v1/auth/me
 */
function getMe(req, res) {
  return res.status(200).json({
    user: formatUserResponse(req.user),
  });
}

module.exports = {
  register,
  login,
  googleAuth,
  linkGoogleAccount,
  getMe,
};
