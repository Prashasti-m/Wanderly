const { getDatabaseStatus } = require('../config/db');

/**
 * GET /api/v1/health
 * Reports server liveness and actual Mongoose database connection status.
 */
function getHealth(req, res) {
  const database = getDatabaseStatus();

  res.status(200).json({
    status: 'ok',
    message: 'Wanderly backend API is running',
    environment: process.env.NODE_ENV || 'development',
    timestamp: new Date().toISOString(),
    database,
  });
}

module.exports = {
  getHealth,
};
