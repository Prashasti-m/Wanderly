const { rateLimit } = require('express-rate-limit');

function createAuthLimiter({ windowMs, limit, message }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler(_req, res) {
      return res.status(429).json({ message });
    },
  });
}

const registerLimiter = createAuthLimiter({
  windowMs: 60 * 60 * 1000, // 1 hour
  limit: 10,
  message: 'Too many registration attempts from this IP. Please try again later.',
});

const loginLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 15,
  message: 'Too many login attempts. Please wait 15 minutes and try again.',
});

const googleAuthLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 20,
  message: 'Too many Google sign-in attempts. Please wait a few minutes and try again.',
});

const authMeLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 120,
  message: 'Too many session verification requests. Please slow down.',
});

const createTripLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 30,
  message: 'Too many trips created from this IP. Please wait a few minutes and try again.',
});

const invitationLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  message: 'Too many invitation actions. Please wait a few minutes and try again.',
});

const itineraryGenerationLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  message: 'Too many itinerary generations. Please wait a few minutes and try again.',
});

const forgotPasswordLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 5,
  message: 'Too many password reset requests. Please wait 15 minutes and try again.',
});

const resetPasswordLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 10,
  message: 'Too many password reset attempts. Please wait 15 minutes and try again.',
});

const verifyEmailLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 15,
  message: 'Too many email verification requests. Please wait a few minutes and try again.',
});

const changePasswordLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 10,
  message: 'Too many password change attempts. Please wait 15 minutes and try again.',
});

const stationSearchLimiter = createAuthLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 60,
  message: 'Too many nearby station searches. Please wait a few minutes and try again.',
});

module.exports = {
  registerLimiter,
  loginLimiter,
  googleAuthLimiter,
  authMeLimiter,
  createTripLimiter,
  invitationLimiter,
  itineraryGenerationLimiter,
  forgotPasswordLimiter,
  resetPasswordLimiter,
  verifyEmailLimiter,
  changePasswordLimiter,
  stationSearchLimiter,
};
