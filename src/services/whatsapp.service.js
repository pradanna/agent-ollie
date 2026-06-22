/**
 * WhatsApp Service — Agent Ollie Todo Edition
 * Handles WhatsApp connection (Baileys) and message routing for todo commands.
 */

const {
  default: makeWASocket,
  DisconnectReason,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
} = require('@whiskeysockets/baileys');
const { Boom }   = require('@hapi/boom');
const path       = require('path');
const logger     = require('../utils/logger');
const qrcode     = require('qrcode-terminal');
const ollama     = require('./ollama.service');
const todoService = require('./todo.service');
const { startTodoScheduler } = require('./todo.scheduler');
const { buildMessages }   = require('../prompts/chat.prompt');
const { parseTodoCommand, parseAIResponse } = require('../utils/todo.parser');
const { whatsapp } = require('../config/app');

const OWNER_PHONE = whatsapp.ownerPhone.toString().trim();
const OWNER_ID    = whatsapp.ownerId.toString().trim();

let sock             = null;
let connectionStatus = 'disconnected';
let isConnecting     = false;

// Conversation memory (in-memory, per JID)
const conversationHistory = new Map();
const MAX_HISTORY = 20;

// Rate limiting
const lastMessageTime = new Map();
const RATE_LIMIT_MS   = 2000;

// ─── Connection ───────────────────────────────────────────────────────────────

async function initWhatsApp() {
  if (isConnecting) return;
  isConnecting = true;

  if (sock) {
    sock.ev.removeAllListeners('connection.update');
    sock.ev.removeAllListeners('creds.update');
    sock.ev.removeAllListeners('messages.upsert');
    sock = null;
  }

  try {
    const { state, saveCreds } = await useMultiFileAuthState(
      path.resolve(__dirname, '../../auth_info_baileys')
    );
    const { version } = await fetchLatestBaileysVersion();

    sock = makeWASocket({
      version,
      auth: state,
      logger: require('pino')({ level: 'silent' }),
      browser: ['Windows', 'Chrome', '11.0.0'],
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        logger.info('📱 Scan QR Code berikut dengan WhatsApp Kapten:');
        qrcode.generate(qr, { small: true });
      }

      if (connection === 'close') {
        const statusCode = (lastDisconnect?.error instanceof Boom)
          ? lastDisconnect.error.output.statusCode : 0;
        connectionStatus = 'disconnected';
        isConnecting     = false;
        logger.warn(`🔴 Terputus! Kode: ${statusCode}`);

        if (statusCode !== DisconnectReason.loggedOut) {
          logger.info('🔄 Menyambung ulang dalam 10 detik...');
          setTimeout(() => initWhatsApp(), 10000);
        }
      } else if (connection === 'open') {
        connectionStatus = 'connected';
        isConnecting     = false;
        logger.info('✅ Agent Ollie Todo is ONLINE!');

        // Build owner JID and start scheduler
        const ownerJid = `${OWNER_PHONE}@s.whatsapp.net`;
        startTodoScheduler(sendMessage, ownerJid);
      }
    });

    sock.ev.on('messages.upsert', async (m) => {
      if (m.type !== 'notify') return;
      for (const msg of m.messages) {
        if (!msg.key.fromMe) await handleMessage(msg);
      }
    });

    logger.info('📡 WhatsApp service initializing...');
  } catch (err) {
    isConnecting = false;
    logger.error('Gagal inisialisasi WhatsApp', { error: err.message });
    setTimeout(() => initWhatsApp(), 10000);
  }
}

// ─── Message Handler ──────────────────────────────────────────────────────────

async function handleMessage(msg) {
  const senderJid = msg.key.remoteJid;
  const text = msg.message?.conversation ||
               msg.message?.extendedTextMessage?.text || '';

  if (!text) return;

  const senderNumber = senderJid.split('@')[0];
  const isOwner = senderNumber === OWNER_PHONE || senderNumber === OWNER_ID;

  if (!isOwner) {
    logger.warn(`Unauthorized access from: ${senderNumber}`);
    return;
  }

  if (isRateLimited(senderJid)) {
    await sendMessage(senderJid, '⏳ Terlalu banyak pesan. Coba lagi sebentar ya!');
    return;
  }

  try {
    await sock.sendPresenceUpdate('composing', senderJid);

    // ── Step 1: Try rule-based parser first ─────────────────────────────────
    const parsed = parseTodoCommand(text);
    if (parsed) {
      const reply = await executeTodoCommand(parsed.command, parsed.params);
      await sendMessage(senderJid, reply);
      await sock.sendPresenceUpdate('paused', senderJid);
      return;
    }

    // ── Step 2: Fall back to AI (LM Studio) ─────────────────────────────────
    const history  = conversationHistory.get(senderJid) || [];
    const messages = buildMessages(text, history);
    const result   = await ollama.chat(messages);
    const aiReply  = result?.choices?.[0]?.message?.content || '';

    updateHistory(senderJid, 'user', text);
    updateHistory(senderJid, 'assistant', aiReply);

    const actions = parseAIResponse(aiReply);

    if (actions.length > 0) {
      for (let i = 0; i < actions.length; i++) {
        if (i > 0) await new Promise(r => setTimeout(r, 1500));
        const a = actions[i];

        if (a.type === 'action' && a.action?.startsWith('todo_')) {
          const reply = await executeTodoCommand(a.action, a.params || {});
          const fullReply = a.message ? `${a.message}\n\n${reply}` : reply;
          await sendMessage(senderJid, fullReply);
        } else if (a.message) {
          await sendMessage(senderJid, a.message);
        }
      }
    } else {
      await sendMessage(senderJid, aiReply || '🤔 Hmm, Ollie tidak mengerti. Coba ulangi ya, Kapten!');
    }

    await sock.sendPresenceUpdate('paused', senderJid);
  } catch (err) {
    logger.error('Message processing failed', { error: err.message });
    await sendMessage(senderJid, `❌ Maaf ada error: ${err.message}`);
  }
}

