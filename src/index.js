/**
 * Agent Ollie — Entry Point (Todo Edition)
 * Bootstraps the Express server, database, and WhatsApp connection.
 */

const express = require('express');
const cors    = require('cors');
const config  = require('./config/app');
const logger  = require('./utils/logger');
const requestLogger = require('./middlewares/logger.middleware');
const { apiLimiter } = require('./middlewares/rateLimit.middleware');
const registerRoutes = require('./routes');
const { initDatabase } = require('./database/db');
const { initWhatsApp } = require('./services/whatsapp.service');
const ollamaService    = require('./services/ollama.service');

// ─── App Initialization ───────────────────────────────────────────────────────

const app = express();

// ─── Global Middleware ────────────────────────────────────────────────────────

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(requestLogger);
app.use(apiLimiter);

// ─── Routes ───────────────────────────────────────────────────────────────────

registerRoutes(app);

// ─── 404 Handler ─────────────────────────────────────────────────────────────

app.use((_req, res) => {
  res.status(404).json({ status: 'error', message: 'Route not found' });
});

// ─── Global Error Handler ─────────────────────────────────────────────────────

app.use((err, _req, res, _next) => {
  logger.error('Unhandled error', { message: err.message, stack: err.stack });
  res.status(500).json({
    status: 'error',
    message: config.env === 'development' ? err.message : 'Internal server error',
  });
});

// ─── Start Server ─────────────────────────────────────────────────────────────

app.listen(config.port, async () => {
  logger.info(`🤖 Agent Ollie (Todo Edition) is running`);
  logger.info(`   Environment : ${config.env}`);
  logger.info(`   Port        : ${config.port}`);
  logger.info(`   Ollama      : ${config.ollama.baseUrl}`);
  logger.info(`   Model       : ${config.ollama.model}`);
  logger.info(`   Health Check: http://localhost:${config.port}/health`);

  // Check Ollama
  const ollamaOk = await ollamaService.healthCheck();
  if (ollamaOk) {
    logger.info(`   ✅ Ollama   : Connected`);
  } else {
    logger.warn(`   ⚠️  Ollama  : Not reachable at ${config.ollama.baseUrl} — jalankan: ollama serve`);
  }

  // Initialize Database
  try {
    await initDatabase();
  } catch (err) {
    logger.error('Database init failed — run migrations first!', { error: err.message });
    logger.warn('💡 Jalankan: node src/database/migrate.js');
  }

  // Initialize WhatsApp
  initWhatsApp().catch((err) => {
    logger.error('WhatsApp initialization failed', { message: err.message });
  });
});

// ─── Unhandled Error Catchers ─────────────────────────────────────────────────

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled Promise Rejection', { reason: String(reason) });
});

process.on('uncaughtException', (err) => {
  logger.error('Uncaught Exception', { message: err.message, stack: err.stack });
});

module.exports = app;
