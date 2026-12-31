require('dotenv').config();

const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoose = require('mongoose');
const { connectDB, getDatabaseStatus } = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const tripRoutes = require('./routes/tripRoutes');
const invitationRoutes = require('./routes/invitationRoutes');
const stationRoutes = require('./routes/stationRoutes');
const healthRoutes = require('./routes/healthRoutes');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');

const app = express();
const PORT = process.env.PORT || 5000;

function normalizeOrigin(origin) {
  return typeof origin === 'string' ? origin.trim().replace(/\/+$/, '') : '';
}

function buildAllowedOrigins() {
  const configured = (process.env.CLIENT_URL || '')
    .split(',')
    .map(normalizeOrigin)
    .filter(Boolean);

  const origins = new Set(configured);

  if (process.env.NODE_ENV !== 'production') {
    origins.add('http://localhost:5173');
    origins.add('http://localhost:5174');
  } else if (origins.size === 0) {
    origins.add('http://localhost:5173');
  }

  return origins;
}

const allowedOrigins = buildAllowedOrigins();

// Security & core middleware
app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin) {
        return callback(null, true);
      }
      const normalized = normalizeOrigin(origin);
      if (allowedOrigins.has(normalized)) {
        return callback(null, true);
      }
      const error = new Error('Not allowed by CORS');
      error.statusCode = 403;
      return callback(error);
    },
    credentials: true,
  })
);
app.use(express.json());

// Routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/trips', tripRoutes);
app.use('/api/v1/invitations', invitationRoutes);
app.use('/api/v1/stations', stationRoutes);
app.use('/api/v1/health', healthRoutes);

// Error handling middleware
app.use(notFound);
app.use(errorHandler);

let httpServer = null;
let isShuttingDown = false;

async function shutdown(signal, exitCode = 0) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  if (signal) {
    console.log(`[Server] Received ${signal}. Shutting down gracefully...`);
  }

  const forceTimer = setTimeout(() => {
    process.exit(exitCode);
  }, 3000);
  forceTimer.unref();

  try {
    if (httpServer) {
      if (typeof httpServer.closeAllConnections === 'function') {
        httpServer.closeAllConnections();
      }
      await new Promise((resolve) => {
        httpServer.close(() => resolve());
      });
      httpServer = null;
    }

    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close();
    }
  } catch (error) {
    console.error(`[Server] Error during shutdown: ${error.message}`);
  } finally {
    clearTimeout(forceTimer);
    process.exit(exitCode);
  }
}

process.once('SIGINT', () => shutdown('SIGINT', 0));
process.once('SIGTERM', () => shutdown('SIGTERM', 0));
process.once('SIGUSR2', () => shutdown('SIGUSR2', 0));

async function startServer() {
  try {
    await connectDB();
    const dbStatus = getDatabaseStatus();

    httpServer = http.createServer(app);

    httpServer.on('error', async (error) => {
      httpServer = null;
      if (error.code === 'EADDRINUSE') {
        console.error(
          `[Server] Port ${PORT} is already in use by another process. Close the other terminal/application using port ${PORT}, or set a different PORT in backend/.env.`
        );
      } else if (error.code === 'EACCES') {
        console.error(`[Server] Permission denied to bind port ${PORT}.`);
      } else {
        console.error(`[Server] HTTP server error: ${error.message}`);
      }
      await shutdown(null, 1);
    });

    httpServer.listen(PORT, () => {
      console.log(
        `[Server] Wanderly backend listening on port ${PORT} (env: ${process.env.NODE_ENV || 'development'}, db: ${dbStatus.status})`
      );
    });
  } catch (error) {
    console.error(`[Server] Failed to start: ${error.message}`);
    await shutdown(null, 1);
  }
}

startServer();

module.exports = app;
