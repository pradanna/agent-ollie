/**
 * Todo Service
 * Core business logic untuk semua operasi task (CRUD) dan statistik.
 * Menggunakan Eisenhower Matrix Q1-Q4 sebagai sistem prioritas.
 */

const { query, queryOne } = require('../database/db');
const logger = require('../utils/logger');
const ollama = require('./ollama.service');
const { extractQuadrant, extractCategory, extractDueDate, extractDueTime, extractProject, cleanTitle, summarizeTask } = require('../utils/todo.parser');

// ─── Constants ────────────────────────────────────────────────────────────────

const QUADRANT_LABELS = {
  null: '📥 Inbox',
  0:    '📥 Inbox',
  1: '🔴 Q1 — Penting & Mendesak',
  2: '🟢 Q2 — Penting, Tidak Mendesak',
  3: '🟡 Q3 — Tidak Penting, Mendesak',
  4: '⚫ Q4 — Tidak Penting & Tidak Mendesak',
};

const STATUS_LABELS = {
  pending:     '⏳ Pending',
  in_progress: '🔄 In Progress',
  done:        '✅ Selesai',
  cancelled:   '❌ Dibatalkan',
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Get current ISO week number and year.
 */
function getCurrentWeekInfo() {
  const now   = new Date();
  const year  = now.getFullYear();
  // ISO week: Thursday-based week
  const startOfYear  = new Date(year, 0, 1);
  const dayOfYear    = Math.floor((now - startOfYear) / 86400000) + 1;
  const weekNumber   = Math.ceil((dayOfYear + startOfYear.getDay()) / 7);
  return { year, weekNumber };
}

/**
 * Format a task object into a WhatsApp-friendly string.
 */
function formatTask(task) {
  const q     = QUADRANT_LABELS[task.quadrant] || `Q${task.quadrant}`;
  const cat   = task.category ? ` #${task.category}` : '';
  const proj  = task.project ? ` [${task.project}]` : '';
  const prog  = task.progress > 0 ? ` (${task.progress}%)` : '';
  const timeSuffix = task.due_time ? ` ${task.due_time.substring(0, 5)}` : '';
  const due   = task.due_date
    ? ` 📅 ${new Date(task.due_date).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}${timeSuffix}`
    : '';
  return `*[${task.id}]* ${task.title}${proj}${cat}${prog}${due}`;
}

// ─── CRUD Operations ──────────────────────────────────────────────────────────

/**
 * Create a new task.
 * @param {object} data - { title, description?, quadrant, category?, due_date?, notes? }
 */
async function createTask(data) {
  let { title, description = null, quadrant = null, category = null, project = null, due_date = null, due_time = null, notes = null } = data;

  if (!title || !title.trim()) throw new Error('Judul task tidak boleh kosong.');

  // Automatically extract features from title if not explicitly provided
  const parsedCategory = extractCategory(title);
  const parsedProject = extractProject(title);
  const parsedDueDate = extractDueDate(title);
  const parsedDueTime = extractDueTime(title);
  const parsedQuadrant = extractQuadrant(title);

  if (category === null || category === undefined || category === '') {
    category = parsedCategory;
  }
  if (project === null || project === undefined || project === '') {
    project = parsedProject;
  }
  if (project === '') {
    project = null;
  }
  if (due_date === null || due_date === undefined || due_date === '') {
    due_date = parsedDueDate;
  }
  if (due_time === null || due_time === undefined || due_time === '') {
    due_time = parsedDueTime;
  }
  if (due_time === '') {
    due_time = null;
  }

  let q = quadrant !== null && quadrant !== undefined && quadrant !== '' && Number(quadrant) !== 0
    ? Number(quadrant) : null;

  if (q === null) {
    q = parsedQuadrant;
  }

  // Clean the title from category tags, due date terms, quadrant indicators
  let finalTitle = cleanTitle(title);

  // Split by comma if project is set/extracted and title has commas
  if (project && finalTitle.includes(',')) {
    const parts = finalTitle.split(',').map(p => p.trim()).filter(Boolean);
    if (parts.length > 1) {
      const createdTasks = [];
      for (const part of parts) {
        const t = await createTask({
          title: part,
          description,
          quadrant: q,
          category,
          project,
          due_date,
          due_time,
          notes
        });
        if (Array.isArray(t)) {
          createdTasks.push(...t);
        } else {
          createdTasks.push(t);
        }
      }
      return createdTasks;
    }
  }

  // Apply smart summarization/renaming (e.g. "meeting dengan YOUSEE membicarakan aplikasi POS")
  const summary = summarizeTask(finalTitle, description);
  finalTitle = summary.title;
  description = summary.description;

  if (q !== null && ![1, 2, 3, 4].includes(q)) throw new Error('Kuadran harus 1, 2, 3, atau 4.');

  const { year, weekNumber } = getCurrentWeekInfo();

  const result = await query(
    `INSERT INTO tasks (title, description, quadrant, category, project, due_date, due_time, week_number, year, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [finalTitle, description, q, category || null, project || null, due_date || null, due_time || null, weekNumber, year, notes]
  );

  const newTask = await getTaskById(result.insertId);
  logger.info(`Task created: #${result.insertId} — ${finalTitle} [${q === null ? 'inbox' : 'Q'+q}]`);
  return newTask;
}

/**
 * Get a single task by ID.
 */
async function getTaskById(id) {
  return queryOne('SELECT * FROM tasks WHERE id = ?', [id]);
}

/**
 * List tasks with optional filters.
 * @param {object} filter - { status?, quadrant?, category?, date? (YYYY-MM-DD), week? }
 */
async function listTasks(filter = {}) {
  const conditions = [];
  const params     = [];

  if (filter.status) {
    conditions.push('status = ?');
    params.push(filter.status);
  }
  if (filter.quadrant !== undefined) {
    conditions.push('quadrant = ?');
    params.push(Number(filter.quadrant));
  }
  if (filter.category) {
    conditions.push('category = ?');
    params.push(filter.category);
  }
  if (filter.project) {
    conditions.push('project = ?');
    params.push(filter.project);
  }
  if (filter.date) {
    conditions.push('due_date = ?');
    params.push(filter.date);
  }
  if (filter.week) {
    const { year, weekNumber } = getCurrentWeekInfo();
    conditions.push('week_number = ? AND year = ?');
    params.push(weekNumber, year);
  }
  // By default: exclude inbox (quadrant IS NULL) and exclude done/cancelled
  if (!filter.includeInbox) {
    conditions.push('quadrant IS NOT NULL');
  }
  if (!filter.status && !filter.includeAll) {
    conditions.push("status IN ('pending', 'in_progress')");
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  return query(
    `SELECT * FROM tasks ${where} ORDER BY quadrant ASC, due_date ASC, created_at ASC`,
    params
  );
}

/**
 * Get inbox tasks (quadrant IS NULL) with optional filters.
 * @param {object} filter - { status?, category?, includeAll? }
 */
async function getInboxTasks(filter = {}) {
  const conditions = ['quadrant IS NULL'];
  const params     = [];

  if (filter.status) {
    conditions.push('status = ?');
    params.push(filter.status);
  } else if (!filter.includeAll) {
    conditions.push("status IN ('pending', 'in_progress')");
  }

  if (filter.category) {
    conditions.push('category = ?');
    params.push(filter.category);
  }
  if (filter.project) {
    conditions.push('project = ?');
    params.push(filter.project);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  return query(
    `SELECT * FROM tasks ${where} ORDER BY created_at DESC`,
    params
  );
}

/**
 * Get today's active tasks (Fokus Hari Ini).
 * Includes Q1 tasks and any active tasks due today or overdue.
 */
async function getDailyTasks() {
  const todayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }); // YYYY-MM-DD
  return query(
    `SELECT * FROM tasks
     WHERE status IN ('pending', 'in_progress')
       AND (quadrant = 1 OR (due_date IS NOT NULL AND due_date <= ?))
     ORDER BY quadrant ASC, due_date ASC`,
    [todayStr]
  );
}

/**
 * Get tasks completed today.
 */
async function getTasksCompletedToday(filter = {}) {
  const now = new Date();
  const todayStr = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }); // YYYY-MM-DD
  const conditions = ['status = ?', 'DATE(completed_at) = ?'];
  const params     = ['done', todayStr];

  if (filter.category) {
    conditions.push('category = ?');
    params.push(filter.category);
  }
  if (filter.project) {
    conditions.push('project = ?');
    params.push(filter.project);
  }

  const where = `WHERE ${conditions.join(' AND ')}`;
  return query(
    `SELECT * FROM tasks ${where} ORDER BY completed_at DESC`,
    params
  );
}

