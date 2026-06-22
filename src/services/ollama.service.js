/**
 * Ollama Service
 * HTTP client untuk Ollama local AI API.
 * Ollama menggunakan OpenAI-compatible endpoint (/v1/chat/completions)
 * sehingga kompatibel dengan format messages yang sudah ada.
 */

const config = require('../config/app');
const logger = require('../utils/logger');

const BASE_URL    = config.ollama.baseUrl;   // default: http://localhost:11434
const DEFAULT_MODEL = config.ollama.model;   // default: llama3
const TIMEOUT_MS  = 120_000;

/**
 * Generic HTTP request helper.
 */
async function request(method, endpoint, body = null) {
  const url = `${BASE_URL}${endpoint}`;

  const options = {
    method,
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  };

  if (body) options.body = JSON.stringify(body);

  logger.debug(`Ollama ${method} ${endpoint}`, body ? { model: body.model } : undefined);

  try {
    const response = await fetch(url, options);

    if (!response.ok) {
      const errorText = await response.text().catch(() => 'Unknown error');
      throw new Error(`Ollama API error (${response.status}): ${errorText}`);
    }

    return await response.json();
  } catch (err) {
    if (err.name === 'TimeoutError' || err.code === 'ABORT_ERR') {
      throw new Error('Ollama request timed out. Apakah Ollama sudah jalan?');
    }
    if (err.cause?.code === 'ECONNREFUSED') {
      throw new Error(
        `Tidak bisa konek ke Ollama di ${BASE_URL}. Jalankan: ollama serve`
      );
    }
    throw err;
  }
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * List semua model yang tersedia di Ollama.
 * GET /api/tags
 */
async function listModels() {
  const result = await request('GET', '/api/tags');
  // Normalise ke format OpenAI-like agar controller tidak perlu berubah
  return {
    data: (result.models || []).map(m => ({
      id: m.name,
      name: m.name,
      size: m.size,
      modified_at: m.modified_at,
    })),
  };
}

/**
 * Send a chat completion request (OpenAI-compatible endpoint).
 * POST /v1/chat/completions
 *
 * @param {Array<{role: string, content: string}>} messages
 * @param {object} options - Override default parameters
 */
async function chat(messages, options = {}) {
  const body = {
    model:       options.model || DEFAULT_MODEL,
    messages,
    temperature: options.temperature ?? 0.7,
    max_tokens:  options.max_tokens ?? 2048,
    stream:      false,
  };

  return request('POST', '/v1/chat/completions', body);
}

/**
 * Pull (download) a model.
 * POST /api/pull
 */
async function pullModel(modelName) {
  return request('POST', '/api/pull', { name: modelName, stream: false });
}

/**
 * Check if Ollama is running.
 */
async function healthCheck() {
  try {
    const res = await fetch(`${BASE_URL}/`, {
      signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

module.exports = { listModels, chat, pullModel, healthCheck };