// ─── Todo Command Executor ────────────────────────────────────────────────────

async function executeTodoCommand(command, params = {}) {
  try {
    switch (command) {

      case 'todo_add': {
        const taskOrTasks = await todoService.createTask(params);
        if (Array.isArray(taskOrTasks)) {
          const lines = taskOrTasks.map(t => {
            const q = todoService.QUADRANT_LABELS[t.quadrant] || '📥 Inbox';
            const cat = t.category ? ` [${t.category}]` : '';
            const due = t.due_date
              ? ` 📅 ${new Date(t.due_date).toLocaleDateString('id-ID')}`
              : '';
            return `• *[${t.id}]* ${t.title}${cat} (${q}${due})`;
          }).join('\n');
          return (
            `✅ *${taskOrTasks.length} Task berhasil ditambahkan!*\n\n` +
            `${lines}\n\n` +
            `_Semangat, Kapten! Satu langkah lebih dekat ke tujuan! 💪_`
          );
        }

        const task = taskOrTasks;
        const q    = todoService.QUADRANT_LABELS[task.quadrant] || '📥 Inbox';
        const cat  = task.category ? ` [${task.category}]` : '';
        const due  = task.due_date
          ? ` 📅 ${new Date(task.due_date).toLocaleDateString('id-ID')}`
          : '';
        return (
          `✅ *Task berhasil ditambahkan!*\n\n` +
          `*[${task.id}]* ${task.title}${cat}\n` +
          `${q}${due}\n\n` +
          `_Semangat, Kapten! Satu langkah lebih dekat ke tujuan! 💪_`
        );
      }

      case 'todo_list': {
        const f = params.filter || 'today';
        let tasks;
        let title;

        if (f === 'inbox') {
          tasks = await todoService.getInboxTasks();
          title = `📋 *Inbox / Rencana*`;
        } else if (f === 'today') {
          tasks = await todoService.getDailyTasks();
          title = `🎯 *Fokus Hari Ini*`;
        } else if (f === 'week') {
          tasks = await todoService.getWeeklyTasks();
          title = `📋 *Task Minggu Ini*`;
        } else if (f === 'all') {
          tasks = await todoService.listTasks({ includeAll: false });
          title = `📋 *Semua Task Aktif*`;
        } else if (/^q[1-4]$/.test(f)) {
          const q = Number(f[1]);
          tasks = await todoService.listTasks({ quadrant: q });
          title = `📋 *${todoService.QUADRANT_LABELS[q]}*`;
        } else {
          tasks = await todoService.getDailyTasks();
          title = `🎯 *Fokus Hari Ini*`;
        }

        return todoService.formatTaskList(tasks, title);
      }

      case 'todo_done': {
        const task = await todoService.completeTask(params.id);
        if (!task) return `❌ Task #${params.id} tidak ditemukan.`;
        return (
          `✅ *Task selesai!* 🎉\n\n` +
          `~~[${task.id}] ${task.title}~~\n\n` +
          `_Kerja bagus, Kapten! Terus pertahankan momentum ini! 🏆_`
        );
      }

      case 'todo_progress': {
        const task = await todoService.updateProgress(params.id, params.progress);
        if (!task) return `❌ Task #${params.id} tidak ditemukan.`;
        const bar = '█'.repeat(Math.round(task.progress / 10)) +
                    '░'.repeat(10 - Math.round(task.progress / 10));
        return (
          `📊 *Progress diupdate!*\n\n` +
          `[${task.id}] ${task.title}\n` +
          `[${bar}] ${task.progress}%\n` +
          `Status: ${todoService.STATUS_LABELS[task.status]}`
        );
      }

      case 'todo_delete': {
        await todoService.deleteTask(params.id);
        return `🗑️ Task #${params.id} berhasil dihapus.`;
      }

      case 'todo_stats': {
        const scope = params.scope || 'week';
        const stats = await todoService.getStats(scope);
        const scopeLabel = scope === 'today' ? 'Hari Ini'
          : scope === 'week' ? 'Minggu Ini' : 'Semua Waktu';
        return todoService.formatStats(stats, `📊 *Rekap ${scopeLabel}*`);
      }

      default:
        return `🤔 Perintah "${command}" tidak dikenali, Kapten.`;
    }
  } catch (err) {
    logger.error(`Todo command failed: ${command}`, { error: err.message });
    return `❌ Gagal menjalankan perintah: ${err.message}`;
  }
}

// ─── Utilities ────────────────────────────────────────────────────────────────

async function sendMessage(jid, text) {
  if (!sock) return;
  try {
    await sock.sendMessage(jid, { text });
  } catch (err) {
    logger.error('Failed to send message', { error: err.message });
  }
}

function isRateLimited(jid) {
  const now  = Date.now();
  const last = lastMessageTime.get(jid) || 0;
  if (now - last < RATE_LIMIT_MS) return true;
  lastMessageTime.set(jid, now);
  return false;
}

function updateHistory(jid, role, content) {
  if (!conversationHistory.has(jid)) conversationHistory.set(jid, []);
  const h = conversationHistory.get(jid);
  h.push({ role, content });
  if (h.length > MAX_HISTORY * 2) conversationHistory.set(jid, h.slice(-MAX_HISTORY * 2));
}

function getStatus() {
  return connectionStatus;
}

module.exports = {
  initWhatsApp,
  sendMessage,
  getStatus,
  get client() { return sock; },
};
