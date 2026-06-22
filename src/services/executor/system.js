const os = require('os');
const { runCommand } = require('./terminal');

/**
 * Get comprehensive system information.
 */
function getSystemInfo() {
  const cpus = os.cpus();
  const totalMem = os.totalmem();
  const freeMem = os.freemem();
  const usedMem = totalMem - freeMem;

  return {
    hostname: os.hostname(),
    platform: `${os.platform()} ${os.arch()}`,
    osVersion: os.version(),
    uptime: formatUptime(os.uptime()),
    cpu: {
      model: cpus[0]?.model?.trim() || 'unknown',
      cores: cpus.length,
      speed: `${cpus[0]?.speed || 0} MHz`,
    },
    memory: {
      total: formatBytes(totalMem),
      used: formatBytes(usedMem),
      free: formatBytes(freeMem),
      usedPercent: ((usedMem / totalMem) * 100).toFixed(1) + '%',
    },
    network: getNetworkInfo(),
    user: os.userInfo().username,
  };
}

/**
 * Set system volume (0-100).
 */
async function setVolume(level) {
  const vol = Math.min(Math.max(parseInt(level), 0), 100);
  const psCommand = `$w = new-object -com wscript.shell; for($i=0; $i -lt 50; $i++) { $w.SendKeys([char]174) }; for($i=0; $i -lt ${Math.floor(vol / 2)}; $i++) { $w.SendKeys([char]175) }`;
  await runCommand(`powershell -c "${psCommand}"`);
  return { message: `Volume berhasil diatur ke ${vol}% 🔊` };
}

/**
 * Control media playback.
 */
async function mediaControl(action) {
  const normalizedAction = action.toLowerCase();
  const keys = { 
    play_pause: 179, 
    play: 179, 
    pause: 179,
    stop: 178, 
    next: 176, 
    previous: 177 
  };
  
  const charCode = keys[normalizedAction];
  if (!charCode) throw new Error(`Aksi media "${action}" tidak dikenal. Gunakan: play, pause, stop, next, atau previous.`);
  
  await runCommand(`powershell -c "(new-object -com wscript.shell).SendKeys([char]${charCode})"`);
  return { message: `Media ${normalizedAction} berhasil dijalankan 🎵` };
}

/**
 * Search and Play Music (YouTube focus).
 */
async function playMusic(query) {
  if (!query) throw new Error('Query musik tidak boleh kosong.');
  
  const encodedQuery = encodeURIComponent(query);
  const url = `https://www.youtube.com/results?search_query=${encodedQuery}`;
  
  // Gunakan kutip ganda untuk handle '&' di shell Windows
  // 'start "" "URL"' adalah cara paling aman di CMD/PowerShell
  await runCommand(`start "" "${url}"`);
  
  // Tunggu loading (5 detik) lalu coba tekan ENTER untuk play hasil pertama
  await new Promise(r => setTimeout(r, 5000));
  await runCommand(`powershell -c "(new-object -com wscript.shell).SendKeys('{ENTER}')"`);
  
  return { message: `Mencari dan memutar "${query}" di YouTube 🎵▶️` };
}

// Helpers
function formatBytes(bytes) {
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0, v = bytes;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(1)} ${units[i]}`;
}

function formatUptime(seconds) {
  const h = Math.floor(seconds / 3600), m = Math.floor((seconds % 3600) / 60), s = Math.floor(seconds % 60);
  return `${h}h ${m}m ${s}s`;
}

function getNetworkInfo() {
  const interfaces = os.networkInterfaces();
  const res = {};
  for (const [n, a] of Object.entries(interfaces)) {
    const ipv4 = a.find((v) => v.family === 'IPv4' && !v.internal);
    if (ipv4) res[n] = ipv4.address;
  }
  return res;
}

module.exports = { getSystemInfo, setVolume, mediaControl, playMusic };
