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
  getMe,
  updateMe,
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
router.get('/me', authMeLimiter, protect, getMe);
router.patch('/me', authMeLimiter, protect, updateMe);

module.exports = router;
