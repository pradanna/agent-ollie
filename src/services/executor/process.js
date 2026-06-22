const { exec } = require('child_process');
const whitelist = require('../../config/whitelist');
const { runCommand } = require('./terminal');

/**
 * Open an application by name.
 */
async function openApp(appName) {
  const key = appName.toLowerCase().replace(/\s/g, '');
  const app = whitelist.apps[key];

  if (!app) {
    const available = Object.keys(whitelist.apps).join(', ');
    throw new Error(`Aplikasi "${appName}" tidak ditemukan. Tersedia: ${available}`);
  }

  return new Promise((resolve, reject) => {
    exec(app.cmd, { timeout: 10_000 }, (error) => {
      if (error) {
        reject(new Error(`Gagal membuka ${app.description}: ${error.message}`));
        return;
      }
      resolve({ message: `${app.description} berhasil dibuka ✅` });
    });
  });
}

/**
 * Force close an application.
 */
async function killProcess(procName) {
  const name = procName.toLowerCase().endsWith('.exe') ? procName : `${procName}.exe`;
  await runCommand(`taskkill /F /IM ${name} /T`);
  return { message: `Aplikasi ${name} berhasil dimatikan 🛑` };
}

module.exports = { openApp, killProcess };
