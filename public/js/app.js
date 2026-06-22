/**
 * Ollie Board — Main Application
 * Eisenhower Matrix todo dashboard
 */

const API = '/api/tasks';
const STATS_API = '/api/tasks/stats';

// ─── State ────────────────────────────────────────────────────────────────────
let tasks            = [];
let inboxTasks       = [];
let filter           = 'active'; // active | done | all
let selectedCategory = ''; // empty means all
let selectedProject  = ''; // empty means all
let completedTodayTasks = [];
let cachedProjects   = [];
let editingId        = null;
let dragId           = null;

// ─── Quadrant Config ──────────────────────────────────────────────────────────
const QUADRANTS = [
  { id: 1, key: 'q1', icon: '🔴', label: 'Q1', sub: 'Penting & Mendesak' },
  { id: 2, key: 'q2', icon: '🟢', label: 'Q2', sub: 'Penting, Tak Mendesak' },
  { id: 3, key: 'q3', icon: '🟡', label: 'Q3', sub: 'Tak Penting, Mendesak' },
  { id: 4, key: 'q4', icon: '⚫', label: 'Q4', sub: 'Eliminasi' },
];

// ─── API Helpers ──────────────────────────────────────────────────────────────
async function apiFetch(url, opts = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.message || 'Request failed');
  return json.data ?? json;
}

// ─── Data Loading ─────────────────────────────────────────────────────────────
async function loadTasks() {
  const params = new URLSearchParams();
  if (filter === 'active') {
    // default: status in pending,in_progress
  } else if (filter === 'done') {
    params.set('status', 'done');
  } else {
    params.set('includeAll', 'true');
  }
  
  if (selectedCategory) {
    params.set('category', selectedCategory);
  }
  
  if (selectedProject) {
    params.set('project', selectedProject);
  }
  
  // Load board tasks
  tasks = await apiFetch(`${API}?${params}`);

  // Load inbox tasks
  const inboxParams = new URLSearchParams();
  inboxParams.set('filter', 'inbox');
  if (filter === 'done') {
    inboxParams.set('status', 'done');
  } else if (filter === 'all') {
    inboxParams.set('includeAll', 'true');
  }
  if (selectedCategory) {
    inboxParams.set('category', selectedCategory);
  }
  if (selectedProject) {
    inboxParams.set('project', selectedProject);
  }
  inboxTasks = await apiFetch(`${API}?${inboxParams}`);

  // Load completed today tasks
  const completedParams = new URLSearchParams();
  completedParams.set('filter', 'completed_today');
  if (selectedCategory) {
    completedParams.set('category', selectedCategory);
  }
  if (selectedProject) {
    completedParams.set('project', selectedProject);
  }
  completedTodayTasks = await apiFetch(`${API}?${completedParams}`);

  renderBoard();
  renderInbox();
  renderTodayList();
  renderCompletedToday();
  
  // Load projects stats list
  await loadProjects();
}

async function loadStats() {
  try {
    const stats = await apiFetch(`${API}/stats?scope=week`);
    renderStats(stats);
  } catch (e) { /* stats optional */ }
}

// ─── Rendering ────────────────────────────────────────────────────────────────
function renderStats(stats) {
  document.getElementById('stat-total').textContent    = stats.total    ?? 0;
  document.getElementById('stat-done').textContent     = stats.done     ?? 0;
  document.getElementById('stat-pending').textContent  = stats.pending  ?? 0;
  document.getElementById('stat-rate').textContent     = (stats.completionRate ?? 0) + '%';
}

function renderBoard() {
  for (const q of QUADRANTS) {
    const qTasks = tasks.filter(t => t.quadrant === q.id);
    const container = document.getElementById(`tasks-${q.id}`);
    const badge     = document.getElementById(`badge-${q.id}`);
    if (badge) badge.textContent = qTasks.length;

    if (qTasks.length === 0) {
      container.innerHTML = `
        <div class="tasks-empty">
          <div class="empty-icon">${filter === 'done' ? '✨' : '📭'}</div>
          ${filter === 'done' ? 'Belum ada task selesai' : 'Tidak ada task aktif'}
        </div>`;
    } else {
      container.innerHTML = qTasks.map(t => renderTaskCard(t, q.key)).join('');
      attachCardListeners(container);
    }
  }
}

