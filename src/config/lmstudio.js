/**
 * LM Studio Configuration
 * Centralises all LM Studio API settings.
 */

const config = require('./app');

const lmstudioConfig = {
  baseUrl: config.lmstudio.baseUrl,
  defaultModel: config.lmstudio.defaultModel,

  // API endpoints
  endpoints: {
    models: '/api/v1/models',
    chat: '/v1/chat/completions',
    loadModel: '/api/v1/models/load',
    downloadModel: '/api/v1/models/download',
    downloadStatus: '/api/v1/models/download/status', // append /:job_id
  },

  // Default chat parameters
  chatDefaults: {
    temperature: 0.7,
    max_tokens: 2048,
    stream: false,
  },

  // Request timeout in ms
  timeout: 120_000,
};

module.exports = lmstudioConfig;
