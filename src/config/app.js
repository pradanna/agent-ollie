/**
 * Application Configuration
 * Centralized configuration object for the entire application.
 */

const path = require('path');
require('dotenv').config();

const config = {
  // General
  env: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '4700', 10),

  // LM Studio
  lmstudio: {
    baseUrl: process.env.LMSTUDIO_BASE_URL || 'http://127.0.0.1:1234',
    defaultModel: process.env.LMSTUDIO_DEFAULT_MODEL || '',
  },

  // WhatsApp
  whatsapp: {
    ownerPhone: process.env.OWNER_PHONE || '',
    ownerId: process.env.OWNER_ID || '',
  },

  // Indodax
  indodax: {
    key: process.env.API_KEY_INDODAX || '',
    secret: process.env.API_SECRET_INDODAX || '',
  },

  // Logging
  logLevel: process.env.LOG_LEVEL || 'info',

  // Trading
  trading: {
    maxCapital: parseInt(process.env.TRADING_MAX_CAPITAL || '100000', 10),
    txSize: parseInt(process.env.TRADING_TX_SIZE || '20000', 10),
    minProfitMargin: parseFloat(process.env.TRADING_MIN_PROFIT_MARGIN || '1.015'),
    pairs: (process.env.TRADING_PAIRS || 'sun_idr').split(','),
    stopLoss: parseFloat(process.env.STOP_LOSS_PERCENT || '0.95'),
    trailingStopDistance: parseFloat(process.env.TRAILING_STOP_DISTANCE || '0.005'),
  },

  // Brave Search
  brave: {
    apiKey: process.env.BRAVE_API_KEY || '',
  },
};

module.exports = config;