/**
 * Get active tasks due on a specific date and time.
 */
async function getTasksDueAt(date, time) {
  return query(
    `SELECT * FROM tasks
     WHERE due_date = ?
       AND due_time LIKE ?
       AND status IN ('pending', 'in_progress')`,
    [date, `${time}%`]
  );
}

/**
 * Get all active projects with their task progress stats.
 */
async function getProjectList() {
  return query(
    `SELECT 
       project,
       COUNT(*) as total_tasks,
       SUM(CASE WHEN status = 'done' THEN 1 ELSE 0 END) as done_tasks,
       ROUND(AVG(progress)) as avg_progress
     FROM tasks
     WHERE project IS NOT NULL AND status != 'cancelled'
     GROUP BY project
     ORDER BY project ASC`
  );
}

/**
 * Get this week's tasks (by week_number).
 */
async function getWeeklyTasks() {
  const { year, weekNumber } = getCurrentWeekInfo();
  return query(
    `SELECT * FROM tasks
     WHERE week_number = ? AND year = ?
     ORDER BY quadrant ASC, status ASC, due_date ASC`,
    [weekNumber, year]
  );
}

/**
 * Update a task.
 * @param {number} id
 * @param {object} data - Fields to update
 */
async function updateTask(id, data) {
  const allowed = ['title', 'description', 'quadrant', 'category', 'project', 'status', 'progress', 'due_date', 'due_time', 'notes'];
  const sets    = [];
  const params  = [];

  for (const key of allowed) {
    if (data[key] !== undefined) {
      sets.push(`${key} = ?`);
      let val = data[key];
      if (key === 'quadrant') {
        val = (val === null || val === undefined || val === '' || val === 0 || val === '0') ? null : Number(val);
        if (val !== null && ![1, 2, 3, 4].includes(val)) throw new Error('Kuadran harus 1, 2, 3, atau 4.');
      }
      if (key === 'project' || key === 'category' || key === 'due_date' || key === 'due_time') {
        if (val === '') val = null;
      }
      params.push(val);
    }
  }

  if (sets.length === 0) throw new Error('Tidak ada field yang diupdate.');

  // Auto set completed_at when done, clear it when not done
  if (data.status !== undefined) {
    if (data.status === 'done') {
      sets.push('completed_at = NOW()');
      if (data.progress === undefined) {
        sets.push('progress = 100');
      }
    } else {
      sets.push('completed_at = NULL');
    }
  }

  params.push(id);
  await query(`UPDATE tasks SET ${sets.join(', ')} WHERE id = ?`, params);
  return getTaskById(id);
}

