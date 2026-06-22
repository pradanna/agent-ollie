const {
  default: makeWASocket,
  DisconnectReason,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
  delay
} = require('@whiskeysockets/baileys');
const { Boom } = require('@hapi/boom');
const path = require('path');
const fs = require('fs');
const logger = require('../utils/logger');
const qrcode = require('qrcode-terminal');
const lmstudioService = require('./lmstudio.service');
const executor = require('./executor.service');
const indodaxService = require('./indodax.service');
const { buildMessages } = require('../prompts/chat.prompt');
const { parseAIResponse } = require('../utils/parser');
const { whatsapp } = require('../config/app');
const OWNER_PHONE = whatsapp.ownerPhone.toString().trim();
const OWNER_ID = whatsapp.ownerId.toString().trim();

let sock = null;
let connectionStatus = 'disconnected';
let isConnecting = false;

// Conversation Memory (In-memory)
const conversationHistory = new Map();
const MAX_HISTORY = 50;

// Rate Limiting
const lastMessageTime = new Map();
const RATE_LIMIT_MS = 2000;

/**
 * Connect to WhatsApp
 */
async function initWhatsApp() {
  if (isConnecting) return;
  isConnecting = true;

  // Matikan soket lama jika ada
  if (sock) {
    logger.info('🧹 Membersihkan sesi lama...');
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
      browser: ['Windows', 'Chrome', '11.0.0']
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
          ? lastDisconnect.error.output.statusCode
          : 0;
        
        connectionStatus = 'disconnected';
        isConnecting = false;
        logger.warn(`🔴 Terputus! Kode: ${statusCode}. Error: ${lastDisconnect.error}`);

        if (statusCode !== DisconnectReason.loggedOut) {
          logger.info('🔄 Mencoba menyambung ulang dalam 10 detik...');
          setTimeout(() => initWhatsApp(), 10000);
        }
      } else if (connection === 'open') {
        connectionStatus = 'connected';
        isConnecting = false;
        logger.info('✅ Agent Ollie is ONLINE!');
        
        // Initialize Scheduler with sendMessage callback
        executor.initScheduler(sendMessage);
      }
    });

    sock.ev.on('messages.upsert', async (m) => {
      if (m.type !== 'notify') return;
      for (const msg of m.messages) {
        if (!msg.key.fromMe) {
          await handleMessage(msg);
        }
      }
    });

    logger.info('📡 WhatsApp service initializing...');
  } catch (err) {
    isConnecting = false;
    logger.error('Gagal inisialisasi WhatsApp', { error: err.message });
    setTimeout(() => initWhatsApp(), 10000);
  }
}

/**
 * Main Message Handler
 */
