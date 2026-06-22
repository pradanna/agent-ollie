/**
 * Tasks API Routes
 * Frontend-facing REST endpoints for the Ollie Board dashboard.
 */

const { Router } = require('express');
const {
  getTasks,
  getProjects,
  mergeProjects,
  createTask,
  updateTask,
  updateProgress,
  completeTask,
  deleteTask,
  getStats,
  analyzeTask,
} = require('../controllers/tasks.controller');

const router = Router();

// Stats
router.get('/stats',                 getStats);

// Projects list & operations
router.get('/projects',              getProjects);
router.post('/projects/merge',       mergeProjects);

// Task list & creation
router.get('/',                      getTasks);
router.post('/',                     createTask);

// Single task operations
router.patch('/:id',                 updateTask);
router.patch('/:id/progress',        updateProgress);
router.post('/:id/done',             completeTask);
router.post('/:id/analyze',          analyzeTask);
router.delete('/:id',                deleteTask);

module.exports = router;