/**
 * Mark a task as done.
 */
async function completeTask(id) {
  return updateTask(id, { status: 'done', progress: 100 });
}

/**
 * Update task progress (0-100).
 */
async function updateProgress(id, progress) {
  const prog = Math.max(0, Math.min(100, Number(progress)));
  const status = prog >= 100 ? 'done' : prog > 0 ? 'in_progress' : 'pending';
  return updateTask(id, { progress: prog, status });
}

/**
 * Delete a task permanently.
 */
async function deleteTask(id) {
  await query('DELETE FROM tasks WHERE id = ?', [id]);
  logger.info(`Task deleted: #${id}`);
  return { id };
}

// ─── Statistics ───────────────────────────────────────────────────────────────

/**
 * Get statistics for a given scope.
 * @param {string} scope - 'today', 'week', 'all'
 */
async function getStats(scope = 'week') {
  const { year, weekNumber } = getCurrentWeekInfo();
  const today = new Date().toISOString().slice(0, 10);

  let whereClause = '';
  let params = [];

  if (scope === 'today') {
    whereClause = 'WHERE due_date <= ? OR due_date IS NULL';
    params = [today];
  } else if (scope === 'week') {
    whereClause = 'WHERE week_number = ? AND year = ?';
    params = [weekNumber, year];
  }

  const rows = await query(
    `SELECT
       quadrant,
       status,
       COUNT(*) as count
     FROM tasks
     ${whereClause}
     GROUP BY quadrant, status`,
    params
  );

  // Aggregate
  const stats = {
    total:     0,
    done:      0,
    in_progress: 0,
    pending:   0,
    cancelled: 0,
    byQuadrant: { 1: {total:0,done:0}, 2: {total:0,done:0}, 3: {total:0,done:0}, 4: {total:0,done:0} },
  };

  for (const row of rows) {
    stats.total += row.count;
    stats[row.status] = (stats[row.status] || 0) + row.count;
    if (stats.byQuadrant[row.quadrant]) {
      stats.byQuadrant[row.quadrant].total += row.count;
      if (row.status === 'done') stats.byQuadrant[row.quadrant].done += row.count;
    }
  }

  stats.completionRate = stats.total > 0
    ? Math.round((stats.done / stats.total) * 100)
    : 0;

  return stats;
}

