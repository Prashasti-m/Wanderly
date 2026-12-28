const express = require('express');
const {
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
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const {
  registerLimiter,
  loginLimiter,
  googleAuthLimiter,
  authMeLimiter,
  forgotPasswordLimiter,
  resetPasswordLimiter,
  verifyEmailLimiter,
  changePasswordLimiter,
} = require('../middleware/rateLimitMiddleware');

const router = express.Router();

router.post('/register', registerLimiter, register);
router.post('/verify-email', verifyEmailLimiter, verifyEmail);
router.post('/resend-verification', verifyEmailLimiter, resendVerification);
router.post('/login', loginLimiter, login);
router.post('/google', googleAuthLimiter, googleAuth);
router.post('/google/link', googleAuthLimiter, protect, linkGoogleAccount);
router.post('/forgot-password', forgotPasswordLimiter, forgotPassword);
router.post('/reset-password', resetPasswordLimiter, resetPassword);
router.post('/change-password', changePasswordLimiter, protect, changePassword);
router.patch('/profile', authMeLimiter, protect, updateProfile);
router.post('/email-change', verifyEmailLimiter, protect, requestEmailChange);
router.post('/verify-email-change', verifyEmailLimiter, verifyEmailChange);
router.get('/me', authMeLimiter, protect, getMe);

module.exports = router;
