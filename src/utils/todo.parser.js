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
  // lihat task / lihat task hari ini / jadwal hari ini / fokus hari ini (anchored to avoid false matches in task text)
  LIST_TODAY: /^(?:lihat\s+|tampil\s+|show\s+|daftar\s+|cek\s+)?(?:task|todo|jadwal|fokus)\s*(?:hari\s+ini|today|sekarang)?$/i,
  LIST_WEEK:  /^(?:lihat\s+|tampil\s+|show\s+|daftar\s+)?(?:task|todo)\s*(?:minggu ini|week)$|^(?:weekly\s+task|weekly\s+todo)$/i,
  LIST_ALL:   /^(?:lihat|tampil|show)\s+(?:semua\s+)?(?:task|todo)$|^(?:daftar\s+task|daftar\s+todo)$/i,
  LIST_INBOX: /^(?:lihat\s+|tampil\s+|show\s+|daftar\s+)?(?:inbox|rencana|penampungan)$/i,
  LIST_Q:     /^(?:lihat\s+|tampil\s+|show\s+|daftar\s+)?(?:task\s+|todo\s+)?q([1-4])$/i,

  // progress 3 80 / update progress task 3 jadi 80%
  PROGRESS: /^(?:progress|update)\s+(?:task\s+)?#?(\d+)\s+(?:jadi\s+)?(\d+)\s*%?$/i,

  // selesai 3 / done task 3 / task 3 selesai
  DONE: /^(?:selesai|done|finish|selesaikan)\s+(?:task\s+)?#?(\d+)$|^(?:task\s+)?#?(\d+)\s+(?:selesai|done)$/i,

  // hapus 3 / delete task 3
  DELETE: /^(?:hapus|delete|rm|remove)\s+(?:task\s+)?#?(\d+)$/i,

  // rekap / laporan / statistik
  STATS_TODAY: /^(?:rekap|laporan|stats|statistik)\s*(?:hari ini|today)$/i,
  STATS_WEEK:  /^(?:rekap|laporan|stats|statistik)\s*(?:minggu ini|week)$|^(?:rekap)$/i,
  STATS_ALL:   /^(?:rekap|laporan|stats|statistik)\s*(?:semua|all)$/i,
};

// Quadrant detection helpers
const Q_PATTERNS = [
  { re: /\bq1\b|kuadran\s*1|penting.*mendesak/i,            q: 1 },
  { re: /\bq2\b|kuadran\s*2|penting.*tidak\s*mendesak/i,    q: 2 },
  { re: /\bq3\b|kuadran\s*3|tidak\s*penting.*mendesak/i,    q: 3 },
  { re: /\bq4\b|kuadran\s*4|tidak\s*penting.*tidak\s*mendesak/i, q: 4 },
];

const CATEGORY_RE = /#(\w+)/i;
const PROJECT_RE = /\b(?:project|proyek|prj)\s+([\w\-]+)\b/i;
const DUE_DATE_RE = /(?:deadline|due|tanggal|tgl)\s*(?:tanggal|tgl)?\s*:?\s*([\d\-\/]+|besok|lusa|minggu\s*depan)|besok|lusa|minggu\s*depan/i;

const WEEKDAYS = {
  senin: 1,
  selasa: 2,
  rabu: 3,
  kamis: 4,
  jumat: 5,
  sabtu: 6,
  minggu: 0
};

const WEEKDAY_RE = /\b(senin|selasa|rabu|kamis|jumat|sabtu|minggu)\b/i;
const TIME_RE = /\b(?:jam|pukul)\s*\d+(?:[\.:]\d+)?(?:\s*(?:wib|wita|wit))?\b/i;

const GREETINGS = /^(?:halo|hallo|hi|hey|ping|p|ollie|siapa|help|bantuan|menu|tanya|info|hi\s*ollie|halo\s*ollie)$/i;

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
  if (/\bBELAJAR\b/i.test(t)) return 'BELAJAR';

  if (/\b(coding|programming|programmer|code|frontend|backend|website|web|landing\s*page|deploy|fix\s*bug|javascript|react|nextjs|nodejs|css|html|database|api|server|aplikasi|app|apps|software|program|sistem|system|pos)\b/i.test(t)) {
    return 'GENOSSYS';
  }
  if (/\b(cetak|print|banner|spanduk|flyer|stiker|sticker|sablon|brosur|kaos)\b/i.test(t)) {
    return 'BIGGER';
  }
  if (/\b(it\s*support|laptop|komputer|windows|os|install|setup|wifi|internet|jaringan|lan|printer|hardware|network|routing)\b/i.test(t)) {
    return 'IELC';
  }
  if (/\b(tutorial|learn|kursus|course|sinau|baca|membaca|studi|study|kelas|class|academy|buku)\b/i.test(t)) {
    return 'BELAJAR';
  }

  return null;
}

function getJakartaDate() {
  const now = new Date();
  const jktStr = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }); // YYYY-MM-DD
  const parts = jktStr.split('-');
  return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
}

