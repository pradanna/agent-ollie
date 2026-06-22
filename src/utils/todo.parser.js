/**
 * Todo Intent Parser
 * Parses WhatsApp messages into structured todo commands.
 * Uses regex-based rule matching as primary strategy,
 * falling back to AI response parsing for ambiguous input.
 */

const logger = require('./logger');

// ─── Regex Patterns ───────────────────────────────────────────────────────────

const PATTERNS = {
  // tambah task "judul" q2 #kategori deadline 25-06 / besok
  ADD: /^(?:tambah(?:in|kan)?|add|buat|catat|masukin)\s+(?:task\s+)?(.+)/i,

  // lihat task / lihat task hari ini / task minggu ini
  LIST_TODAY: /(?:task|todo)\s+(?:hari ini|today|sekarang)|lihat\s+(?:task|todo)\s*(?:hari ini)?$/i,
  LIST_WEEK:  /(?:task|todo)\s+(?:minggu ini|week)|weekly\s+task/i,
  LIST_ALL:   /(?:lihat|tampil|show)\s+(?:semua\s+)?(?:task|todo)|daftar\s+task/i,
  LIST_INBOX: /(?:lihat\s+)?inbox|rencana|penampungan/i,
  LIST_Q:     /(?:lihat\s+)?(?:task\s+)?q([1-4])/i,

  // progress 3 80 / update progress task 3 jadi 80%
  PROGRESS: /(?:progress|update)\s+(?:task\s+)?#?(\d+)\s+(?:jadi\s+)?(\d+)\s*%?/i,

  // selesai 3 / done task 3 / task 3 selesai
  DONE: /(?:selesai|done|finish|selesaikan)\s+(?:task\s+)?#?(\d+)|(?:task\s+)?#?(\d+)\s+(?:selesai|done)/i,

  // hapus 3 / delete task 3
  DELETE: /(?:hapus|delete|rm|remove)\s+(?:task\s+)?#?(\d+)/i,

  // rekap / laporan / statistik
  STATS_TODAY: /(?:rekap|laporan|stats|statistik)\s+(?:hari ini|today)/i,
  STATS_WEEK:  /(?:rekap|laporan|stats|statistik)\s+(?:minggu ini|week)|rekap\s*$/i,
  STATS_ALL:   /(?:rekap|laporan|stats|statistik)\s+(?:semua|all)/i,
};

// Quadrant detection helpers
const Q_PATTERNS = [
  { re: /\bq1\b|kuadran\s*1|penting.*mendesak/i,            q: 1 },
  { re: /\bq2\b|kuadran\s*2|penting.*tidak\s*mendesak/i,    q: 2 },
  { re: /\bq3\b|kuadran\s*3|tidak\s*penting.*mendesak/i,    q: 3 },
  { re: /\bq4\b|kuadran\s*4|tidak\s*penting.*tidak\s*mendesak/i, q: 4 },
];

const CATEGORY_RE = /#(\w+)/i;
const DUE_DATE_RE = /(?:deadline|due|tanggal|tgl|besok|lusa|minggu\s*depan)\s*:?\s*([\d\-\/]+|besok|lusa)/i;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function extractQuadrant(text, defaultQ = null) {
  for (const { re, q } of Q_PATTERNS) {
    if (re.test(text)) return q;
  }
  return defaultQ;
}

function extractCategory(text) {
  const m = text.match(CATEGORY_RE);
  if (m) return m[1].toUpperCase();

  // Automatic keyword-based classification
  const t = text.toUpperCase();
  if (/\bGENOSSYS\b/i.test(t)) return 'GENOSSYS';
  if (/\bBIGGER\b/i.test(t)) return 'BIGGER';
  if (/\bIELC\b/i.test(t)) return 'IELC';
  if (/\bBELAJAR\b|\bTUTORIAL\b|\bLEARN\b|\bKURSUS\b|\bCOURSE\b|\bSINAU\b/i.test(t)) return 'BELAJAR';

  return null;
}

