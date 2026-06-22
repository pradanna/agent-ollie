/**
 * Todo Scheduler
 * Automated daily and weekly notifications via WhatsApp.
 *
 * Schedule defaults (configurable via .env):
 *  - Daily reminder : setiap pagi jam 07:00 WIB
 *  - Weekly planning: Senin jam 07:00 WIB
 *  - Weekly review  : Minggu jam 21:00 WIB
 */

const schedule = require('node-schedule');
const config   = require('../config/app');
const logger   = require('../utils/logger');
const todoService = require('./todo.service');

let _sendMessage = null; // callback injected from whatsapp.service
let _ownerJid    = null;

const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const MONTH_NAMES = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];

// ─── Formatting Helpers ───────────────────────────────────────────────────────

function todayLabel() {
  const now = new Date();
  return `${DAY_NAMES[now.getDay()]}, ${now.getDate()} ${MONTH_NAMES[now.getMonth()]} ${now.getFullYear()}`;
}

// ─── Notification Builders ────────────────────────────────────────────────────

async function buildDailyReminder() {
  const tasks = await todoService.getDailyTasks();
  const title = `🌅 *Selamat Pagi, Kapten!*\n📅 ${todayLabel()}`;
  let msg = todoService.formatTaskList(tasks, title);

  // Find tasks due today (Jakarta local date)
  const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
  const todayTasks = tasks.filter(t => {
    if (!t.due_date) return false;
    const taskDateStr = (t.due_date instanceof Date)
      ? t.due_date.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' })
      : t.due_date.split('T')[0];
    return taskDateStr === todayStr;
  });

  if (todayTasks.length > 0) {
    let todayList = `\n\n⚠️ *TENGGAT WAKTU HARI INI:*\n`;
    for (const t of todayTasks) {
      const timeStr = t.due_time ? ` (Jam ${t.due_time.substring(0, 5)})` : '';
      todayList += `  • [${t.id}] ${t.title}${timeStr}\n`;
    }
    msg = msg + todayList;
  }

  return msg;
}

async function buildWeeklyPlanning() {
  const tasks = await todoService.getWeeklyTasks();
  const stats = await todoService.getStats('week');

  const header = `📅 *Weekly Planning*\n${todayLabel()}\n\n`;
  const statsMsg = todoService.formatStats(stats, '📊 Status Minggu Ini');
  const taskList = todoService.formatTaskList(tasks.filter(t => t.status !== 'done'), '\n\n📋 Task Aktif Minggu Ini');

  return (
    header +
    `_Semangat minggu baru, Kapten! Yuk rencanakan minggu ini dengan bijak._\n\n` +
    statsMsg +
    taskList +
    `\n\n💡 *Tips:* Fokus di Q2 untuk pertumbuhan jangka panjang!`
  );
}

async function buildWeeklyReview() {
  const stats = await todoService.getStats('week');
  const allWeekTasks = await todoService.getWeeklyTasks();
  const doneTasks = allWeekTasks.filter(t => t.status === 'done');
  const pendingTasks = allWeekTasks.filter(t => t.status !== 'done' && t.status !== 'cancelled');

  let msg = `🌙 *Weekly Review*\n${todayLabel()}\n\n`;
  msg += todoService.formatStats(stats, '📊 Rekap Minggu Ini');

  if (doneTasks.length > 0) {
    msg += `\n\n✅ *Task Selesai Minggu Ini (${doneTasks.length}):*\n`;
    for (const t of doneTasks) msg += `  • ${t.title}\n`;
  }

  if (pendingTasks.length > 0) {
    msg += `\n\n⏳ *Belum Selesai (${pendingTasks.length}):*\n`;
    for (const t of pendingTasks) msg += `  • [${t.id}] ${t.title}\n`;
  }

  msg += `\n\n🙏 _Istirahat yang cukup. Sampai minggu depan, Kapten!_`;
  return msg;
}

// ─── Scheduler ────────────────────────────────────────────────────────────────

