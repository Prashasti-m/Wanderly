const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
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
  return jwt.sign({ sub: userId }, secret, { expiresIn });
}

function formatUserResponse(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    avatarColor: user.avatarColor,
    homeCity: user.homeCity,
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
  getMe,
};