function renderInbox() {
  const container = document.getElementById('inbox-list');
  const badge     = document.getElementById('inbox-badge');
  if (badge) badge.textContent = inboxTasks.length;

  if (inboxTasks.length === 0) {
    container.innerHTML = `
      <div class="inbox-empty">
        <div class="empty-icon">${filter === 'done' ? '✨' : '📥'}</div>
        ${filter === 'done' ? 'Belum ada rencana selesai' : 'Belum ada rencana.<br>Tulis ide/tugas di sini dulu!'}
      </div>`;
  } else {
    container.innerHTML = inboxTasks.map(t => renderInboxCard(t)).join('');
    attachCardListeners(container);
  }
}

function getDueBadge(task) {
  if (!task.due_date) return '';

  const dueStr = task.due_date.split('T')[0];
  const now = new Date();
  const todayStr = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');

  const dueParts = dueStr.split('-');
  const todayParts = todayStr.split('-');

  const dueD = new Date(dueParts[0], dueParts[1] - 1, dueParts[2]);
  const todayD = new Date(todayParts[0], todayParts[1] - 1, todayParts[2]);

  const diffTime = dueD - todayD;
  const diff = Math.round(diffTime / 86400000);

  const timeStr = task.due_time ? ` ${task.due_time.substring(0, 5)}` : '';

  const label = diff < 0 ? `${Math.abs(diff)}h lalu`
              : diff === 0 ? 'Hari ini'
              : diff === 1 ? 'Besok'
              : `${diff} hari`;

  const cls = diff < 0 ? 'overdue' : diff <= 1 ? 'soon' : '';
  return `<span class="due-badge ${cls}">📅 ${label}${timeStr}</span>`;
}

function renderInboxCard(task) {
  const isDone = task.status === 'done';

  const dueBadge = getDueBadge(task);

  const catBadge = task.category
    ? `<span class="cat-badge">#${task.category}</span>` : '';

  const projBadge = task.project
    ? `<span class="cat-badge" style="border-color: var(--q0); color: var(--q0); background: var(--q0-dim)">📁 ${escHtml(task.project)}</span>` : '';

  const descHtml = task.description
    ? `<div class="task-desc">${escHtml(task.description)}</div>` : '';

  return `
    <div class="inbox-card ${isDone ? 'done-card' : ''}"
         data-id="${task.id}"
         draggable="true">
      <div class="task-header" style="margin-bottom: 4px;">
        <div class="task-title" style="font-size: 12px;">${escHtml(task.title)}</div>
        <div class="task-actions">
          ${!isDone ? `
            <button class="task-btn ai-btn" data-action="analyze" title="Olah Otomatis oleh Ollie">🤖</button>
            <button class="task-btn done-btn" data-action="done" title="Selesai">✓</button>
          ` : ''}
          <button class="task-btn edit-btn" data-action="edit" title="Edit">✏️</button>
          <button class="task-btn del-btn"  data-action="delete" title="Hapus">🗑</button>
        </div>
      </div>
      ${descHtml}
      ${(catBadge || projBadge || dueBadge) ? `
      <div class="task-meta" style="margin-bottom: 0;">
        ${projBadge}
        ${catBadge}
        ${dueBadge}
      </div>` : ''}
    </div>`;
}

function renderTodayList() {
  const container = document.getElementById('today-list');
  const badge     = document.getElementById('today-badge');
  if (!container) return;

  const todayStr = new Date().toISOString().slice(0, 10);
  const todayTasks = tasks.filter(t => {
    if (t.status === 'done' || t.status === 'cancelled') return false;
    
    // Q1 is always today focus
    if (t.quadrant === 1) return true;
    
    // Due today or overdue
    if (t.due_date) {
      const due = t.due_date.split('T')[0];
      if (due <= todayStr) return true;
    }
    
    return false;
  });

  if (badge) badge.textContent = todayTasks.length;

  if (todayTasks.length === 0) {
    container.innerHTML = `
      <div class="today-empty">
        <div class="empty-icon">🎯</div>
        Hari ini bersih!<br>Tarik rencana ke Q1 atau atur deadline hari ini.
      </div>`;
  } else {
    todayTasks.sort((a, b) => {
      if (a.quadrant !== b.quadrant) return a.quadrant - b.quadrant;
      if (!a.due_date) return 1;
      if (!b.due_date) return -1;
      return a.due_date.localeCompare(b.due_date);
    });

    container.innerHTML = todayTasks.map(t => renderTodayCard(t)).join('');
    attachCardListeners(container);
  }
}

