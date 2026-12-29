const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const User = require('../models/User');

/**
 * Verifies a Bearer HS256 JWT and attaches the authenticated user to req.user.
 */
async function protect(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ message: 'Authentication required.' });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({ message: 'Authentication required.' });
    }

    const jwtSecret = process.env.JWT_SECRET ? process.env.JWT_SECRET.trim() : '';
    if (!jwtSecret) {
      return res.status(500).json({ message: 'Server authentication configuration is missing.' });
    }

    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ message: 'Database is unavailable. Please try again.' });
    }

    const decoded = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
    const user = await User.findById(decoded.sub);
    if (!user) {
      return res.status(401).json({ message: 'Invalid or expired authentication token.' });
    }

    const tokenVersion = Number.isInteger(decoded.tv) ? decoded.tv : 0;
    const currentVersion = Number.isInteger(user.tokenVersion) ? user.tokenVersion : 0;
    if (tokenVersion !== currentVersion) {
      return res.status(401).json({ message: 'Session expired. Please log in again.' });
    }

    req.user = user;
    return next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ message: 'Invalid or expired authentication token.' });
    }
    return next(error);
  }
}

module.exports = {
  protect,
};
