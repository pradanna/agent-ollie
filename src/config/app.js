/**
 * Application Configuration
 * Centralized configuration object for the entire application.
 */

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

  // Database MySQL
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    name: process.env.DB_NAME || 'ollie_todo',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASS || '',
  },

  // Todo Scheduler
  scheduler: {
    dailyReminderHour: parseInt(process.env.DAILY_REMINDER_HOUR || '7', 10),
    dailyReminderMinute: parseInt(process.env.DAILY_REMINDER_MINUTE || '0', 10),
    weeklyPlanningDay: parseInt(process.env.WEEKLY_PLANNING_DAY || '1', 10),
    weeklyPlanningHour: parseInt(process.env.WEEKLY_PLANNING_HOUR || '7', 10),
    weeklyReviewDay: parseInt(process.env.WEEKLY_REVIEW_DAY || '0', 10),
    weeklyReviewHour: parseInt(process.env.WEEKLY_REVIEW_HOUR || '21', 10),
  },

  // Logging
  logLevel: process.env.LOG_LEVEL || 'info',

  // Brave Search
  brave: {
    apiKey: process.env.BRAVE_API_KEY || '',
  },
};

module.exports = config;