function renderTodayCard(task) {
  const qClass = `q${task.quadrant}-card`;

  const dueBadge = getDueBadge(task);

  const catBadge = task.category
    ? `<span class="cat-badge">#${task.category}</span>` : '';

  const projBadge = task.project
    ? `<span class="cat-badge" style="border-color: var(--q0); color: var(--q0); background: var(--q0-dim)">📁 ${escHtml(task.project)}</span>` : '';

  const descHtml = task.description
    ? `<div class="task-desc">${escHtml(task.description)}</div>` : '';

  return `
    <div class="today-card ${qClass}"
         data-id="${task.id}"
         draggable="true">
      <div class="task-header" style="margin-bottom: 4px;">
        <div class="task-title" style="font-size: 12px;">${escHtml(task.title)}</div>
        <div class="task-actions">
          <button class="task-btn done-btn" data-action="done" title="Selesai">✓</button>
          <button class="task-btn edit-btn" data-action="edit" title="Edit">✏️</button>
        </div>
      </div>
      ${descHtml}
      ${(catBadge || projBadge || dueBadge) ? `
      <div class="task-meta" style="margin-bottom: 0;">
        ${projBadge}
        ${catBadge}
        ${dueBadge}
      </div>` : ''}
    </div>`;
}

function renderCompletedToday() {
  const container = document.getElementById('completed-today-list');
  const badge     = document.getElementById('completed-today-badge');
  if (!container) return;

  if (badge) badge.textContent = completedTodayTasks.length;

  if (completedTodayTasks.length === 0) {
    container.innerHTML = `
      <div class="completed-today-empty">
        <div class="empty-icon">🎉</div>
        Belum ada task selesai hari ini.
      </div>`;
  } else {
    container.innerHTML = completedTodayTasks.map(t => renderCompletedTodayCard(t)).join('');
    attachCardListeners(container);
  }
}

function renderCompletedTodayCard(task) {
  const qClass = `q${task.quadrant}-card`;

  const dueBadge = getDueBadge(task);

  const catBadge = task.category
    ? `<span class="cat-badge">#${task.category}</span>` : '';

  const projBadge = task.project
    ? `<span class="cat-badge" style="border-color: var(--q0); color: var(--q0); background: var(--q0-dim)">📁 ${escHtml(task.project)}</span>` : '';

  const descHtml = task.description
    ? `<div class="task-desc">${escHtml(task.description)}</div>` : '';

  return `
    <div class="today-card ${qClass} done-card"
         data-id="${task.id}"
         draggable="true">
      <div class="task-header" style="margin-bottom: 4px;">
        <div class="task-title" style="font-size: 12px; text-decoration: line-through; color: var(--text-light);">${escHtml(task.title)}</div>
        <div class="task-actions">
          <button class="task-btn edit-btn" data-action="edit" title="Edit">✏️</button>
          <button class="task-btn del-btn"  data-action="delete" title="Hapus">🗑</button>
        </div>
      </div>
      ${descHtml}
      ${(catBadge || projBadge || dueBadge) ? `
      <div class="task-meta" style="margin-bottom: 0;">
        ${projBadge}
        ${catBadge}
        ${dueBadge}
      </div>` : ''}
    </div>`;
}

function renderTaskCard(task, qKey) {
  const isDone = task.status === 'done';
  const prog   = task.progress ?? 0;

  const dueBadge = getDueBadge(task);

  const catBadge = task.category
    ? `<span class="cat-badge">#${task.category}</span>` : '';

  const projBadge = task.project
    ? `<span class="cat-badge" style="border-color: var(--q0); color: var(--q0); background: var(--q0-dim)">📁 ${escHtml(task.project)}</span>` : '';

  const descHtml = task.description
    ? `<div class="task-desc">${escHtml(task.description)}</div>` : '';

  const progBadge = !isDone ? `
    <div class="prog-badge" data-action="prog-click" title="Klik untuk update progress" style="position:relative">
      <span>📊 ${prog}%</span>
      <div class="prog-popover" id="pop-${task.id}">
        <input type="range" min="0" max="100" value="${prog}"
               data-action="prog-slide" data-id="${task.id}">
        <span class="prog-popover-val">${prog}%</span>
      </div>
    </div>
  ` : '';

  const bottomProgressHtml = !isDone && prog > 0 ? `
    <div class="task-bottom-progress">
      <div class="task-bottom-progress-fill" style="width:${prog}%"></div>
    </div>
  ` : '';

  return `
    <div class="task-card ${isDone ? 'done-card' : ''}"
         data-id="${task.id}"
         draggable="true">
      <div class="task-header">
        <div class="task-title">${escHtml(task.title)}</div>
        <div class="task-actions">
          ${!isDone ? `<button class="task-btn done-btn" data-action="done" title="Selesai">✓</button>` : ''}
          <button class="task-btn edit-btn" data-action="edit" title="Edit">✏️</button>
          <button class="task-btn del-btn"  data-action="delete" title="Hapus">🗑</button>
        </div>
      </div>
      ${descHtml}
      ${(catBadge || projBadge || dueBadge || progBadge) ? `
      <div class="task-meta">
        ${projBadge}
        ${catBadge}
        ${dueBadge}
        ${progBadge}
      </div>` : ''}
      ${bottomProgressHtml}
    </div>`;
}

