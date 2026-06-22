/**
 * Agent Routes
 * Exposes LM Studio and agent action endpoints.
 */

const { Router } = require('express');
const {
  getModels,
  postChat,
  postLoadModel,
  postDownloadModel,
  getDownloadStatus,
  getSystemInfoEndpoint,
  postExecute,
} = require('../controllers/agent.controller');
const authMiddleware = require('../middlewares/auth.middleware');

const router = Router();

// ─── LM Studio Model Routes ─────────────────────────────────────────

// GET /agent/models — list available models
router.get('/models', getModels);

// POST /agent/models/load — load a model into memory
router.post('/models/load', postLoadModel);

// POST /agent/models/download — start model download
router.post('/models/download', postDownloadModel);

// GET /agent/models/download/status/:jobId — check download progress
router.get('/models/download/status/:jobId', getDownloadStatus);

// ─── Chat Routes ─────────────────────────────────────────────────────

// POST /agent/chat — send chat message to AI
router.post('/chat', postChat);

// ─── PC Executor Routes ──────────────────────────────────────────────

// GET /agent/system-info — get system information
router.get('/system-info', getSystemInfoEndpoint);

// POST /agent/execute — execute PC action (auth protected)
router.post('/execute', authMiddleware, postExecute);

module.exports = router;
