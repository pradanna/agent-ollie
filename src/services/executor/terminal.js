const { exec } = require('child_process');
const whitelist = require('../../config/whitelist');
const logger = require('../../utils/logger');

/**
 * Run a terminal command with whitelist validation.
 */
async function runCommand(cmd) {
  if (!whitelist.isCommandAllowed(cmd)) {
    throw new Error(`Perintah ditolak: "${cmd}" tidak ada di whitelist.`);
  }

  return new Promise((resolve, reject) => {
    exec(cmd, { timeout: 30_000, maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) {
        logger.error(`Command failed: ${cmd}`, { message: error.message });
        reject(new Error(`Command gagal: ${error.message}`));
        return;
      }
      resolve({ stdout: stdout.trim(), stderr: stderr.trim() });
    });
  });
}

module.exports = { runCommand };