function attachCardListeners(container) {
  container.querySelectorAll('.task-card, .inbox-card, .today-card').forEach(card => {
    const id = Number(card.dataset.id);

    // Drag
    card.addEventListener('dragstart', e => {
      dragId = id;
      card.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    });
    card.addEventListener('dragend', () => {
      dragId = null;
      card.classList.remove('dragging');
    });

    // Buttons
    card.querySelectorAll('[data-action]').forEach(el => {
      const action = el.dataset.action;

      if (action === 'done')   el.addEventListener('click', () => markDone(id));
      if (action === 'edit')   el.addEventListener('click', () => openEdit(id));
      if (action === 'delete') el.addEventListener('click', () => deleteTask(id));
      if (action === 'analyze') {
        el.addEventListener('click', async (e) => {
          e.stopPropagation();
          await analyzeAndMoveTask(id);
        });
      }

      if (action === 'prog-click') {
        el.addEventListener('click', e => {
          e.stopPropagation();
          const pop = document.getElementById(`pop-${id}`);
          if (pop) pop.classList.toggle('open');
        });
      }

      if (action === 'prog-slide') {
        el.addEventListener('input', e => {
          const val = e.target.value;
          const pop = document.getElementById(`pop-${id}`);
          if (pop) pop.querySelector('.prog-popover-val').textContent = val + '%';
        });
        el.addEventListener('change', async e => {
          const val = Number(e.target.value);
          await apiFetch(`${API}/${id}/progress`, {
            method: 'PATCH',
            body: JSON.stringify({ progress: val }),
          });
          await loadTasks();
          showToast(`✅ Progress task #${id} → ${val}%`);
        });
      }
    });
  });
}

// ─── Quadrant Drop Zones ──────────────────────────────────────────────────────
function initDropZones() {
  // Board quadrants
  document.querySelectorAll('.quadrant').forEach(zone => {
    const q = Number(zone.dataset.q);

    zone.addEventListener('dragover', e => {
      e.preventDefault();
      zone.classList.add('drag-over');
    });
    zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
    zone.addEventListener('drop', async e => {
      e.preventDefault();
      zone.classList.remove('drag-over');
      if (dragId && q) {
        const task = tasks.find(t => t.id === dragId) || inboxTasks.find(t => t.id === dragId);
        if (task && task.quadrant !== q) {
          await apiFetch(`${API}/${dragId}`, {
            method: 'PATCH',
            body: JSON.stringify({ quadrant: q }),
          });
          await loadTasks();
          showToast(`📌 Task dipindah ke Q${q}`);
        }
      }
    });
  });

  // Inbox drop zone
  const inboxZone = document.getElementById('inbox-list');
  if (inboxZone) {
    inboxZone.addEventListener('dragover', e => {
      e.preventDefault();
      inboxZone.classList.add('drag-over');
    });
    inboxZone.addEventListener('dragleave', () => inboxZone.classList.remove('drag-over'));
    inboxZone.addEventListener('drop', async e => {
      e.preventDefault();
      inboxZone.classList.remove('drag-over');
      if (dragId) {
        const task = tasks.find(t => t.id === dragId) || inboxTasks.find(t => t.id === dragId);
        if (task && task.quadrant !== null && task.quadrant !== 0) {
          await apiFetch(`${API}/${dragId}`, {
            method: 'PATCH',
            body: JSON.stringify({ quadrant: null }),
          });
          await loadTasks();
          showToast(`📥 Task dipindah ke Inbox`);
        }
      }
    });
  }
}

// ─── Task Actions ─────────────────────────────────────────────────────────────
async function markDone(id) {
  if (!confirm('Selesaikan task ini?')) return;
  await apiFetch(`${API}/${id}/done`, { method: 'POST' });
  await loadTasks();
  await loadStats();
  showToast('🎉 Task selesai! Kerja bagus, Kapten!');
}

