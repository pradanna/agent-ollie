/**
 * Rate Limit Middleware
 * Prevents API abuse via request rate limiting.
 */

const rateLimit = require('express-rate-limit');

/**
 * General API rate limiter.
 * 100 requests per 15 minutes per IP.
 */
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 'error',
    message: 'Terlalu banyak request. Coba lagi nanti.',
  },
});

/**
 * Stricter limiter for sensitive endpoints (execute, chat).
 * 30 requests per 15 minutes per IP.
 */
const strictLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 'error',
    message: 'Rate limit exceeded untuk endpoint ini.',
  },
});

module.exports = { apiLimiter, strictLimiter };