// ─── Formatting ───────────────────────────────────────────────────────────────

/**
 * Format a list of tasks grouped by quadrant into a WhatsApp message.
 */
function formatTaskList(tasks, title = '📋 Daftar Task') {
  if (!tasks || tasks.length === 0) {
    return `${title}\n\n_Tidak ada task yang ditemukan._`;
  }

  const grouped = { 1: [], 2: [], 3: [], 4: [] };
  for (const t of tasks) {
    if (grouped[t.quadrant]) grouped[t.quadrant].push(t);
    else grouped[1].push(t); // fallback
  }

  let msg = `${title}\n`;
  for (const q of [1, 2, 3, 4]) {
    if (grouped[q].length === 0) continue;
    msg += `\n*${QUADRANT_LABELS[q]}* (${grouped[q].length})\n`;
    for (const t of grouped[q]) {
      msg += `  ${formatTask(t)}\n`;
    }
  }

  return msg.trim();
}

/**
 * Format stats into a WhatsApp report message.
 */
function formatStats(stats, title = '📊 Rekap') {
  const rate = stats.completionRate || 0;
  const bar  = '█'.repeat(Math.round(rate / 10)) + '░'.repeat(10 - Math.round(rate / 10));

  let msg = `${title}\n\n`;
  msg += `✅ Selesai     : ${stats.done}\n`;
  msg += `🔄 In Progress : ${stats.in_progress}\n`;
  msg += `⏳ Pending     : ${stats.pending}\n`;
  if (stats.cancelled) msg += `❌ Dibatalkan  : ${stats.cancelled}\n`;
  msg += `📦 Total       : ${stats.total}\n\n`;
  msg += `🏆 Completion  : ${rate}%\n`;
  msg += `[${bar}]\n\n`;

  msg += `*Per Kuadran:*\n`;
  for (const q of [1, 2, 3, 4]) {
    const bq = stats.byQuadrant[q];
    if (bq.total > 0) {
      msg += `  ${QUADRANT_LABELS[q]}: ${bq.done}/${bq.total}\n`;
    }
  }

  return msg.trim();
}

/**
 * Menganalisis task inbox secara otomatis menggunakan Ollama AI,
 * mengklasifikasikan ke dalam kuadran (1-4) dan kategori (GENOSSYS, BIGGER, IELC, BELAJAR, atau null).
 * @param {number} id
 */