async function deleteTask(id) {
  if (!confirm('Hapus task ini?')) return;
  await apiFetch(`${API}/${id}`, { method: 'DELETE' });
  await loadTasks();
  await loadStats();
  showToast('🗑️ Task dihapus');
}

// ─── Modal ────────────────────────────────────────────────────────────────────
function openModal(defaultQ = 0) {
  editingId = null;
  document.getElementById('modal-title').textContent = 'Tambah Task';
  document.getElementById('task-form').reset();
  const qRadio = document.querySelector(`input[name="quadrant"][value="${defaultQ}"]`);
  if (qRadio) qRadio.checked = true;

  // Auto-populate category if filtering by category
  if (selectedCategory) {
    document.getElementById('task-cat-input').value = selectedCategory;
  }

  // Clear or auto-populate project input
  document.getElementById('task-project-input').value = selectedProject || '';

  // Clear optional time input
  document.getElementById('task-time-input').value = '';

  document.getElementById('del-task-btn').style.display = 'none';
  document.getElementById('modal').classList.add('open');
  setTimeout(() => document.getElementById('task-title-input').focus(), 100);
}

async function openEdit(id) {
  const task = tasks.find(t => t.id === id) || inboxTasks.find(t => t.id === id);
  if (!task) return;

  editingId = id;
  document.getElementById('modal-title').textContent = 'Edit Task';
  document.getElementById('task-title-input').value   = task.title;
  document.getElementById('task-desc-input').value    = task.description || '';
  document.getElementById('task-project-input').value = task.project || '';
  document.getElementById('task-cat-input').value     = task.category || '';
  document.getElementById('task-due-input').value     = task.due_date
    ? task.due_date.split('T')[0] : '';
  document.getElementById('task-time-input').value    = task.due_time
    ? task.due_time.substring(0, 5) : '';
  const qVal = task.quadrant === null ? 0 : task.quadrant;
  const qRadio = document.querySelector(`input[name="quadrant"][value="${qVal}"]`);
  if (qRadio) qRadio.checked = true;
  document.getElementById('del-task-btn').style.display = 'flex';
  document.getElementById('modal').classList.add('open');
  setTimeout(() => document.getElementById('task-title-input').focus(), 100);
}

function openPlanModal() {
  document.getElementById('plan-form').reset();
  document.getElementById('plan-modal').classList.add('open');
  setTimeout(() => document.getElementById('plan-title-input').focus(), 100);
}

function closePlanModal() {
  document.getElementById('plan-modal').classList.remove('open');
}

async function savePlan() {
  const title = document.getElementById('plan-title-input').value.trim();
  if (!title) {
    document.getElementById('plan-title-input').focus();
    return;
  }

  const payload = {
    title,
    quadrant: null,
    category: selectedCategory || null
  };

  try {
    await apiFetch(API, { method: 'POST', body: JSON.stringify(payload) });
    showToast('📥 Rencana disimpan ke Inbox');
    closePlanModal();
    await loadTasks();
    await loadStats();
  } catch (err) {
    showToast(`❌ Gagal menyimpan: ${err.message}`);
  }
}

async function analyzeAndMoveTask(id) {
  const card = document.querySelector(`.inbox-card[data-id="${id}"]`);
  if (card) {
    card.style.opacity = '0.6';
    const btn = card.querySelector('[data-action="analyze"]');
    if (btn) {
      btn.innerHTML = '<span class="spinner-inline"></span>';
      btn.disabled = true;
    }
  }

  showToast('🤖 Ollie sedang menganalisis rencana...');
  
  try {
    const updatedTask = await apiFetch(`${API}/${id}/analyze`, { method: 'POST' });
    showToast(`✨ Ollie memindahkan task ke Q${updatedTask.quadrant} [${updatedTask.category || 'Pribadi'}]!`);
    await loadTasks();
    await loadStats();
  } catch (err) {
    showToast(`❌ Analisis gagal: ${err.message}`);
    if (card) {
      card.style.opacity = '1';
      const btn = card.querySelector('[data-action="analyze"]');
      if (btn) {
        btn.innerHTML = '🤖';
        btn.disabled = false;
      }
    }
  }
}

function closeModal() {
  document.getElementById('modal').classList.remove('open');
  editingId = null;
}