/**
 * Initialize the todo scheduler.
 * @param {Function} sendMessageFn - async (jid, text) => void
 * @param {string}   ownerJid      - WhatsApp JID of the owner
 */
function startTodoScheduler(sendMessageFn, ownerJid) {
  _sendMessage = sendMessageFn;
  _ownerJid    = ownerJid;

  const { dailyReminderHour, dailyReminderMinute, weeklyPlanningDay,
          weeklyPlanningHour, weeklyReviewDay, weeklyReviewHour } = config.scheduler;

  // ── Daily Reminder ──────────────────────────────────────────────────────────
  // Runs every day at configured hour:minute (WIB)
  schedule.scheduleJob(
    { hour: dailyReminderHour, minute: dailyReminderMinute, tz: 'Asia/Jakarta' },
    async () => {
      logger.info('⏰ Scheduler: Daily reminder triggered');
      try {
        const msg = await buildDailyReminder();
        await _sendMessage(_ownerJid, msg);
      } catch (err) {
        logger.error('Daily reminder failed', { error: err.message });
      }
    }
  );

  // ── Due Time Alert (runs every minute) ───────────────────────────────────────
  schedule.scheduleJob(
    '* * * * *',
    async () => {
      const now = new Date();
      const dateStr = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
      const timeStr = now.toLocaleTimeString('en-US', {
        timeZone: 'Asia/Jakarta',
        hour12: false,
        hour: '2-digit',
        minute: '2-digit'
      });

      try {
        const tasks = await todoService.getTasksDueAt(dateStr, timeStr);
        if (tasks && tasks.length > 0) {
          logger.info(`⏰ Scheduler: Found ${tasks.length} task(s) due at ${timeStr}`);
          for (const task of tasks) {
            const timeFormatted = task.due_time.substring(0, 5);
            const msg = `🔔 *PENGINGAT DEADLINE* 🔔\n\nHalo Kapten, task berikut memiliki tenggat waktu sekarang:\n\n*[${task.id}]* ${task.title}\n⏰ Jam: ${timeFormatted} WIB\n\nYuk segera diselesaikan! 💪`;
            await _sendMessage(_ownerJid, msg);
          }
        }
      } catch (err) {
        logger.error('Due time alert check failed', { error: err.message });
      }
    }
  );

  // ── Weekly Planning (default: Senin 07:00) ──────────────────────────────────
  schedule.scheduleJob(
    { dayOfWeek: weeklyPlanningDay, hour: weeklyPlanningHour, minute: 0, tz: 'Asia/Jakarta' },
    async () => {
      logger.info('⏰ Scheduler: Weekly planning triggered');
      try {
        const msg = await buildWeeklyPlanning();
        await _sendMessage(_ownerJid, msg);
      } catch (err) {
        logger.error('Weekly planning failed', { error: err.message });
      }
    }
  );

  // ── Weekly Review (default: Minggu 21:00) ───────────────────────────────────
  schedule.scheduleJob(
    { dayOfWeek: weeklyReviewDay, hour: weeklyReviewHour, minute: 0, tz: 'Asia/Jakarta' },
    async () => {
      logger.info('⏰ Scheduler: Weekly review triggered');
      try {
        const msg = await buildWeeklyReview();
        await _sendMessage(_ownerJid, msg);
      } catch (err) {
        logger.error('Weekly review failed', { error: err.message });
      }
    }
  );

  logger.info(`📅 Todo Scheduler initialized:`);
  logger.info(`   Daily reminder   : ${String(dailyReminderHour).padStart(2,'0')}:${String(dailyReminderMinute).padStart(2,'0')} WIB`);
  logger.info(`   Weekly planning  : ${DAY_NAMES[weeklyPlanningDay]} ${String(weeklyPlanningHour).padStart(2,'0')}:00 WIB`);
  logger.info(`   Weekly review    : ${DAY_NAMES[weeklyReviewDay]} ${String(weeklyReviewHour).padStart(2,'0')}:00 WIB`);
}

module.exports = { startTodoScheduler };