function extractDueDate(text) {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const dayAfter = new Date();
  dayAfter.setDate(dayAfter.getDate() + 2);
  const nextWeek = new Date();
  nextWeek.setDate(nextWeek.getDate() + 7);

  const toISO = (d) => d.toISOString().slice(0, 10);

  if (/besok/i.test(text)) return toISO(tomorrow);
  if (/lusa/i.test(text)) return toISO(dayAfter);
  if (/minggu\s*depan/i.test(text)) return toISO(nextWeek);

  const m = text.match(DUE_DATE_RE);
  if (m && m[1] && /^\d/.test(m[1])) {
    // Try to parse date like 25, 25-06, 25/06, 2025-06-25
    const raw = m[1].replace(/\//g, '-');
    const parts = raw.split('-');
    if (parts.length === 1) {
      const day = Number(parts[0]);
      if (day >= 1 && day <= 31) {
        const now = new Date();
        let year = now.getFullYear();
        let month = now.getMonth(); // 0-11
        // If the day has already passed in the current month, schedule for next month
        if (day < now.getDate()) {
          month += 1;
          if (month > 11) {
            month = 0;
            year += 1;
          }
        }
        const monthStr = String(month + 1).padStart(2, '0');
        const dayStr = String(day).padStart(2, '0');
        return `${year}-${monthStr}-${dayStr}`;
      }
    }
    if (parts.length === 2) {
      // DD-MM → current year
      const year = new Date().getFullYear();
      return `${year}-${parts[1].padStart(2,'0')}-${parts[0].padStart(2,'0')}`;
    }
    if (parts.length === 3) return raw; // already YYYY-MM-DD
  }
  return null;
}

function cleanTitle(text) {
  return text
    .replace(CATEGORY_RE, '')
    .replace(DUE_DATE_RE, '')
    .replace(/\bq[1-4]\b/gi, '')
    .replace(/kuadran\s*[1-4]/gi, '')
    .replace(/["']/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

// ─── Main Parser ──────────────────────────────────────────────────────────────

/**
 * Try to parse a WhatsApp message into a todo command.
 * Returns a command object or null (fallback to AI).
 *
 * @param {string} text
 * @returns {{ command: string, params: object }|null}
 */
function parseTodoCommand(text) {
  if (!text) return null;
  const t = text.trim();

  // ── ADD ────────────────────────────────────────────────────────────────────
  const addMatch = t.match(PATTERNS.ADD);
  if (addMatch) {
    const raw      = addMatch[1];
    const quadrant = extractQuadrant(raw);
    const category = extractCategory(raw);
    const due_date = extractDueDate(raw);
    const title    = cleanTitle(raw);
    if (title.length > 2) {
      return { command: 'todo_add', params: { title, quadrant, category, due_date } };
    }
  }

  // ── PROGRESS ───────────────────────────────────────────────────────────────
  const progMatch = t.match(PATTERNS.PROGRESS);
  if (progMatch) {
    return { command: 'todo_progress', params: { id: Number(progMatch[1]), progress: Number(progMatch[2]) } };
  }

  // ── DONE ───────────────────────────────────────────────────────────────────
  const doneMatch = t.match(PATTERNS.DONE);
  if (doneMatch) {
    const id = Number(doneMatch[1] || doneMatch[2]);
    return { command: 'todo_done', params: { id } };
  }

  // ── DELETE ─────────────────────────────────────────────────────────────────
  const delMatch = t.match(PATTERNS.DELETE);
  if (delMatch) {
    return { command: 'todo_delete', params: { id: Number(delMatch[1]) } };
  }

  // ── LIST ───────────────────────────────────────────────────────────────────
  if (PATTERNS.LIST_INBOX.test(t)) return { command: 'todo_list', params: { filter: 'inbox' } };
  if (PATTERNS.LIST_TODAY.test(t)) return { command: 'todo_list', params: { filter: 'today' } };
  if (PATTERNS.LIST_WEEK.test(t))  return { command: 'todo_list', params: { filter: 'week' } };
  if (PATTERNS.LIST_ALL.test(t))   return { command: 'todo_list', params: { filter: 'all' } };

  const qMatch = t.match(PATTERNS.LIST_Q);
  if (qMatch) return { command: 'todo_list', params: { filter: `q${qMatch[1]}` } };

  // ── STATS ──────────────────────────────────────────────────────────────────
  if (PATTERNS.STATS_TODAY.test(t)) return { command: 'todo_stats', params: { scope: 'today' } };
  if (PATTERNS.STATS_WEEK.test(t))  return { command: 'todo_stats', params: { scope: 'week' } };
  if (PATTERNS.STATS_ALL.test(t))   return { command: 'todo_stats', params: { scope: 'all' } };

  // ── No match — let AI handle it ────────────────────────────────────────────
  return null;
}

/**
 * Parse an AI response that may contain JSON action blocks.
 * @param {string} text - AI response text
 * @returns {Array<object>} Array of action objects
 */
function parseAIResponse(text) {
  if (!text) return [];

  const jsonRegex = /\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}/g;
  const matches   = text.match(jsonRegex);
  if (!matches) return [];

  const actions = [];
  for (const match of matches) {
    try {
      const parsed = JSON.parse(match.trim());
      if (parsed && (parsed.type === 'action' || parsed.message)) {
        actions.push(parsed);
      }
    } catch (err) {
      logger.warn('Failed to parse JSON from AI response', { match, error: err.message });
    }
  }
  return actions;
}

module.exports = { parseTodoCommand, parseAIResponse };