async function saveTask() {
  const title    = document.getElementById('task-title-input').value.trim();
  const desc     = document.getElementById('task-desc-input').value.trim();
  const project  = document.getElementById('task-project-input').value.trim();
  const cat      = document.getElementById('task-cat-input').value.trim();
  const due      = document.getElementById('task-due-input').value;
  const due_time = document.getElementById('task-time-input').value;
  const qVal     = Number(document.querySelector('input[name="quadrant"]:checked')?.value ?? 0);
  const quadrant = qVal === 0 ? null : qVal;

  if (!title) {
    document.getElementById('task-title-input').focus();
    return;
  }

  const payload = { 
    title, 
    description: desc || null, 
    quadrant,
    project: project || null,
    category: cat || null, 
    due_date: due || null, 
    due_time: due_time || null 
  };

  if (editingId) {
    await apiFetch(`${API}/${editingId}`, { method: 'PATCH', body: JSON.stringify(payload) });
    showToast('✏️ Task diupdate');
  } else {
    await apiFetch(API, { method: 'POST', body: JSON.stringify(payload) });
    showToast('➕ Task ditambahkan!');
  }

  closeModal();
  await loadTasks();
  await loadStats();
}

// ─── Projects Loader & Renderer ─────────────────────────────────────────────
async function loadProjects() {
  try {
    const projects = await apiFetch('/api/tasks/projects');
    renderProjects(projects);
  } catch (err) {
    console.error('Failed to load projects:', err);
  }
}

function renderProjects(projectsList) {
  const container = document.getElementById('projects-list');
  const badge     = document.getElementById('projects-badge');
  if (!container) return;

  // Filter out empty project strings
  const activeProjects = (projectsList || []).filter(p => p.project);
  cachedProjects = activeProjects;

  if (badge) badge.textContent = activeProjects.length;

  if (activeProjects.length === 0) {
    container.innerHTML = `
      <div class="projects-empty">
        <div class="empty-icon">📂</div>
        Belum ada project aktif.
      </div>`;
    return;
  }

  container.innerHTML = activeProjects.map(p => {
    const isActive = p.project === selectedProject;
    const avgProgress = p.avg_progress !== null ? Math.round(p.avg_progress) : 0;
    return `
      <div class="project-card ${isActive ? 'active' : ''}" data-project="${escHtml(p.project)}">
        <div class="project-card-header">
          <span class="project-card-name">${escHtml(p.project)}</span>
          <span class="project-card-stats">${p.done_tasks} / ${p.total_tasks} selesai</span>
        </div>
        <div class="project-card-progress">
          <div class="project-card-progress-bar">
            <div class="project-card-progress-fill" style="width: ${avgProgress}%"></div>
          </div>
          <span class="project-card-pct">${avgProgress}%</span>
        </div>
      </div>
    `;
  }).join('');

  // Add click listeners to project cards
  container.querySelectorAll('.project-card').forEach(card => {
    card.addEventListener('click', () => {
      const projName = card.dataset.project;
      if (selectedProject === projName) {
        selectedProject = ''; // Toggle off
      } else {
        selectedProject = projName; // Toggle on
      }
      loadTasks();
    });
  });
}

// ─── Merge Projects Modal Logic ─────────────────────────────────────────────
function openMergeModal() {
  const select = document.getElementById('merge-source-select');
  if (!select) return;

  // Clear existing options except first
  select.innerHTML = '<option value="">-- Pilih Project Asal --</option>';

  // Populate options
  cachedProjects.forEach(p => {
    const opt = document.createElement('option');
    opt.value = p.project;
    opt.textContent = `${p.project} (${p.total_tasks} task)`;
    select.appendChild(opt);
  });

  document.getElementById('merge-target-input').value = '';
  document.getElementById('merge-modal').classList.add('open');
}

function closeMergeModal() {
  document.getElementById('merge-modal').classList.remove('open');
}

