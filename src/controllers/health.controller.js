/**
 * Health Controller
 * Returns server health information: status, uptime, memory, environment.
 */

const os = require('os');
const config = require('../config/app');
const { getStatus: getWhatsAppStatus } = require('../services/whatsapp.service');

/**
 * GET /health
 * Returns comprehensive server health data.
 */
function getHealth(_req, res) {
  const memUsage = process.memoryUsage();
  const totalMem = os.totalmem();
  const freeMem = os.freemem();

  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    environment: config.env,
    uptime: {
      seconds: Math.floor(process.uptime()),
      formatted: formatUptime(process.uptime()),
    },
    memory: {
      process: {
        rss: formatBytes(memUsage.rss),
        heapUsed: formatBytes(memUsage.heapUsed),
        heapTotal: formatBytes(memUsage.heapTotal),
      },
      system: {
        total: formatBytes(totalMem),
        free: formatBytes(freeMem),
        usedPercent: ((1 - freeMem / totalMem) * 100).toFixed(1) + '%',
      },
    },
    cpu: {
      model: os.cpus()[0]?.model || 'unknown',
      cores: os.cpus().length,
      loadAvg: os.loadavg(),
    },
    platform: {
      os: os.platform(),
      arch: os.arch(),
      hostname: os.hostname(),
      nodeVersion: process.version,
    },
    services: {
      lmstudio: config.lmstudio.baseUrl,
      whatsapp: getWhatsAppStatus(),
    },
  });
}

/**
 * Format bytes to human-readable string.
 */
function formatBytes(bytes) {
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let value = bytes;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  return `${value.toFixed(1)} ${units[i]}`;
}

/**
 * Format seconds to human-readable uptime string.
 */
function formatUptime(seconds) {
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);

  const parts = [];
  if (d > 0) parts.push(`${d}d`);
  if (h > 0) parts.push(`${h}h`);
  if (m > 0) parts.push(`${m}m`);
  parts.push(`${s}s`);

  return parts.join(' ');
}

module.exports = { getHealth };
