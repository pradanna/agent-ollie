/**
 * Route Aggregator
 * Mounts all route modules onto the Express app.
 */

const healthRoutes = require('./health.routes');
const agentRoutes = require('./agent.routes');

/**
 * Register all routes on the given Express app.
 * @param {import('express').Application} app
 */
function registerRoutes(app) {
  app.use(healthRoutes);
  app.use('/agent', agentRoutes);
}

module.exports = registerRoutes;