async function submitMergeProjects() {
  const source = document.getElementById('merge-source-select').value;
  const target = document.getElementById('merge-target-input').value.trim();

  if (!source) {
    document.getElementById('merge-source-select').focus();
    showToast('⚠️ Silakan pilih project asal.');
    return;
  }
  if (!target) {
    document.getElementById('merge-target-input').focus();
    showToast('⚠️ Silakan ketik nama project tujuan.');
    return;
  }

  const srcUpper = source.toUpperCase();
  const tgtUpper = target.toUpperCase();

  if (srcUpper === tgtUpper) {
    document.getElementById('merge-target-input').focus();
    showToast('⚠️ Project asal dan tujuan tidak boleh sama.');
    return;
  }

  try {
    const res = await apiFetch('/api/tasks/projects/merge', {
      method: 'POST',
      body: JSON.stringify({ source: srcUpper, target: tgtUpper })
    });

    showToast(`🔗 Project "${srcUpper}" digabung ke "${tgtUpper}" (${res.affectedRows} task diupdate).`);
    
    // Update active project filter if it was the merged one
    if (selectedProject === srcUpper) {
      selectedProject = tgtUpper;
    }

    closeMergeModal();
    await loadTasks();
  } catch (err) {
    showToast(`❌ Gagal menggabungkan: ${err.message}`);
  }
}

// ─── Toast ────────────────────────────────────────────────────────────────────
let toastTimer;
function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}

// ─── Filter ───────────────────────────────────────────────────────────────────
function setFilter(f) {
  filter = f;
  document.querySelectorAll('.filter-btn[data-filter]').forEach(b => {
    b.classList.toggle('active', b.dataset.filter === f);
  });
  loadTasks();
}

function setCategory(cat) {
  selectedCategory = cat;
  document.querySelectorAll('.filter-btn.cat-filter').forEach(b => {
    b.classList.toggle('active', (b.dataset.cat ?? '') === cat);
  });
  loadTasks();
}

// ─── Utils ────────────────────────────────────────────────────────────────────
function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Close popover on outside click
document.addEventListener('click', e => {
  if (!e.target.closest('.prog-popover') && !e.target.closest('[data-action="prog-click"]')) {
    document.querySelectorAll('.prog-popover.open').forEach(p => p.classList.remove('open'));
  }
});

// ─── Mission Modal (7 Habits) ─────────────────────────────────────────────────
const MISSION_TIPS = [
  'Luangkan 30 menit hari ini untuk kegiatan Q2: belajar, merencanakan, atau berolahraga.',
  'Cek kuadranmu: apakah Q3 sedang menyamar sebagai Q1? Tanyakan "Apakah ini benar-benar penting?"',
  'Habit 2 — Tanya dirimu: 5 tahun lagi, aku ingin dikenal sebagai apa? Tugasmu hari ini, apakah mendekat ke sana?',
  'Sebelum merespons dengan emosi, ambil napas dan tanyakan: apa yang benar-benar ingin aku capai di sini? (Habit 1)',
  'Sharpen the Saw: sudahkah kamu membaca sesuatu yang menginspirasi minggu ini? Jadwalkan 20 menit.',
  'Habit 3 tip: Blokir slot "no-meeting" minimal 2 jam per hari untuk kerja mendalam di Q2.',
  'Think Win-Win: dalam negosiasi apapun, tanyakan "Apa yang dibutuhkan pihak lain?" sebelum mengajukan solusimu.',
  'Lingkaran Pengaruh vs Kekhawatiran: pilih 1 hal yang bisa kamu kontrol hari ini dan fokuslah ke sana.',
  'Synergy tip: tantangan terbesar seringkali butuh perspektif orang lain. Minta pendapat seseorang hari ini.',
  'Habit 5 reminder: dalam percakapan berikutnya, fokus mendengar 80% dan bicara 20%.',
  'Pindahkan minimal 1 task dari Q1 ke Q2 rencana minggu depan — ini tanda kamu mulai proaktif!',
  'Review visimu: apakah task di Q2-mu hari ini mendukung misi jangka panjangmu?',
  'Sharpen the Saw: jadwalkan waktu istirahat di kalender seperti meeting penting — karena itu memang penting!',
  'Habit 2: tuliskan 3 peran terpentingmu (misal: pemimpin tim, pelajar, ayah). Apakah task hari ini merawat peran itu?',
  'Jika Q1-mu penuh terus, ini sinyal: perlu lebih banyak investasi di Q2 minggu ini.',
  'Komunikasi win-win: ganti "tapi" dengan "dan" dalam percakapan untuk membuka kemungkinan baru.',
  'Proaktif bukan berarti reaktif yang cepat — ini berarti memilih respons terbaik, bukan yang pertama.',
  'Buat Personal Mission Statement: "Aku ada untuk... dengan cara... sehingga..." — ini jangkar hidupmu.',
  'Habit 7: 4 dimensi pembaruan diri — cek satu hari ini: Fisik, Mental, Sosial, atau Spiritual?',
  'Q2 adalah investasi, Q1 adalah biaya darurat. Semakin banyak Q2, semakin sedikit Q1 di masa depan.',
];