async function handleMessage(msg) {
  const senderJid = msg.key.remoteJid;
  const text = msg.message?.conversation || 
               msg.message?.extendedTextMessage?.text || '';

  if (!text) return;

  const senderNumber = senderJid.split('@')[0];
  const isOwner = senderNumber === OWNER_PHONE || senderNumber === OWNER_ID;
  
  if (!isOwner) {
    logger.warn(`Unauthorized access attempt from: ${senderNumber}`);
    return;
  }

  if (isRateLimited(senderJid)) {
    await sendMessage(senderJid, '⏳ Terlalu banyak pesan. Coba lagi sebentar ya!');
    return;
  }

  try {
    await sock.sendPresenceUpdate('composing', senderJid);

    const history = conversationHistory.get(senderJid) || [];
    const messages = buildMessages(text, history);
    const result = await lmstudioService.chat(messages);
    const aiReply = result?.choices?.[0]?.message?.content || '';

    updateHistory(senderJid, 'user', text);
    updateHistory(senderJid, 'assistant', aiReply);

    const actions = parseAIResponse(aiReply);
    
    if (Array.isArray(actions) && actions.length > 0) {
      for (let i = 0; i < actions.length; i++) {
        const actionObj = actions[i];
        if (i > 0) await new Promise(resolve => setTimeout(resolve, 3000));

        if (actionObj.type === 'action') {
          if (actionObj.action === 'screenshot') {
            const results = await executor.takeAllScreenshots();
            for (const res of results) {
              await sendMedia(senderJid, res.path, `📸 ${res.name}`);
            }
          } else if (actionObj.action === 'browser_web_screenshot') {
            const result = await executor.browserWebScreenshot(actionObj.params?.url || '');
            await sendMedia(senderJid, result.path, `🌐 Website: ${actionObj.params?.url}`);
          } else if (actionObj.action === 'take_photo') {
            const result = await executor.takePhoto();
            await sendMedia(senderJid, result.path, '📸 Foto dari Webcam');
          } else if (actionObj.action === 'check_balance') {
            const info = await indodaxService.getInfo();
            const balanceStr = await formatBalance(info);
            await sendMessage(senderJid, `💰 *Saldo Indodax Kapten Pradana*\n\n${balanceStr}`);
          } else {
            // General executor actions
            const resultMessage = await processAction(actionObj, senderJid);
            await sendMessage(senderJid, resultMessage);
          }
        } else if (actionObj.message) {
          await sendMessage(senderJid, actionObj.message);
        }
      }
    } else {
      await sendMessage(senderJid, aiReply);
    }
    
    await sock.sendPresenceUpdate('paused', senderJid);
  } catch (err) {
    logger.error('Message processing failed', { message: err.message });
    await sendMessage(senderJid, `❌ Maaf, terjadi error: ${err.message}`);
  }
}

async function processAction(actionObj, senderJid) {
  const { action, params, message } = actionObj;
  let result;

  try {
    switch (action) {
      case 'open_url':
        result = await executor.openUrl(params?.url || '');
        return `${message || ''}\n\n✅ ${result.message}`;
      case 'open_app':
        result = await executor.openApp(params?.app_name || '');
        return `${message || ''}\n\n✅ ${result.message}`;
      case 'kill_process':
        result = await executor.killProcess(params?.process_name || '');
        return `${message || ''}\n\n✅ ${result.message}`;
      case 'system_info':
        result = await executor.getSystemInfo();
        return `${message || ''}\n\n${formatSystemInfo(result)}`;
      case 'list_dir':
        result = await executor.listDirectory(params?.path || '.');
        return `${message || ''}\n\n${formatDirectoryListing(result)}`;
      case 'read_file':
        result = await executor.readFile(params?.path || '');
        return `${message || ''}\n\n📄 *Isi File:*\n\`\`\`\n${result.content}\n\`\`\``;
      case 'media_control':
        result = await executor.mediaControl(params?.command || '');
        return `${message || ''}\n\n✅ ${result.message}`;
      case 'type_text':
        result = await executor.typeText(params?.text || '');
        return `${message || ''}\n\n✅ ${result.message}`;
      case 'press_key':
        result = await executor.pressKey(params?.key || '');
        return `${message || ''}\n\n✅ ${result.message}`;
      case 'browser_search':
        result = await executor.browserSearch(params?.query || '');
        const resultsText = result.results.map(r => `🔹 *${r.title}*\n🔗 ${r.link}`).join('\n\n');
        return `${message || ''}\n\n✅ ${result.message}\n\n${resultsText}`;
      case 'browser_extract':
        result = await executor.browserExtract(params?.url || '');
        return `${message || ''}\n\n📝 *Isi Halaman:*\n${result.content}`;
      case 'schedule_task':
        result = await executor.scheduleTask(senderJid, params.time, params.task, params.type || 'reminder');
        const confirmMsg = message || `Siap Kapten! Tugas telah dijadwalkan.`;
        return `${confirmMsg}\n\n✅ ${result.message}\n🆔 ID: ${result.jobId.split('_').pop()}`;
      case 'list_tasks':
        result = await executor.listTasks(senderJid);
        if (result.length === 0) return 'Tidak ada tugas yang dijadwalkan.';
        const taskList = result.map(t => `📌 [${t.id.split('_').pop()}] ${t.description}\n🕒 Next: ${t.nextRun}`).join('\n\n');
        return `📋 *Daftar Tugas:*\n\n${taskList}`;
      case 'cancel_task':
        result = await executor.cancelTask(params.job_id);
        return `${message || ''}\n\n✅ ${result.message}`;
      case 'play_music':
        result = await executor.playMusic(params.query);
        return `${message || ''}\n\n✅ ${result.message}`;
      case 'manual_sell':
        result = await executor.manualSell(params.pair);
        return `${message || ''}\n\n✅ ${result.message}`;
      default:
        return message || `Aksi "${action}" tidak dikenali.`;
    }
  } catch (err) {
    return `❌ Gagal menjalankan "${action}": ${err.message}`;
  }
}

