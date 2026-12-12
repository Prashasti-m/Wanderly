require('dotenv').config();

const express = require('express');
const cors = require('cors');
const { connectDB, getDatabaseStatus } = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const healthRoutes = require('./routes/healthRoutes');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');

const app = express();
const PORT = process.env.PORT || 5000;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';

// Core middleware
app.use(
  cors({
    origin: CLIENT_URL,
    credentials: true,
  })
);
app.use(express.json());

// Routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/health', healthRoutes);

// Error handling middleware
app.use(notFound);
app.use(errorHandler);

async function startServer() {
  try {
    await connectDB();
    const dbStatus = getDatabaseStatus();

    const server = app.listen(PORT, () => {
      console.log(
        `[Server] Wanderly backend listening on port ${PORT} (env: ${process.env.NODE_ENV || 'development'}, db: ${dbStatus.status})`
      );
    });

    server.on('error', (error) => {
      if (error.code === 'EADDRINUSE') {
        console.error(
          `[Server] Port ${PORT} is already in use. Stop the conflicting process or change PORT in .env.`
        );
      } else {
        console.error(`[Server] HTTP server error: ${error.message}`);
      }
      process.exit(1);
    });
  } catch (error) {
    console.error(`[Server] Failed to start: ${error.message}`);
    process.exit(1);
  }
}

startServer();

module.exports = app;