let missionTipIndex = Math.floor(Math.random() * MISSION_TIPS.length);

function openMissionModal() {
  const tipEl = document.getElementById('mission-tip-text');
  if (tipEl) tipEl.textContent = MISSION_TIPS[missionTipIndex];
  document.getElementById('mission-modal').classList.add('open');
}

function closeMissionModal() {
  document.getElementById('mission-modal').classList.remove('open');
}

function nextMissionTip() {
  missionTipIndex = (missionTipIndex + 1) % MISSION_TIPS.length;
  const tipEl = document.getElementById('mission-tip-text');
  if (tipEl) {
    tipEl.style.opacity = '0';
    setTimeout(() => {
      tipEl.textContent = MISSION_TIPS[missionTipIndex];
      tipEl.style.opacity = '1';
    }, 150);
  }
}

// ─── Init ─────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Status filter buttons
  document.querySelectorAll('.filter-btn[data-filter]').forEach(btn => {
    btn.addEventListener('click', () => setFilter(btn.dataset.filter));
  });

  // Category filter buttons
  document.querySelectorAll('.filter-btn.cat-filter').forEach(btn => {
    btn.addEventListener('click', () => setCategory(btn.dataset.cat));
  });

  // Add task buttons (per quadrant)
  document.querySelectorAll('.add-task-btn').forEach(btn => {
    btn.addEventListener('click', () => openModal(Number(btn.dataset.q)));
  });

  // Inbox add button -> open plan-modal
  document.getElementById('inbox-add-btn')
    ?.addEventListener('click', () => openPlanModal());

  // Global add button
  document.getElementById('add-task-global')
    ?.addEventListener('click', () => openModal(0));

  // Modal Task
  document.getElementById('modal-close')
    ?.addEventListener('click', closeModal);
  document.getElementById('cancel-btn')
    ?.addEventListener('click', closeModal);
  document.getElementById('modal')
    ?.addEventListener('click', e => { if (e.target.id === 'modal') closeModal(); });
  document.getElementById('save-btn')
    ?.addEventListener('click', saveTask);
  document.getElementById('del-task-btn')
    ?.addEventListener('click', async () => {
      if (editingId) { closeModal(); await deleteTask(editingId); }
    });

  // Modal Plan (Simple)
  document.getElementById('plan-modal-close')
    ?.addEventListener('click', closePlanModal);
  document.getElementById('plan-cancel-btn')
    ?.addEventListener('click', closePlanModal);
  document.getElementById('plan-modal')
    ?.addEventListener('click', e => { if (e.target.id === 'plan-modal') closePlanModal(); });
  document.getElementById('plan-save-btn')
    ?.addEventListener('click', savePlan);

  // Modal Merge Projects
  document.getElementById('merge-proj-btn')
    ?.addEventListener('click', openMergeModal);
  document.getElementById('merge-modal-close')
    ?.addEventListener('click', closeMergeModal);
  document.getElementById('merge-cancel-btn')
    ?.addEventListener('click', closeMergeModal);
  document.getElementById('merge-modal')
    ?.addEventListener('click', e => { if (e.target.id === 'merge-modal') closeMergeModal(); });
  document.getElementById('merge-submit-btn')
    ?.addEventListener('click', submitMergeProjects);

  // Modal Mission (7 Habits)
  document.getElementById('mission-btn')
    ?.addEventListener('click', openMissionModal);
  document.getElementById('mission-modal-close')
    ?.addEventListener('click', closeMissionModal);
  document.getElementById('mission-close-btn')
    ?.addEventListener('click', closeMissionModal);
  document.getElementById('mission-modal')
    ?.addEventListener('click', e => { if (e.target.id === 'mission-modal') closeMissionModal(); });
  document.getElementById('mission-tip-refresh')
    ?.addEventListener('click', nextMissionTip);

  // Keyboard shortcuts
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      closeModal();
      closePlanModal();
      closeMergeModal();
      closeMissionModal();
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      if (document.getElementById('plan-modal').classList.contains('open')) {
        savePlan();
      } else if (document.getElementById('merge-modal').classList.contains('open')) {
        submitMergeProjects();
      } else {
        saveTask();
      }
    }
  });

  // Init drag zones
  initDropZones();

  // Initial load
  loadTasks();
  loadStats();

  // Auto-refresh every 60s
  setInterval(() => { loadTasks(); loadStats(); }, 60000);
});
