const schedule = require('node-schedule');
const fs = require('fs');
const path = require('path');
const logger = require('../../utils/logger');

const TASKS_FILE = path.resolve(__dirname, '../../../tasks.json');

// Store active jobs
const activeJobs = new Map();
let messageCallback = null;

/**
 * Initialize scheduler with a callback to send messages back to WhatsApp.
 */
function initScheduler(callback) {
  messageCallback = callback;
  loadTasks(); // Muat tugas lama saat startup
  logger.info('Scheduler initialized with message callback and task persistence');
}

/**
 * Save current tasks to file
 */
function saveTasks() {
  const data = [];
  for (const [id, taskData] of activeJobs.entries()) {
    // Simpan jika: 
    // 1. Ini Cron (string), atau 
    // 2. Ini Date dan belum lewat waktunya
    const isCron = typeof taskData.time === 'string' && taskData.time.includes('*');
    if (isCron || new Date(taskData.scheduledTime) > new Date()) {
      data.push({
        id,
        jid: taskData.jid,
        time: taskData.time,
        scheduledTime: taskData.scheduledTime,
        taskDescription: taskData.taskDescription,
        type: taskData.type
      });
    }
  }
  fs.writeFileSync(TASKS_FILE, JSON.stringify(data, null, 2));
}

/**
 * Load tasks from file
 */
function loadTasks() {
  if (!fs.existsSync(TASKS_FILE)) return;
  try {
    const data = JSON.parse(fs.readFileSync(TASKS_FILE, 'utf8'));
    data.forEach(t => {
      const isCron = typeof t.scheduledTime === 'string' && /^(\S+\s+){4,5}\S+$/.test(t.scheduledTime.trim());
      
      let job;
      if (isCron) {
        // Recurring cron task — schedule with cron string
        job = schedule.scheduleJob(t.scheduledTime, async () => {
          executeTask(t.jid, t.taskDescription, t.type, t.id);
        });
      } else {
        // One-time task — only schedule if in the future
        const scheduledTime = new Date(t.scheduledTime);
        if (scheduledTime > new Date()) {
          job = schedule.scheduleJob(scheduledTime, async () => {
            executeTask(t.jid, t.taskDescription, t.type, t.id);
          });
        }
      }

      if (job) activeJobs.set(t.id, { ...t, job });
    });
    logger.info(`Loaded ${activeJobs.size} persistent tasks.`);
  } catch (err) {
    logger.error('Gagal memuat file tugas', { error: err.message });
  }
}

async function executeTask(jid, taskDescription, type, jobId) {
  logger.info(`Firing scheduled task: ${jobId} - ${taskDescription}`);
  if (messageCallback) {
    if (type === 'reminder') {
      await messageCallback(jid, `⏰ *PENGINGAT:* ${taskDescription}`);
    } else {
      await messageCallback(jid, `⚙️ *TUGAS OTOMATIS:* Menjalankan "${taskDescription}"`);
    }
  }
  activeJobs.delete(jobId);
  saveTasks(); // Update file setelah tugas selesai
}

/**
 * Parse human readable time to Date or Cron
 */
function parseTime(timeStr) {
  if (timeStr instanceof Date) return timeStr;
  
  // Jika ini angka murni, anggap sebagai menit dari sekarang
  if (!isNaN(timeStr)) {
    const d = new Date();
    d.setMinutes(d.getMinutes() + parseInt(timeStr));
    return d;
  }

  const str = timeStr.toLowerCase();

  // Pendeteksian "setiap jam X" atau "tiap jam X"
  const recurringMatch = str.match(/(setiap|tiap)\s+jam\s+(\d+)/);
  if (recurringMatch) {
    const hour = parseInt(recurringMatch[2]);
    return `0 ${hour} * * *`; // Cron: Menit 0, Jam X, setiap hari
  }

  // Pendeteksian "X menit lagi" atau "X minutes"
  const relativeMatch = str.match(/(\d+)\s*(min|menit|hour|jam|sec|detik)/);
  if (relativeMatch) {
    const value = parseInt(relativeMatch[1]);
    const unit = relativeMatch[2];
    const d = new Date();
    if (unit.startsWith('min') || unit.startsWith('menit')) d.setMinutes(d.getMinutes() + value);
    else if (unit.startsWith('hour') || unit.startsWith('jam')) d.setHours(d.getHours() + value);
    else if (unit.startsWith('sec') || unit.startsWith('detik')) d.setSeconds(d.getSeconds() + value);
    return d;
  }

  // Deteksi Cron Pattern (biasanya ada 4-5 spasi)
  const cronRegex = /^(\S+\s+){4,5}\S+$/;
  if (cronRegex.test(timeStr)) {
    return timeStr; // Ini Cron, jangan diubah jadi Date
  }

  // Jika ini format ISO Date string
  const isoDate = new Date(timeStr);
  if (!isNaN(isoDate.getTime())) return isoDate;

  return timeStr;
}

/**
 * Schedule a one-time reminder or a recurring task.
 * @param {string} jid - WhatsApp ID of the user.
 * @param {string|Date} time - Cron string or Date object.
 * @param {string} taskDescription - What to remind/do.
 * @param {string} type - 'reminder' or 'system_action'.
 */
async function scheduleTask(jid, time, taskDescription, type = 'reminder') {
  const jobId = `job_${jid}_${Date.now()}`;
  logger.info(`🔍 Debug Scheduler: Menerima input waktu dari AI: "${time}"`);
  
  const scheduledTime = parseTime(time);
  logger.info(`🔍 Debug Scheduler: Hasil parsing: "${scheduledTime}"`);
  
  const job = schedule.scheduleJob(scheduledTime, async () => {
    await executeTask(jid, taskDescription, type, jobId);
  });

  if (job) {
    activeJobs.set(jobId, { job, jid, taskDescription, time, scheduledTime, type });
    saveTasks(); // Simpan ke file
    return {
      message: `Tugas dijadwalkan: "${taskDescription}" ✅`,
      jobId
    };
  } else {
    throw new Error('Gagal menjadwalkan tugas. Cek format waktu (Cron atau Date).');
  }
}

/**
 * List all active jobs for a user.
 */
async function listTasks(jid) {
  const tasks = [];
  for (const [id, data] of activeJobs.entries()) {
    if (id.includes(jid)) {
      tasks.push({
        id,
        description: data.taskDescription,
        nextRun: data.job.nextInvocation()
      });
    }
  }
  return tasks;
}

/**
 * Cancel a scheduled task.
 */
async function cancelTask(jobId) {
  if (activeJobs.has(jobId)) {
    activeJobs.get(jobId).job.cancel();
    activeJobs.delete(jobId);
    return { message: 'Tugas berhasil dibatalkan ❌' };
  }
  throw new Error('ID Tugas tidak ditemukan.');
}

module.exports = { initScheduler, scheduleTask, listTasks, cancelTask };