async function analyzeAndProcessTask(id) {
  const task = await getTaskById(id);
  if (!task) throw new Error('Task tidak ditemukan.');

  const prompt = `Analisis tugas/rencana berikut:
Judul: "${task.title}"
Catatan/Deskripsi: "${task.description || ''}"

Tentukan:
1. Kuadran Prioritas (Eisenhower Matrix):
   - 1 = Q1 (Penting & Mendesak - harus segera dilakukan)
   - 2 = Q2 (Penting & Tidak Mendesak - perencanaan, belajar, produktivitas jangka panjang)
   - 3 = Q3 (Tidak Penting & Mendesak - interupsi, tugas kecil harian cepat)
   - 4 = Q4 (Tidak Penting & Tidak Mendesak - kesenangan, scrolling, pembuang waktu)
   
2. Kategori Bisnis/Topik:
   - GENOSSYS: coding, web development, programming, deploy website, fix bug coding.
   - BIGGER: percetakan, print banner, brosur, sticker, flyer, sablon kaos, desain cetak.
   - IELC: IT support, setup laptop/komputer, install windows/OS, perbaiki wifi/internet kantor, printer error, hardware.
   - BELAJAR: belajar materi baru, membaca buku, ikut kursus, nonton tutorial, sinau.
   - null: jika tidak masuk kategori manapun di atas.

Kembalikan jawaban HANYA berupa objek JSON dengan format berikut, tanpa penjelasan, tanpa tag markdown (\`\`\`), dan tanpa komentar:
{
  "quadrant": 1|2|3|4,
  "category": "GENOSSYS"|"BIGGER"|"IELC"|"BELAJAR"|null
}`;

  logger.info(`🤖 Ollie analyzing task #${id}: "${task.title}"...`);
  const response = await ollama.chat([
    { role: 'system', content: 'Kamu adalah asisten AI produktivitas yang bertugas mengklasifikasikan tugas ke dalam kuadran Eisenhower Matrix (1, 2, 3, atau 4) dan kategori (GENOSSYS, BIGGER, IELC, BELAJAR, atau null). Kamu hanya merespons dengan JSON valid.' },
    { role: 'user', content: prompt }
  ], { temperature: 0.1 });

  const text = response?.choices?.[0]?.message?.content?.trim() || '';
  logger.debug(`🤖 Ollie response: ${text}`);

  let classification;
  try {
    const cleanText = text.replace(/```json/g, '').replace(/```/g, '').trim();
    classification = JSON.parse(cleanText);
  } catch (err) {
    const m = text.match(/\{[^}]+\}/);
    if (m) {
      try {
        classification = JSON.parse(m[0]);
      } catch (e) {
        throw new Error(`Gagal mem-parse respon AI: ${text}`);
      }
    } else {
      throw new Error(`AI tidak mengembalikan JSON valid: ${text}`);
    }
  }

  const { quadrant, category = null } = classification;
  const q = Number(quadrant);
  if (![1, 2, 3, 4].includes(q)) throw new Error(`Kuadran hasil AI tidak valid: ${quadrant}`);

  let cat = category;
  if (cat) {
    cat = cat.toUpperCase();
    if (!['GENOSSYS', 'BIGGER', 'IELC', 'BELAJAR'].includes(cat)) {
      cat = null;
    }
  }

  const updatedTask = await updateTask(id, { quadrant: q, category: cat });
  logger.info(`🤖 Ollie automatically moved task #${id} to Q${q} [${cat || 'no category'}]`);

  return updatedTask;
}

/**
 * Merge all tasks from a source project into a target project.
 * @param {string} source - Source project name (e.g. 'IEC-CRM')
 * @param {string} target - Target project name (e.g. 'IELC-CRM')
 */
async function mergeProjects(source, target) {
  if (!source || !source.trim()) throw new Error('Project asal tidak boleh kosong.');
  if (!target || !target.trim()) throw new Error('Project tujuan tidak boleh kosong.');

  const srcName = source.trim().toUpperCase();
  const tgtName = target.trim().toUpperCase();

  if (srcName === tgtName) throw new Error('Project asal dan tujuan tidak boleh sama.');

  const result = await query(
    'UPDATE tasks SET project = ? WHERE project = ?',
    [tgtName, srcName]
  );
  logger.info(`Merged project "${srcName}" into "${tgtName}". Affected tasks: ${result.affectedRows}`);
  return { affectedRows: result.affectedRows };
}

module.exports = {
  createTask,
  getTaskById,
  listTasks,
  getInboxTasks,
  getDailyTasks,
  getTasksCompletedToday,
  getWeeklyTasks,
  getTasksDueAt,
  getProjectList,
  mergeProjects,
  updateTask,
  completeTask,
  updateProgress,
  deleteTask,
  getStats,
  formatTask,
  formatTaskList,
  formatStats,
  analyzeAndProcessTask,
  QUADRANT_LABELS,
  STATUS_LABELS,
};
