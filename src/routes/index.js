/**
 * Route Aggregator
 * Mounts all route modules onto the Express app.
 */

const path       = require('path');
const healthRoutes = require('./health.routes');
const agentRoutes  = require('./agent.routes');
const tasksRoutes  = require('./tasks.routes');

/**
 * Register all routes on the given Express app.
 * @param {import('express').Application} app
 */
function registerRoutes(app) {
  // Serve frontend static files from /public
  app.use(require('express').static(path.resolve(__dirname, '../../public')));

  // API routes
  app.use(healthRoutes);
  app.use('/agent',     agentRoutes);
  app.use('/api/tasks', tasksRoutes);
}

module.exports = registerRoutes;
