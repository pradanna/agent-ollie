/**
 * Tasks Controller
 * REST API endpoints for the frontend dashboard.
 */

const todoService = require('../services/todo.service');
const logger = require('../utils/logger');

// ─── Tasks CRUD ───────────────────────────────────────────────────────────────

/**
 * GET /api/tasks
 * Query params: quadrant, status, filter (today|week|all)
 */
async function getTasks(req, res) {
  try {
    const { quadrant, status, filter, category, project } = req.query;
    let tasks;

    if (filter === 'inbox') {
      const opts = {};
      if (status) opts.status = status;
      if (category) opts.category = category;
      if (project) opts.project = project;
      opts.includeAll = req.query.includeAll === 'true';
      tasks = await todoService.getInboxTasks(opts);
    } else if (filter === 'today') {
      tasks = await todoService.getDailyTasks();
    } else if (filter === 'completed_today') {
      const opts = {};
      if (category) opts.category = category;
      if (project)  opts.project  = project;
      tasks = await todoService.getTasksCompletedToday(opts);
    } else if (filter === 'week') {
      tasks = await todoService.getWeeklyTasks();
    } else {
      const opts = {};
      if (quadrant !== undefined) opts.quadrant = Number(quadrant);
      if (status)   opts.status   = status;
      if (category) opts.category = category;
      if (project)  opts.project  = project;
      if (!status)  opts.includeAll = req.query.includeAll === 'true';
      tasks = await todoService.listTasks(opts);
    }

    res.json({ status: 'ok', data: tasks });
  } catch (err) {
    logger.error('getTasks failed', { error: err.message });
    res.status(500).json({ status: 'error', message: err.message });
  }
}

/**
 * POST /api/tasks
 * Body: { title, description?, quadrant, category?, due_date?, notes? }
 */
async function createTask(req, res) {
  try {
    const task = await todoService.createTask(req.body);
    res.status(201).json({ status: 'ok', data: task });
  } catch (err) {
    logger.error('createTask failed', { error: err.message });
    res.status(400).json({ status: 'error', message: err.message });
  }
}

/**
 * PATCH /api/tasks/:id
 * Body: any updatable fields
 */
async function updateTask(req, res) {
  try {
    const id   = Number(req.params.id);
    const task = await todoService.updateTask(id, req.body);
    if (!task) return res.status(404).json({ status: 'error', message: 'Task not found' });
    res.json({ status: 'ok', data: task });
  } catch (err) {
    logger.error('updateTask failed', { error: err.message });
    res.status(400).json({ status: 'error', message: err.message });
  }
}

/**
 * PATCH /api/tasks/:id/progress
 * Body: { progress: 0-100 }
 */
async function updateProgress(req, res) {
  try {
    const id       = Number(req.params.id);
    const progress = Number(req.body.progress ?? 0);
    const task     = await todoService.updateProgress(id, progress);
    if (!task) return res.status(404).json({ status: 'error', message: 'Task not found' });
    res.json({ status: 'ok', data: task });
  } catch (err) {
    logger.error('updateProgress failed', { error: err.message });
    res.status(400).json({ status: 'error', message: err.message });
  }
}

/**
 * POST /api/tasks/:id/done
 * Mark a task as completed.
 */
async function completeTask(req, res) {
  try {
    const id   = Number(req.params.id);
    const task = await todoService.completeTask(id);
    if (!task) return res.status(404).json({ status: 'error', message: 'Task not found' });
    res.json({ status: 'ok', data: task });
  } catch (err) {
    logger.error('completeTask failed', { error: err.message });
    res.status(400).json({ status: 'error', message: err.message });
  }
}

/**
 * DELETE /api/tasks/:id
 */
async function deleteTask(req, res) {
  try {
    const id = Number(req.params.id);
    await todoService.deleteTask(id);
    res.json({ status: 'ok', message: `Task #${id} deleted` });
  } catch (err) {
    logger.error('deleteTask failed', { error: err.message });
    res.status(400).json({ status: 'error', message: err.message });
  }
}

// ─── AI Auto-classification ──────────────────────────────────────────────────

/**
 * POST /api/tasks/:id/analyze
 * Let Agent Ollie automatically classify the task.
 */
async function analyzeTask(req, res) {
  try {
    const id = Number(req.params.id);
    const task = await todoService.analyzeAndProcessTask(id);
    res.json({ status: 'ok', data: task });
  } catch (err) {
    logger.error('analyzeTask failed', { error: err.message });
    res.status(500).json({ status: 'error', message: err.message });
  }
}

/**
 * GET /api/stats?scope=today|week|all
 */
async function getStats(req, res) {
  try {
    const scope = req.query.scope || 'week';
    const stats = await todoService.getStats(scope);
    res.json({ status: 'ok', data: stats });
  } catch (err) {
    logger.error('getStats failed', { error: err.message });
    res.status(500).json({ status: 'error', message: err.message });
  }
}

async function getProjects(req, res) {
  try {
    const projects = await todoService.getProjectList();
    res.json({ status: 'ok', data: projects });
  } catch (err) {
    logger.error('getProjects failed', { error: err.message });
    res.status(500).json({ status: 'error', message: err.message });
  }
}

async function mergeProjects(req, res) {
  try {
    const { source, target } = req.body;
    const result = await todoService.mergeProjects(source, target);
    res.json({ status: 'ok', data: result });
  } catch (err) {
    logger.error('mergeProjects failed', { error: err.message });
    res.status(400).json({ status: 'error', message: err.message });
  }
}

module.exports = {
  getTasks,
  createTask,
  updateTask,
  updateProgress,
  completeTask,
  deleteTask,
  getStats,
  analyzeTask,
  getProjects,
  mergeProjects,
};
