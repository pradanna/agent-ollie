/**
 * Agent Controller
 * Handles agent-related HTTP endpoints: models, chat, model loading, PC execution.
 */

const lmstudioService = require('../services/lmstudio.service');
const executor = require('../services/executor.service');
const { buildMessages } = require('../utils/prompt');
const logger = require('../utils/logger');

/**
 * GET /agent/models
 * List all available models from LM Studio.
 */
async function getModels(_req, res) {
  try {
    const result = await lmstudioService.listModels();
    res.json({ status: 'ok', data: result });
  } catch (err) {
    logger.error('Failed to list models', { message: err.message });
    res.status(502).json({
      status: 'error',
      message: err.message,
    });
  }
}

/**
 * POST /agent/chat
 * Send a chat message to LM Studio and return the AI response.
 * Body: { message: string, history?: array }
 */
async function postChat(req, res) {
  const { message, history } = req.body;

  if (!message || typeof message !== 'string') {
    return res.status(400).json({
      status: 'error',
      message: 'Field "message" is required and must be a string.',
    });
  }

  try {
    const messages = buildMessages(message, history || []);
    const result = await lmstudioService.chat(messages);

    // Extract assistant reply
    const reply = result?.choices?.[0]?.message?.content || null;

    res.json({
      status: 'ok',
      data: {
        reply,
        raw: result,
      },
    });
  } catch (err) {
    logger.error('Chat request failed', { message: err.message });
    res.status(502).json({
      status: 'error',
      message: err.message,
    });
  }
}

/**
 * POST /agent/models/load
 * Load a model into LM Studio memory.
 * Body: { model: string }
 */
async function postLoadModel(req, res) {
  const { model } = req.body;

  if (!model || typeof model !== 'string') {
    return res.status(400).json({
      status: 'error',
      message: 'Field "model" is required and must be a string.',
    });
  }

  try {
    const result = await lmstudioService.loadModel(model);
    res.json({ status: 'ok', data: result });
  } catch (err) {
    logger.error('Failed to load model', { message: err.message });
    res.status(502).json({
      status: 'error',
      message: err.message,
    });
  }
}

/**
 * POST /agent/models/download
 * Start downloading a model.
 * Body: { model: string }
 */
async function postDownloadModel(req, res) {
  const { model } = req.body;

  if (!model || typeof model !== 'string') {
    return res.status(400).json({
      status: 'error',
      message: 'Field "model" is required and must be a string.',
    });
  }

  try {
    const result = await lmstudioService.downloadModel(model);
    res.json({ status: 'ok', data: result });
  } catch (err) {
    logger.error('Failed to download model', { message: err.message });
    res.status(502).json({
      status: 'error',
      message: err.message,
    });
  }
}

/**
 * GET /agent/models/download/status/:jobId
 * Check download status.
 */
async function getDownloadStatus(req, res) {
  const { jobId } = req.params;

  try {
    const result = await lmstudioService.getDownloadStatus(jobId);
    res.json({ status: 'ok', data: result });
  } catch (err) {
    logger.error('Failed to get download status', { message: err.message });
    res.status(502).json({
      status: 'error',
      message: err.message,
    });
  }
}

/**
 * GET /agent/system-info
 * Returns comprehensive system information.
 */
function getSystemInfoEndpoint(_req, res) {
  try {
    const info = executor.getSystemInfo();
    res.json({ status: 'ok', data: info });
  } catch (err) {
    logger.error('Failed to get system info', { message: err.message });
    res.status(500).json({ status: 'error', message: err.message });
  }
}

/**
 * POST /agent/execute
 * Execute a PC action.
 * Body: { action: string, params: object }
 */
async function postExecute(req, res) {
  const { action, params } = req.body;

  if (!action || typeof action !== 'string') {
    return res.status(400).json({
      status: 'error',
      message: 'Field "action" is required and must be a string.',
    });
  }

  try {
    let result;

    switch (action) {
      case 'open_app':
        result = await executor.openApp(params?.app || '');
        break;
      case 'run_command':
        result = await executor.runCommand(params?.cmd || '');
        break;
      case 'system_info':
        result = executor.getSystemInfo();
        break;
      case 'screenshot':
        result = await executor.takeScreenshot();
        break;
      case 'open_url':
        result = await executor.openUrl(params?.url || '');
        break;
      case 'read_file':
        result = await executor.readFile(params?.path || '');
        break;
      case 'write_file':
        result = await executor.writeFile(params?.path || '', params?.content || '');
        break;
      case 'list_dir':
        result = await executor.listDirectory(params?.path || '');
        break;
      default:
        return res.status(400).json({
          status: 'error',
          message: `Aksi "${action}" tidak dikenali.`,
        });
    }

    logger.info(`Action executed: ${action}`, params);
    res.json({ status: 'ok', action, data: result });
  } catch (err) {
    logger.error(`Action failed: ${action}`, { message: err.message });
    res.status(400).json({
      status: 'error',
      action,
      message: err.message,
    });
  }
}

module.exports = {
  getModels,
  postChat,
  postLoadModel,
  postDownloadModel,
  getDownloadStatus,
  getSystemInfoEndpoint,
  postExecute,
};
