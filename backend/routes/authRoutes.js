const express = require('express');
const {
  register,
  login,
  googleAuth,
  linkGoogleAccount,
  getMe,
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const {
  registerLimiter,
  loginLimiter,
  googleAuthLimiter,
  authMeLimiter,
} = require('../middleware/rateLimitMiddleware');

const router = express.Router();

router.post('/register', registerLimiter, register);
router.post('/login', loginLimiter, login);
router.post('/google', googleAuthLimiter, googleAuth);
router.post('/google/link', googleAuthLimiter, protect, linkGoogleAccount);
router.get('/me', authMeLimiter, protect, getMe);

module.exports = router;