function extractProject(text) {
  if (!text) return null;
  const m = text.match(PROJECT_RE);
  if (m) return m[1].toUpperCase();
  return null;
}

function getNextWeekdayDate(dayName) {
  const targetDay = WEEKDAYS[dayName.toLowerCase()];
  if (targetDay === undefined) return null;

  const base = getJakartaDate();
  const currentDay = base.getDay();
  let daysToAdd = targetDay - currentDay;
  if (daysToAdd <= 0) {
    daysToAdd += 7;
  }
  
  const targetDate = new Date(base);
  targetDate.setDate(base.getDate() + daysToAdd);
  
  const y = targetDate.getFullYear();
  const m = String(targetDate.getMonth() + 1).padStart(2, '0');
  const r = String(targetDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${r}`;
}

function extractDueDate(text) {
  const base = getJakartaDate();
  
  const tomorrow = new Date(base);
  tomorrow.setDate(base.getDate() + 1);
  const dayAfter = new Date(base);
  dayAfter.setDate(base.getDate() + 2);
  const nextWeek = new Date(base);
  nextWeek.setDate(base.getDate() + 7);

  const toISO = (d) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const r = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${r}`;
  };

  if (/besok/i.test(text)) return toISO(tomorrow);
  if (/lusa/i.test(text)) return toISO(dayAfter);
  if (/minggu\s*depan/i.test(text)) return toISO(nextWeek);

  // Check weekday name
  const dayMatch = text.match(WEEKDAY_RE);
  if (dayMatch) {
    return getNextWeekdayDate(dayMatch[1]);
  }

  const m = text.match(DUE_DATE_RE);
  if (m && m[1] && /^\d/.test(m[1])) {
    // Try to parse date like 25, 25-06, 25/06, 2025-06-25
    const raw = m[1].replace(/\//g, '-');
    const parts = raw.split('-');
    if (parts.length === 1) {
      const day = Number(parts[0]);
      if (day >= 1 && day <= 31) {
        const now = getJakartaDate();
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
      const year = getJakartaDate().getFullYear();
      return `${year}-${parts[1].padStart(2,'0')}-${parts[0].padStart(2,'0')}`;
    }
    if (parts.length === 3) return raw; // already YYYY-MM-DD
  }
  return null;
}

function extractDueTime(text) {
  if (!text) return null;
  const m = text.match(/\b(?:jam|pukul)\s*(\d+(?:[\.:]\d+)?)(?:\s*(?:wib|wita|wit))?\b/i);
  if (m && m[1]) {
    let rawTime = m[1].replace('.', ':');
    if (!rawTime.includes(':')) {
      rawTime += ':00';
    }
    const parts = rawTime.split(':');
    const hr = parts[0].padStart(2, '0');
    const min = parts[1].padStart(2, '0');
    return `${hr}:${min}`;
  }
  return null;
}

function cleanTitle(text) {
  return text
    .replace(CATEGORY_RE, '')
    .replace(PROJECT_RE, '')
    .replace(DUE_DATE_RE, '')
    .replace(WEEKDAY_RE, '')
    .replace(TIME_RE, '')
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

  // 1. Check commands first to avoid matching them as tasks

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

  // 2. Greetings (let AI reply to greetings)
  if (GREETINGS.test(t)) return null;

  // 3. Otherwise, treat as task addition (either with explicit "tambah" prefix or implicit task name)
  const addMatch = t.match(PATTERNS.ADD);
  const rawText  = addMatch ? addMatch[1] : t;

  const quadrant = extractQuadrant(rawText);
  const category = extractCategory(rawText);
  const project  = extractProject(rawText);
  const due_date = extractDueDate(rawText);
  const due_time = extractDueTime(rawText);
  const title    = cleanTitle(rawText);

  if (title.length > 2) {
    return { command: 'todo_add', params: { title, quadrant, category, project, due_date, due_time } };
  }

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

const MEETING_RE = /^(meeting|rapat|meet|telpon|call|diskusi|bincang)\s+dengan\s+(.+?)\s+\b(?:untuk\s+|guna\s+)?(membicarakan|membahas|bahas|bicara|tentang|mengenai|soal|diskusi|koordinasi)\b\s+(.+)$/i;

function summarizeTask(title, existingDescription = null) {
  if (!title) return { title, description: existingDescription };
  const m = title.trim().match(MEETING_RE);
  if (m) {
    const action = m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase();
    const name = m[2].trim();
    const connective = m[3].trim();
    const topic = m[4].trim();
    
    const summarizedTitle = `${action} dengan ${name} (${topic})`;
    const description = existingDescription || `${connective.charAt(0).toUpperCase() + connective.slice(1).toLowerCase()} ${topic}`;
    
    return { title: summarizedTitle, description };
  }
  return { title, description: existingDescription };
}

module.exports = {
  parseTodoCommand,
  parseAIResponse,
  extractQuadrant,
  extractCategory,
  extractDueDate,
  extractDueTime,
  extractProject,
  cleanTitle,
  summarizeTask
};
