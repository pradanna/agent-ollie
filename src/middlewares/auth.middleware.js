/**
 * Auth Middleware
 * Verifies that requests come from an authorised source.
 * Used for API endpoints that trigger PC actions.
 */

const config = require('../config/app');
const logger = require('../utils/logger');

/**
 * Simple API key / local-only auth middleware.
 * In development, only allows requests from localhost.
 * In production, checks for API key header.
 */
function authMiddleware(req, res, next) {
  // Always allow localhost in development
  if (config.env === 'development') {
    const ip = req.ip || req.connection.remoteAddress;
    const isLocal =
      ip === '127.0.0.1' ||
      ip === '::1' ||
      ip === '::ffff:127.0.0.1' ||
      ip === 'localhost';

    if (isLocal) {
      return next();
    }
  }

  // Check API key for non-local requests
  const apiKey = req.headers['x-api-key'];
  const expectedKey = process.env.API_KEY;

  if (!expectedKey) {
    logger.warn('API_KEY not configured — rejecting external request');
    return res.status(403).json({
      status: 'error',
      message: 'Access denied. API_KEY not configured on server.',
    });
  }

  if (apiKey !== expectedKey) {
    logger.warn('Invalid API key attempt', { ip: req.ip });
    return res.status(401).json({
      status: 'error',
      message: 'Invalid or missing API key.',
    });
  }

  next();
}

module.exports = authMiddleware;
