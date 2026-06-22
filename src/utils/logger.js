/**
 * Logger Utility
 * Simple logger that writes to both console and file.
 * Supports log levels: error, warn, info, debug.
 */

const fs = require('fs');
const path = require('path');

const LOG_DIR = path.resolve(__dirname, '../../logs');
const LOG_FILE = path.join(LOG_DIR, 'app.log');
const ERROR_LOG_FILE = path.join(LOG_DIR, 'error.log');

// Ensure logs directory exists
if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

const LOG_LEVELS = {
  error: 0,
  warn: 1,
  info: 2,
  debug: 3,
};

const currentLevel = LOG_LEVELS[process.env.LOG_LEVEL] ?? LOG_LEVELS.info;

/**
 * Format a log entry with timestamp, level, and message.
 */
function formatEntry(level, message, data) {
  const timestamp = new Date().toISOString();
  const base = `[${timestamp}] [${level.toUpperCase()}] ${message}`;
  if (data !== undefined) {
    const serialized = typeof data === 'object' ? JSON.stringify(data, null, 2) : String(data);
    return `${base}\n${serialized}`;
  }
  return base;
}

/**
 * Append a log line to a file (non-blocking).
 */
function writeToFile(filePath, entry) {
  fs.appendFile(filePath, entry + '\n', (err) => {
    if (err) {
      // Fallback: stderr — avoid recursion
      process.stderr.write(`[LOGGER] Failed to write to ${filePath}: ${err.message}\n`);
    }
  });
}

/**
 * Core log function.
 */
function log(level, message, data) {
  if (LOG_LEVELS[level] === undefined) return;
  if (LOG_LEVELS[level] > currentLevel) return;

  const entry = formatEntry(level, message, data);

  // Console output with colour
  const colours = {
    error: '\x1b[31m',   // red
    warn: '\x1b[33m',    // yellow
    info: '\x1b[36m',    // cyan
    debug: '\x1b[90m',   // grey
  };
  const reset = '\x1b[0m';
  console.log(`${colours[level] || ''}${entry}${reset}`);

  // File output
  writeToFile(LOG_FILE, entry);
  if (level === 'error') {
    writeToFile(ERROR_LOG_FILE, entry);
  }
}

const logger = {
  error: (message, data) => log('error', message, data),
  warn: (message, data) => log('warn', message, data),
  info: (message, data) => log('info', message, data),
  debug: (message, data) => log('debug', message, data),
};

module.exports = logger;
