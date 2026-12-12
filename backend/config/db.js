const mongoose = require('mongoose');

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

/**
 * Returns the live Mongoose connection state without exposing credentials.
 */
function getDatabaseStatus() {
  const readyState = mongoose.connection.readyState;
  const status = READY_STATE_LABELS[readyState] || 'unknown';
  const configured = Boolean(process.env.MONGO_URI && process.env.MONGO_URI.trim());

  return {
    status,
    connected: readyState === 1,
    readyState,
    configured,
    ...(readyState === 1 && mongoose.connection.name
      ? { name: mongoose.connection.name }
      : {}),
  };
}

/**
 * Connects to MongoDB using MONGO_URI.
 * In non-production environments, missing or failed connections log a warning
 * and leave MongoDB disconnected so the API server can still start.
 */
async function connectDB() {
  const mongoUri = process.env.MONGO_URI ? process.env.MONGO_URI.trim() : '';
  const isProduction = process.env.NODE_ENV === 'production';

  if (!mongoUri) {
    const message =
      'MONGO_URI is not configured. MongoDB is disconnected; continuing startup in development mode.';
    if (isProduction) {
      throw new Error('MONGO_URI environment variable is required in production.');
    }
    console.warn(`[DB] ${message}`);
    return false;
  }

  try {
    const conn = await mongoose.connect(mongoUri);
    console.log(`[DB] MongoDB connected: ${conn.connection.host}`);
    return true;
  } catch (error) {
    console.error(`[DB] MongoDB connection failed: ${error.message}`);
    if (isProduction) {
      throw error;
    }
    console.warn('[DB] Continuing startup in development mode with MongoDB disconnected.');
    return false;
  }
}

module.exports = {
  connectDB,
  getDatabaseStatus,
};
