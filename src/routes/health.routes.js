/**
 * Health Routes
 * Exposes server health and status endpoints.
 */

const { Router } = require('express');
const { getHealth } = require('../controllers/health.controller');

const router = Router();

// GET /health — server health check
router.get('/health', getHealth);

module.exports = router;
