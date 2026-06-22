/**
 * Agent Routes
 * Exposes Ollama AI and agent action endpoints.
 */

const { Router } = require('express');
const {
  getModels,
  postChat,
  postPullModel,
  getOllamaHealth,
  getSystemInfoEndpoint,
  postExecute,
} = require('../controllers/agent.controller');
const authMiddleware = require('../middlewares/auth.middleware');

const router = Router();

// ─── Ollama Model Routes ──────────────────────────────────────────────

// GET  /agent/models         — list available models
router.get('/models', getModels);

// POST /agent/models/pull    — pull (download) a model via Ollama
router.post('/models/pull', postPullModel);

// GET  /agent/ollama/health  — check Ollama connectivity
router.get('/ollama/health', getOllamaHealth);

// ─── Chat Routes ─────────────────────────────────────────────────────

// POST /agent/chat — send chat message to Ollama AI
router.post('/chat', postChat);

// ─── PC Executor Routes ──────────────────────────────────────────────

// GET  /agent/system-info — get system information
router.get('/system-info', getSystemInfoEndpoint);

// POST /agent/execute — execute PC action (auth protected)
router.post('/execute', authMiddleware, postExecute);

module.exports = router;
