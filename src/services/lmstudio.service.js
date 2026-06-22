/**
 * LM Studio Service
 * HTTP client for all LM Studio local API interactions.
 */

const lmConfig = require('../config/lmstudio');
const logger = require('../utils/logger');

/**
 * Generic request helper with timeout and error handling.
 */
async function request(method, endpoint, body = null) {
  const url = `${lmConfig.baseUrl}${endpoint}`;

  const options = {
    method,
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(lmConfig.timeout),
  };

  if (body) {
    options.body = JSON.stringify(body);
  }

  logger.debug(`LMStudio ${method} ${endpoint}`, body ? { body } : undefined);

  try {
    const response = await fetch(url, options);

    if (!response.ok) {
      const errorText = await response.text().catch(() => 'Unknown error');
      throw new Error(`LM Studio API error (${response.status}): ${errorText}`);
    }

    return await response.json();
  } catch (err) {
    if (err.name === 'TimeoutError' || err.code === 'ABORT_ERR') {
      throw new Error('LM Studio request timed out. Is LM Studio running?');
    }
    if (err.cause?.code === 'ECONNREFUSED') {
      throw new Error(
        `Cannot connect to LM Studio at ${lmConfig.baseUrl}. Make sure LM Studio is running.`
      );
    }
    throw err;
  }
}

// ─── Public API ──────────────────────────────────────────────────────

/**
 * List all available models.
 * GET /api/v1/models
 */
async function listModels() {
  return request('GET', lmConfig.endpoints.models);
}

/**
 * Send a chat completion request.
 * POST /api/v1/chat
 *
 * @param {Array<{role: string, content: string}>} messages - Chat messages array
 * @param {object} [options] - Override default chat parameters
 */
async function chat(messages, options = {}) {
  const body = {
    messages,
    temperature: options.temperature ?? lmConfig.chatDefaults.temperature,
    max_tokens: options.max_tokens ?? lmConfig.chatDefaults.max_tokens,
    stream: options.stream ?? lmConfig.chatDefaults.stream,
  };

  // Attach model if specified
  if (options.model || lmConfig.defaultModel) {
    body.model = options.model || lmConfig.defaultModel;
  }

  return request('POST', lmConfig.endpoints.chat, body);
}

/**
 * Load a specific model into memory.
 * POST /api/v1/models/load
 *
 * @param {string} modelId - The model identifier to load
 */
async function loadModel(modelId) {
  return request('POST', lmConfig.endpoints.loadModel, { model: modelId });
}

/**
 * Start downloading a model.
 * POST /api/v1/models/download
 *
 * @param {string} modelId - The model identifier to download
 */
async function downloadModel(modelId) {
  return request('POST', lmConfig.endpoints.downloadModel, { model: modelId });
}

/**
 * Check the status of a model download.
 * GET /api/v1/models/download/status/:job_id
 *
 * @param {string} jobId - The download job ID
 */
async function getDownloadStatus(jobId) {
  return request('GET', `${lmConfig.endpoints.downloadStatus}/${jobId}`);
}

module.exports = {
  listModels,
  chat,
  loadModel,
  downloadModel,
  getDownloadStatus,
};
