/**
 * Logger Middleware
 * Logs every incoming HTTP request with method, URL, status, and response time.
 */

const morgan = require('morgan');
const logger = require('../utils/logger');

/**
 * Custom Morgan stream that routes access logs through our logger.
 */
const stream = {
  write: (message) => {
    // Remove trailing newline that Morgan adds
    logger.info(message.trim());
  },
};

/**
 * Morgan format: method url status response-time ms
 * Example: GET /health 200 3.215 ms
 */
const requestLogger = morgan(':method :url :status :response-time ms', { stream });

module.exports = requestLogger;