async function sendMedia(jid, filePath, caption = '') {
  if (!sock) return;
  try {
    await sock.sendMessage(jid, { image: { url: filePath }, caption });
  } catch (err) {
    logger.error('Failed to send image', { message: err.message });
  }
}

async function sendMessage(jid, text) {
  if (!sock) return;
  try {
    await sock.sendMessage(jid, { text });
  } catch (err) {
    logger.error('Failed to send message', { message: err.message });
  }
}

function isRateLimited(jid) {
  const now = Date.now();
  const last = lastMessageTime.get(jid) || 0;
  if (now - last < RATE_LIMIT_MS) return true;
  lastMessageTime.set(jid, now);
  return false;
}

function updateHistory(jid, role, content) {
  if (!conversationHistory.has(jid)) conversationHistory.set(jid, []);
  const history = conversationHistory.get(jid);
  history.push({ role, content });
  if (history.length > MAX_HISTORY * 2) conversationHistory.set(jid, history.slice(-MAX_HISTORY * 2));
}

function formatSystemInfo(info) {
  return `🖥️ *Sistem Info*\n\n💠 OS: ${info.platform}\n🧠 CPU: ${info.cpu.model}\n💾 RAM: ${info.memory.used} / ${info.memory.total}`;
}

function formatDirectoryListing(result) {
  const items = result.items.map(i => `${i.type === 'folder' ? '📁' : '📄'} ${i.name}`).join('\n');
  return `📂 *${result.path}*\n\n${items}`;
}

/**
 * Helper to format Indodax balance info with IDR conversion
 */
async function formatBalance(info) {
  if (!info || !info.balance) return 'Gagal mengambil data saldo.';
  
  let totalEstIdr = 0;
  const balances = [];
  
  try {
    // Fetch all tickers for conversion
    const summaries = await indodaxService.getSummaries();
    const tickers = summaries.tickers || {};
    
    // IDR Balance
    const idr = parseInt(info.balance.idr || 0, 10);
    totalEstIdr += idr;
    balances.push(`💵 *IDR*: Rp ${idr.toLocaleString('id-ID')}`);
    
    // Coin Balances
    Object.keys(info.balance).forEach(asset => {
      if (asset === 'idr') return;
      const amount = parseFloat(info.balance[asset]);
      if (amount > 0) {
        const pair = `${asset}_idr`.toLowerCase();
        const ticker = tickers[pair];
        
        if (ticker) {
          const price = parseFloat(ticker.last);
          const estIdr = Math.floor(amount * price);
          totalEstIdr += estIdr;
          balances.push(`🪙 *${asset.toUpperCase()}*: ${amount} (~Rp ${estIdr.toLocaleString('id-ID')})`);
        } else {
          balances.push(`🪙 *${asset.toUpperCase()}*: ${amount}`);
        }
      }
    });
    
    balances.push('\n────────────────');
    balances.push(`🧾 *TOTAL ESTIMASI*: Rp ${totalEstIdr.toLocaleString('id-ID')}`);
    
  } catch (err) {
    logger.error('Gagal konversi saldo', { error: err.message });
    return 'Gagal memproses estimasi saldo.';
  }
  
  return balances.join('\n');
}

function getStatus() {
  return connectionStatus;
}

module.exports = { 
  initWhatsApp, 
  sendMessage, 
  getStatus,
  get client() { return sock; } 
};
