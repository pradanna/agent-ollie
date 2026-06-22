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
  inboxTasks = await apiFetch(`${API}?${inboxParams}`);

  renderBoard();
  renderInbox();
  renderTodayList();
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

function renderInboxCard(task) {
  const isDone = task.status === 'done';

  // Due date formatting
  let dueBadge = '';
  if (task.due_date) {
    const due  = new Date(task.due_date);
    const now  = new Date();
    const diff = Math.ceil((due - now) / 86400000);
    const label = diff < 0 ? `${Math.abs(diff)}h lalu`
                : diff === 0 ? 'Hari ini'
                : diff === 1 ? 'Besok'
                : `${diff} hari`;
    const cls = diff < 0 ? 'overdue' : diff <= 1 ? 'soon' : '';
    dueBadge = `<span class="due-badge ${cls}">📅 ${label}</span>`;
  }

  const catBadge = task.category
    ? `<span class="cat-badge">#${task.category}</span>` : '';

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
      ${(catBadge || dueBadge) ? `
      <div class="task-meta" style="margin-bottom: 0;">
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

  // Due date formatting
  let dueBadge = '';
  if (task.due_date) {
    const due  = new Date(task.due_date);
    const now  = new Date();
    const diff = Math.ceil((due - now) / 86400000);
    const label = diff < 0 ? `${Math.abs(diff)}h lalu`
                : diff === 0 ? 'Hari ini'
                : diff === 1 ? 'Besok'
                : `${diff} hari`;
    const cls = diff < 0 ? 'overdue' : diff <= 1 ? 'soon' : '';
    dueBadge = `<span class="due-badge ${cls}">📅 ${label}</span>`;
  }

  const catBadge = task.category
    ? `<span class="cat-badge">#${task.category}</span>` : '';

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
      ${(catBadge || dueBadge) ? `
      <div class="task-meta" style="margin-bottom: 0;">
        ${catBadge}
        ${dueBadge}
      </div>` : ''}
    </div>`;
}

function renderTaskCard(task, qKey) {
  const isDone = task.status === 'done';
  const prog   = task.progress ?? 0;

  // Due date formatting
  let dueBadge = '';
  if (task.due_date) {
    const due  = new Date(task.due_date);
    const now  = new Date();
    const diff = Math.ceil((due - now) / 86400000);
    const label = diff < 0 ? `${Math.abs(diff)}h lalu`
                : diff === 0 ? 'Hari ini'
                : diff === 1 ? 'Besok'
                : `${diff} hari`;
    const cls = diff < 0 ? 'overdue' : diff <= 1 ? 'soon' : '';
    dueBadge = `<span class="due-badge ${cls}">📅 ${label}</span>`;
  }

  const catBadge = task.category
    ? `<span class="cat-badge">#${task.category}</span>` : '';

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

      ${(catBadge || dueBadge) ? `
      <div class="task-meta">
        ${catBadge}
        ${dueBadge}
      </div>` : ''}

      <div class="progress-wrap" style="position:relative">
        <div class="progress-bar-bg" data-action="prog-click" title="Klik untuk update progress">
          <div class="progress-bar-fill" style="width:${prog}%"></div>
        </div>
        <span class="progress-label">${prog}%</span>
        <div class="prog-popover" id="pop-${task.id}">
          <input type="range" min="0" max="100" value="${prog}"
                 data-action="prog-slide" data-id="${task.id}">
          <span class="prog-popover-val">${prog}%</span>
        </div>
      </div>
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
  document.getElementById('task-cat-input').value     = task.category || '';
  document.getElementById('task-due-input').value     = task.due_date
    ? task.due_date.split('T')[0] : '';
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
  const cat      = document.getElementById('task-cat-input').value.trim();
  const due      = document.getElementById('task-due-input').value;
  const qVal     = Number(document.querySelector('input[name="quadrant"]:checked')?.value ?? 0);
  const quadrant = qVal === 0 ? null : qVal;

  if (!title) {
    document.getElementById('task-title-input').focus();
    return;
  }

  const payload = { title, description: desc || null, quadrant,
    category: cat || null, due_date: due || null };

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

  // Keyboard shortcuts
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      closeModal();
      closePlanModal();
    }
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      if (document.getElementById('plan-modal').classList.contains('open')) {
        savePlan();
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

  // Auto-refresh every 30s
  setInterval(() => { loadTasks(); loadStats(); }, 30000);
});
