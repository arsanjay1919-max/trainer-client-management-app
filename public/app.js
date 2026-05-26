/* ═══════════════════════════════════════════════════════════════════
   Trainer OS Dashboard — app.js
   Single-file vanilla JS SPA.  No framework, no build step.
═══════════════════════════════════════════════════════════════════ */

'use strict';

// ── CONFIG ──────────────────────────────────────────────────────────────────
const BASE_URL = '';  // same-origin; works locally and on Render

// ── API KEY STORE (persisted in localStorage) ────────────────────────────────
function getApiKey()       { return localStorage.getItem('trainerApiKey') || ''; }
function setApiKey(k)      { localStorage.setItem('trainerApiKey', k); }

function apiFetch(path, options = {}) {
  const key = getApiKey();
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (key) headers['X-Api-Key'] = key;
  return fetch(BASE_URL + path, { ...options, headers });
}

// ── TOAST NOTIFICATIONS ──────────────────────────────────────────────────────
function toast(message, type = 'info') {
  const icons = { success: '✅', error: '❌', info: 'ℹ️' };
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span>${icons[type]}</span><span>${message}</span>`;
  document.getElementById('toastContainer').appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

// ── ROUTER ───────────────────────────────────────────────────────────────────
const PAGE_TITLES = {
  overview:    'Overview',
  clients:     'Clients',
  checkins:    'Today\'s Check-Ins',
  analytics:   'Client Analytics',
  automations: 'WhatsApp Automations',
};

let currentPage = 'overview';

function navigate(page) {
  // Hide all pages
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

  // Show target
  const pageEl = document.getElementById(`page-${page}`);
  const navEl  = document.getElementById(`nav-${page}`);
  if (!pageEl || !navEl) return;
  pageEl.classList.add('active');
  navEl.classList.add('active');

  currentPage = page;
  document.getElementById('topbarTitle').textContent = PAGE_TITLES[page] || page;
  updateTopbarDate();

  // Close sidebar on mobile
  document.getElementById('sidebar').classList.remove('open');

  // Load page data
  switch (page) {
    case 'overview':    loadOverview(); break;
    case 'clients':     loadClients(); break;
    case 'checkins':    loadCheckins(); break;
    case 'analytics':   loadAnalyticsPage(); break;
    case 'automations': renderAutomations(); break;
  }
}

function updateTopbarDate() {
  const now = new Date();
  const opts = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' };
  document.getElementById('topbarDate').textContent = now.toLocaleDateString('en-IN', opts);
}

// ── COUNTER ANIMATION ────────────────────────────────────────────────────────
function animateCount(el, target, suffix = '') {
  const start = parseInt(el.textContent) || 0;
  const duration = 800;
  const startTime = performance.now();
  function step(now) {
    const progress = Math.min((now - startTime) / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    el.textContent = Math.round(start + (target - start) * eased) + suffix;
    if (progress < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

// ── RISK BADGE ───────────────────────────────────────────────────────────────
function riskBadge(level) {
  if (level === 'HIGH')   return '<span class="badge badge-rose">🚨 HIGH</span>';
  if (level === 'MEDIUM') return '<span class="badge badge-amber">⚠️ MEDIUM</span>';
  return '<span class="badge badge-green">✅ LOW</span>';
}

function habitDot(done, label) {
  return `<div class="habit-dot ${done ? 'done' : 'missed'}" title="${label}">${done ? '✓' : '✗'}</div>`;
}

// ─────────────────────────────────────────────────────────────────────────────
//  PAGE: OVERVIEW
// ─────────────────────────────────────────────────────────────────────────────
async function loadOverview() {
  const btn = document.getElementById('refreshBtn');
  btn.classList.add('spinning');
  try {
    const res  = await apiFetch('/analytics/dashboard');
    const data = await res.json();
    if (!data.success) throw new Error(data.error);

    const ov = data.overview;
    document.getElementById('stat-total').textContent    = ov.totalClients;
    document.getElementById('stat-checkin').textContent  = ov.checkedInToday;
    document.getElementById('stat-checkin-sub').textContent = `of ${ov.totalClients} total`;
    document.getElementById('stat-both').textContent     = ov.bothDoneToday;
    document.getElementById('stat-avg-num').textContent  = ov.avgMonthlyConsistency;
    document.getElementById('stat-streak').textContent   = ov.bestStreak;
    document.getElementById('stat-risk').textContent     = ov.highRiskCount;

    // Animate stat values
    ['stat-total','stat-checkin','stat-both','stat-streak','stat-risk'].forEach(id => {
      const el = document.getElementById(id);
      animateCount(el, parseInt(el.textContent));
    });
    animateCount(document.getElementById('stat-avg-num'), ov.avgMonthlyConsistency);

    // Risk banner
    const riskClients = data.clients.filter(c => c.analytics.riskLevel === 'HIGH');
    const banner = document.getElementById('riskBanner');
    if (riskClients.length) {
      document.getElementById('riskBannerText').textContent =
        riskClients.map(c => c.name).join(', ');
      banner.classList.remove('hidden');
    } else {
      banner.classList.add('hidden');
    }

    // Date
    const d = new Date(ov.date);
    document.getElementById('overviewDate').textContent =
      d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

    // Table
    const tbody = document.getElementById('overviewBody');
    if (!data.clients.length) {
      tbody.innerHTML = `<tr><td colspan="8"><div class="empty-state"><div class="empty-icon">👥</div><div class="empty-title">No active clients yet</div><div class="empty-desc">Add your first client to get started.</div></div></td></tr>`;
      return;
    }

    tbody.innerHTML = data.clients.map(c => {
      const ci = c.today;
      const streak = c.analytics.currentStreak;
      const streakBadge = streak >= 7
        ? `<span class="badge badge-amber">🔥 ${streak}d</span>`
        : streak > 0
        ? `<span class="badge badge-sky">${streak}d</span>`
        : `<span class="badge badge-muted">—</span>`;

      return `<tr>
        <td>
          <div class="flex items-center gap-2">
            <div class="client-avatar" style="width:32px;height:32px;font-size:13px;">${c.name.charAt(0)}</div>
            <div>
              <div style="font-weight:600">${escHtml(c.name)}</div>
              <div class="text-secondary" style="font-size:12px">${escHtml(c.phone)}</div>
            </div>
          </div>
        </td>
        <td>${c.hasCheckedInToday
          ? '<span class="badge badge-green">✅ Done</span>'
          : '<span class="badge badge-rose">❌ Pending</span>'}</td>
        <td>${ci ? habitDot(ci.workoutDone, 'Workout') : '<span class="text-muted">—</span>'}</td>
        <td>${ci ? habitDot(ci.dietDone,    'Diet')    : '<span class="text-muted">—</span>'}</td>
        <td>${ci ? habitDot(ci.waterDone,   'Water')   : '<span class="text-muted">—</span>'}</td>
        <td>${ci ? habitDot(ci.cardioDone,  'Cardio')  : '<span class="text-muted">—</span>'}</td>
        <td>${streakBadge}</td>
        <td>${riskBadge(c.analytics.riskLevel)}</td>
      </tr>`;
    }).join('');

    updateStatus('System online');
  } catch (err) {
    toast('Failed to load dashboard: ' + err.message, 'error');
    updateStatus('Error — check API');
  } finally {
    btn.classList.remove('spinning');
  }
}

// ─────────────────────────────────────────────────────────────────────────────
//  PAGE: CLIENTS
// ─────────────────────────────────────────────────────────────────────────────
let allClients = [];
let editingPhone = null;

async function loadClients() {
  try {
    const res  = await apiFetch('/clients');
    const data = await res.json();
    if (!data.success) throw new Error(data.error);
    allClients = data.clients;
    renderClientsTable();
  } catch (err) {
    toast('Failed to load clients: ' + err.message, 'error');
  }
}

function renderClientsTable() {
  const search = document.getElementById('clientSearch').value.toLowerCase();
  const filter = document.getElementById('clientFilter').value;

  let list = allClients.filter(c => {
    if (filter === 'active'   && !c.active) return false;
    if (filter === 'inactive' && c.active)  return false;
    if (search && !c.name.toLowerCase().includes(search) && !c.phone.includes(search)) return false;
    return true;
  });

  document.getElementById('clientsCount').textContent =
    `${list.length} client${list.length !== 1 ? 's' : ''}`;

  const tbody = document.getElementById('clientsBody');
  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="7"><div class="empty-state"><div class="empty-icon">👥</div><div class="empty-title">No clients found</div><div class="empty-desc">Try a different search or filter, or add a new client.</div></div></td></tr>`;
    return;
  }

  tbody.innerHTML = list.map(c => `
    <tr>
      <td>
        <div class="flex items-center gap-2">
          <div class="client-avatar" style="width:32px;height:32px;font-size:13px;${c.active ? '' : 'opacity:0.5'}">${c.name.charAt(0)}</div>
          <span style="font-weight:600;${c.active ? '' : 'opacity:0.6'}">${escHtml(c.name)}</span>
        </div>
      </td>
      <td><span style="font-family:monospace;font-size:13px">${escHtml(c.phone)}</span></td>
      <td><span class="text-secondary">${escHtml(c.goal || '—')}</span></td>
      <td><span class="text-muted">${c.joinDate || '—'}</span></td>
      <td><span class="text-secondary">${c.weight ? c.weight + ' kg' : '—'}</span></td>
      <td>${c.active
        ? '<span class="badge badge-green">Active</span>'
        : '<span class="badge badge-muted">Inactive</span>'}</td>
      <td>
        <div class="flex items-center gap-2">
          <button class="btn btn-ghost btn-sm" onclick="openEditClient('${escAttr(c.phone)}')">✏️ Edit</button>
          ${c.active
            ? `<button class="btn btn-danger btn-sm" onclick="toggleClient('${escAttr(c.phone)}', false)">Deactivate</button>`
            : `<button class="btn btn-success btn-sm" onclick="toggleClient('${escAttr(c.phone)}', true)">Activate</button>`
          }
          <button class="btn btn-warning btn-sm" onclick="openCheckinModal('${escAttr(c.phone)}','${escAttr(c.name)}')">Log Check-In</button>
        </div>
      </td>
    </tr>
  `).join('');
}

async function toggleClient(phone, active) {
  try {
    const action = active ? 'activate' : 'deactivate';
    const res  = await apiFetch(`/clients/${encodeURIComponent(phone)}/${action}`, { method: 'PATCH' });
    const data = await res.json();
    if (!data.success) throw new Error(data.error);
    toast(`Client ${active ? 'activated' : 'deactivated'}`, 'success');
    await loadClients();
  } catch (err) {
    toast('Error: ' + err.message, 'error');
  }
}

// ── CLIENT MODAL ─────────────────────────────────────────────────────────────
function openAddClient() {
  editingPhone = null;
  document.getElementById('clientModalTitle').textContent = 'Add New Client';
  document.getElementById('clientModalSave').textContent  = 'Add Client';
  document.getElementById('inputPhone').disabled = false;
  ['inputName','inputPhone','inputWeight','inputHeight','inputTargetWeight'].forEach(id => {
    document.getElementById(id).value = '';
  });
  document.getElementById('inputGoal').value = 'General Fitness';
  document.getElementById('clientModal').classList.remove('hidden');
  document.getElementById('inputName').focus();
}

function openEditClient(phone) {
  const c = allClients.find(x => x.phone === phone);
  if (!c) return;
  editingPhone = phone;
  document.getElementById('clientModalTitle').textContent = 'Edit Client';
  document.getElementById('clientModalSave').textContent  = 'Save Changes';
  document.getElementById('inputName').value         = c.name || '';
  document.getElementById('inputPhone').value        = c.phone || '';
  document.getElementById('inputPhone').disabled     = true; // phone is the key
  document.getElementById('inputGoal').value         = c.goal || 'General Fitness';
  document.getElementById('inputWeight').value       = c.weight || '';
  document.getElementById('inputHeight').value       = c.height || '';
  document.getElementById('inputTargetWeight').value = c.targetWeight || '';
  document.getElementById('clientModal').classList.remove('hidden');
  document.getElementById('inputName').focus();
}

function closeClientModal() {
  document.getElementById('clientModal').classList.add('hidden');
}

async function saveClient() {
  const name         = document.getElementById('inputName').value.trim();
  const phone        = document.getElementById('inputPhone').value.trim();
  const goal         = document.getElementById('inputGoal').value;
  const weight       = document.getElementById('inputWeight').value;
  const height       = document.getElementById('inputHeight').value;
  const targetWeight = document.getElementById('inputTargetWeight').value;

  if (!name) { toast('Name is required', 'error'); return; }

  const saveBtn = document.getElementById('clientModalSave');
  saveBtn.disabled = true;
  saveBtn.textContent = 'Saving…';

  try {
    let res, data;
    if (editingPhone) {
      res  = await apiFetch(`/clients/${encodeURIComponent(editingPhone)}`, {
        method: 'PATCH',
        body: JSON.stringify({ name, goal, weight: weight || undefined, height: height || undefined, targetWeight: targetWeight || undefined }),
      });
    } else {
      if (!phone) { toast('Phone is required', 'error'); return; }
      res  = await apiFetch('/clients', {
        method: 'POST',
        body: JSON.stringify({ name, phone, goal, weight: weight || undefined, height: height || undefined, targetWeight: targetWeight || undefined }),
      });
    }
    data = await res.json();
    if (!data.success) throw new Error(data.error);
    toast(editingPhone ? 'Client updated!' : 'Client added!', 'success');
    closeClientModal();
    await loadClients();
  } catch (err) {
    toast('Error: ' + err.message, 'error');
  } finally {
    saveBtn.disabled = false;
    saveBtn.textContent = editingPhone ? 'Save Changes' : 'Add Client';
  }
}

// ── MANUAL CHECK-IN MODAL ────────────────────────────────────────────────────
let checkinPhone = null;

function openCheckinModal(phone, name) {
  checkinPhone = phone;
  document.getElementById('checkinModalTitle').textContent = `Log Check-In`;
  document.getElementById('checkinModalName').textContent  = `📋 ${name}`;
  ['ci-workout','ci-diet','ci-water','ci-cardio'].forEach(id => {
    document.getElementById(id).checked = false;
  });
  document.getElementById('checkinModal').classList.remove('hidden');
}

function closeCheckinModal() {
  document.getElementById('checkinModal').classList.add('hidden');
  checkinPhone = null;
}

async function saveCheckin() {
  if (!checkinPhone) return;
  const saveBtn = document.getElementById('checkinModalSave');
  saveBtn.disabled = true; saveBtn.textContent = 'Saving…';
  try {
    const res = await apiFetch(`/clients/${encodeURIComponent(checkinPhone)}/checkin`, {
      method: 'POST',
      body: JSON.stringify({
        workoutDone: document.getElementById('ci-workout').checked,
        dietDone:    document.getElementById('ci-diet').checked,
        waterDone:   document.getElementById('ci-water').checked,
        cardioDone:  document.getElementById('ci-cardio').checked,
      }),
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error);
    toast('Check-in logged!', 'success');
    closeCheckinModal();
    if (currentPage === 'checkins') loadCheckins();
    if (currentPage === 'overview') loadOverview();
  } catch (err) {
    toast('Error: ' + err.message, 'error');
  } finally {
    saveBtn.disabled = false; saveBtn.textContent = 'Save Check-In';
  }
}

// ─────────────────────────────────────────────────────────────────────────────
//  PAGE: CHECK-INS
// ─────────────────────────────────────────────────────────────────────────────
async function loadCheckins() {
  const grid = document.getElementById('checkinGrid');
  grid.innerHTML = `<div class="loading-overlay" style="grid-column:1/-1"><div class="spinner"></div> Loading…</div>`;

  try {
    const [todayRes, clientsRes] = await Promise.all([
      apiFetch('/analytics/today'),
      apiFetch('/clients'),
    ]);
    const todayData   = await todayRes.json();
    const clientsData = await clientsRes.json();
    if (!todayData.success) throw new Error(todayData.error);

    const activeClients = clientsData.clients.filter(c => c.active);
    const checkins      = todayData.checkIns || [];

    document.getElementById('checkinSummary').textContent =
      `${checkins.length} of ${todayData.total} clients responded · ${todayData.date}`;

    if (!activeClients.length) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><div class="empty-icon">👥</div><div class="empty-title">No active clients</div><div class="empty-desc">Add clients to start tracking check-ins.</div></div>`;
      return;
    }

    grid.innerHTML = activeClients.map(client => {
      const ci = checkins.find(c => c.phone === client.phone);
      const hasCI = !!ci;

      return `
        <div class="checkin-card ${hasCI ? 'checked-in' : 'not-checked-in'}">
          <div class="client-card-header">
            <div class="flex items-center gap-2">
              <div class="client-avatar">${client.name.charAt(0)}</div>
              <div class="client-info">
                <div class="client-name">${escHtml(client.name)}</div>
                <div class="client-phone">${escHtml(client.phone)}</div>
              </div>
            </div>
            ${hasCI
              ? '<span class="badge badge-green">✅ Checked In</span>'
              : '<span class="badge badge-rose">⏳ Pending</span>'}
          </div>

          ${hasCI ? `
            <div class="habit-grid">
              ${habitDot(ci.workoutDone, 'Workout')}
              ${habitDot(ci.dietDone,    'Diet')}
              ${habitDot(ci.waterDone,   'Water')}
              ${habitDot(ci.cardioDone,  'Cardio')}
              <span class="text-xs text-secondary" style="margin-left:4px">W · D · H₂O · C</span>
            </div>
          ` : `
            <div class="text-xs text-muted">No check-in received via WhatsApp yet.</div>
          `}

          <div class="flex gap-2">
            <button class="btn btn-ghost btn-sm w-full" onclick="openCheckinModal('${escAttr(client.phone)}','${escAttr(client.name)}')">
              📋 Log Manually
            </button>
            <button class="btn btn-ghost btn-sm" onclick="viewClientAnalytics('${escAttr(client.phone)}')">📈</button>
          </div>
        </div>
      `;
    }).join('');

  } catch (err) {
    toast('Failed to load check-ins: ' + err.message, 'error');
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><div class="empty-icon">⚠️</div><div class="empty-title">Failed to load</div><div class="empty-desc">${escHtml(err.message)}</div></div>`;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
//  PAGE: ANALYTICS
// ─────────────────────────────────────────────────────────────────────────────
let chartInstances = {};

function loadAnalyticsPage() {
  // Populate client selector
  apiFetch('/clients').then(r => r.json()).then(data => {
    if (!data.success) return;
    const sel = document.getElementById('analyticsSelect');
    const active = data.clients.filter(c => c.active);
    sel.innerHTML = '<option value="">— Select a client —</option>' +
      active.map(c => `<option value="${escAttr(c.phone)}">${escHtml(c.name)}</option>`).join('');
  });
}

function viewClientAnalytics(phone) {
  navigate('analytics');
  setTimeout(() => {
    const sel = document.getElementById('analyticsSelect');
    sel.value = phone;
    sel.dispatchEvent(new Event('change'));
  }, 100);
}

async function loadClientAnalytics(phone) {
  const content = document.getElementById('analyticsContent');
  content.innerHTML = `<div class="loading-overlay"><div class="spinner"></div> Loading analytics…</div>`;

  // Destroy existing charts
  Object.values(chartInstances).forEach(c => c.destroy());
  chartInstances = {};

  try {
    const res  = await apiFetch(`/analytics/client/${encodeURIComponent(phone)}`);
    const data = await res.json();
    if (!data.success) throw new Error(data.error);

    const a = data.analytics;
    const c = a.client;
    const riskColor = a.riskLevel === 'HIGH' ? 'rose' : a.riskLevel === 'MEDIUM' ? 'amber' : 'green';

    content.innerHTML = `
      <!-- Header Row -->
      <div class="flex items-center gap-3" style="flex-wrap:wrap;">
        <div class="client-avatar" style="width:52px;height:52px;font-size:22px;">${c.name ? c.name.charAt(0) : '?'}</div>
        <div>
          <div style="font-size:20px;font-weight:800">${escHtml(c.name || 'Unknown')}</div>
          <div class="text-secondary text-sm">${escHtml(c.phone || '')} · ${escHtml(c.goal || '')}</div>
        </div>
        <div class="ml-auto flex gap-2" style="flex-wrap:wrap;">
          ${riskBadge(a.riskLevel)}
          <span class="badge badge-sky">🔥 ${a.currentStreak}d streak</span>
          <button class="btn btn-ghost btn-sm" onclick="openMeasurementModal('${escAttr(phone)}')">📏 Log Measurement</button>
        </div>
      </div>

      <!-- Key Metrics -->
      <div class="metrics-grid">
        <div class="metric-box">
          <div class="metric-val" style="color:var(--accent-light)">${a.monthly.consistency}%</div>
          <div class="metric-lbl">Monthly Consistency</div>
        </div>
        <div class="metric-box">
          <div class="metric-val" style="color:var(--success-light)">${a.currentStreak}</div>
          <div class="metric-lbl">Current Streak</div>
        </div>
        <div class="metric-box">
          <div class="metric-val" style="color:var(--warning-light)">${a.weekly.workoutPct}%</div>
          <div class="metric-lbl">Workout (7d)</div>
        </div>
        <div class="metric-box">
          <div class="metric-val" style="color:var(--info)">${a.weekly.dietPct}%</div>
          <div class="metric-lbl">Diet (7d)</div>
        </div>
        <div class="metric-box">
          <div class="metric-val" style="color:var(--accent-light)">${a.lastCheckinDaysAgo > 90 ? 'Never' : a.lastCheckinDaysAgo + 'd'}</div>
          <div class="metric-lbl">Last Check-In</div>
        </div>
        <div class="metric-box">
          <div class="metric-val" style="color:var(--${riskColor === 'rose' ? 'danger' : riskColor === 'amber' ? 'warning' : 'success'}-light)">${a.riskLevel}</div>
          <div class="metric-lbl">Risk Level</div>
        </div>
      </div>

      <!-- Charts Row -->
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px;">
        <div class="chart-card">
          <div class="section-title" style="margin-bottom:14px;">📅 7-Day Habits</div>
          <canvas id="chartWeekly"></canvas>
        </div>
        <div class="chart-card">
          <div class="section-title" style="margin-bottom:14px;">📆 Monthly Breakdown</div>
          <canvas id="chartMonthly"></canvas>
        </div>
        <div class="chart-card">
          <div class="section-title" style="margin-bottom:14px;">🎯 Habit Balance</div>
          <canvas id="chartHabits"></canvas>
        </div>
      </div>

      <!-- Progress Bars -->
      <div class="card">
        <div class="card-header"><div class="section-title">Monthly Consistency Breakdown</div></div>
        <div class="card-body" style="display:flex;flex-direction:column;gap:12px;">
          ${['Workout','Diet','Water','Cardio'].map((label, i) => {
            const pcts = [a.monthly.workoutPct, a.monthly.dietPct, a.monthly.waterPct, a.monthly.cardioPct];
            const colors = ['indigo','green','sky','amber'];
            const pct = pcts[i];
            return `<div class="progress-row">
              <span class="progress-label">${label}</span>
              <div class="progress-track"><div class="progress-fill" style="width:${pct}%;background:var(--${colors[i] === 'indigo' ? 'accent' : colors[i] === 'green' ? 'success' : colors[i] === 'sky' ? 'info' : 'warning'})"></div></div>
              <span class="progress-pct">${pct}%</span>
            </div>`;
          }).join('')}
        </div>
      </div>

      <!-- Insights -->
      <div class="card">
        <div class="card-header"><div class="section-title">🧠 Coach Insights</div></div>
        <div class="card-body">
          <div class="insights-list">
            ${(a.insights || []).map(i => `
              <div class="insight-item">
                <div class="insight-bullet">💡</div>
                <div>${escHtml(i)}</div>
              </div>
            `).join('') || '<div class="text-muted text-sm">Not enough data yet.</div>'}
          </div>
        </div>
      </div>

      <!-- Measurements -->
      <div class="card">
        <div class="card-header">
          <div class="section-title">📏 Measurement History</div>
          <button class="btn btn-ghost btn-sm" onclick="openMeasurementModal('${escAttr(phone)}')">+ Log</button>
        </div>
        <div class="card-body" id="measurementHistory">
          ${renderMeasurementHistory(a.measurements)}
        </div>
      </div>
    `;

    // Build charts after DOM renders
    setTimeout(() => buildCharts(a), 50);

  } catch (err) {
    content.innerHTML = `<div class="empty-state"><div class="empty-icon">⚠️</div><div class="empty-title">Failed to load</div><div class="empty-desc">${escHtml(err.message)}</div></div>`;
  }
}

function renderMeasurementHistory(measurements) {
  if (!measurements || !measurements.length) {
    return '<div class="text-muted text-sm">No measurements logged yet.</div>';
  }
  return `<div class="measurement-history">
    ${[...measurements].reverse().slice(0, 10).map(m => {
      const pills = [];
      if (m.weight)     pills.push(`⚖️ ${m.weight}kg`);
      if (m.bmi)        pills.push(`BMI ${m.bmi}`);
      if (m.bodyFat)    pills.push(`${m.bodyFat}% BF`);
      if (m.waist)      pills.push(`Waist ${m.waist}`);
      if (m.chest)      pills.push(`Chest ${m.chest}`);
      if (m.arms)       pills.push(`Arms ${m.arms}`);
      return `<div class="measurement-row">
        <span class="measurement-date">${m.date}</span>
        <div class="measurement-pills">
          ${pills.map(p => `<span class="measurement-pill">${p}</span>`).join('')}
          ${m.notes ? `<span class="text-muted text-xs">${escHtml(m.notes)}</span>` : ''}
        </div>
      </div>`;
    }).join('')}
  </div>`;
}

function buildCharts(a) {
  const CHART_DEFAULTS = {
    plugins: { legend: { labels: { color: '#94a3b8', font: { family: 'Inter', size: 12 } } } },
    scales: {
      x: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#475569', font: { family: 'Inter', size: 11 } } },
      y: { grid: { color: 'rgba(255,255,255,0.04)' }, ticks: { color: '#475569', font: { family: 'Inter', size: 11 } }, min: 0, max: 100 },
    },
  };

  // Weekly bar chart — 7 days
  const weeklyEl = document.getElementById('chartWeekly');
  if (weeklyEl) {
    const days = a.weekly.days || [];
    const labels = days.map(d => {
      const date = new Date(d.date);
      return date.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' });
    });
    chartInstances.weekly = new Chart(weeklyEl, {
      type: 'bar',
      data: {
        labels: labels.length ? labels : ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],
        datasets: [
          { label: 'Workout', data: days.map(d => d.workoutDone ? 100 : 0), backgroundColor: 'rgba(99,102,241,0.7)', borderRadius: 4 },
          { label: 'Diet',    data: days.map(d => d.dietDone    ? 100 : 0), backgroundColor: 'rgba(16,185,129,0.7)',  borderRadius: 4 },
          { label: 'Water',   data: days.map(d => d.waterDone   ? 100 : 0), backgroundColor: 'rgba(56,189,248,0.7)',  borderRadius: 4 },
          { label: 'Cardio',  data: days.map(d => d.cardioDone  ? 100 : 0), backgroundColor: 'rgba(245,158,11,0.7)', borderRadius: 4 },
        ],
      },
      options: { ...CHART_DEFAULTS, responsive: true, maintainAspectRatio: true },
    });
  }

  // Monthly breakdown — week by week
  const monthlyEl = document.getElementById('chartMonthly');
  if (monthlyEl) {
    const wb = a.monthly.weeklyBreakdown || [];
    chartInstances.monthly = new Chart(monthlyEl, {
      type: 'line',
      data: {
        labels: wb.map(w => w.label),
        datasets: [
          { label: 'Workout', data: wb.map(w => w.workoutPct), borderColor: '#6366f1', backgroundColor: 'rgba(99,102,241,0.1)', tension: 0.4, fill: true, pointBackgroundColor: '#6366f1' },
          { label: 'Diet',    data: wb.map(w => w.dietPct),    borderColor: '#10b981', backgroundColor: 'rgba(16,185,129,0.1)',  tension: 0.4, fill: true, pointBackgroundColor: '#10b981' },
        ],
      },
      options: { ...CHART_DEFAULTS, responsive: true, maintainAspectRatio: true },
    });
  }

  // Habit doughnut
  const habitsEl = document.getElementById('chartHabits');
  if (habitsEl) {
    chartInstances.habits = new Chart(habitsEl, {
      type: 'doughnut',
      data: {
        labels: ['Workout','Diet','Water','Cardio'],
        datasets: [{
          data: [a.monthly.workoutPct, a.monthly.dietPct, a.monthly.waterPct, a.monthly.cardioPct],
          backgroundColor: ['rgba(99,102,241,0.8)','rgba(16,185,129,0.8)','rgba(56,189,248,0.8)','rgba(245,158,11,0.8)'],
          borderColor: 'rgba(0,0,0,0)',
          borderRadius: 4,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        plugins: { legend: { position: 'bottom', labels: { color: '#94a3b8', font: { family: 'Inter', size: 12 }, padding: 14 } } },
        cutout: '65%',
      },
    });
  }
}

// ── MEASUREMENT MODAL ────────────────────────────────────────────────────────
let measurementPhone = null;

function openMeasurementModal(phone) {
  measurementPhone = phone;
  ['m-weight','m-bmi','m-bodyFat','m-chest','m-waist','m-arms','m-shoulders','m-thighs','m-hips','m-notes'].forEach(id => {
    document.getElementById(id).value = '';
  });
  document.getElementById('measurementModal').classList.remove('hidden');
}

function closeMeasurementModal() {
  document.getElementById('measurementModal').classList.add('hidden');
  measurementPhone = null;
}

async function saveMeasurement() {
  if (!measurementPhone) return;
  const saveBtn = document.getElementById('measurementModalSave');
  saveBtn.disabled = true; saveBtn.textContent = 'Saving…';
  try {
    const payload = {};
    ['weight','bmi','bodyFat','chest','waist','arms','shoulders','thighs','hips','notes'].forEach(field => {
      const val = document.getElementById(`m-${field}`).value;
      if (val) payload[field] = isNaN(val) ? val : parseFloat(val);
    });
    const res = await apiFetch(`/clients/${encodeURIComponent(measurementPhone)}/measurements`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error);
    toast('Measurement saved!', 'success');
    closeMeasurementModal();
    // Reload analytics if on that page
    const sel = document.getElementById('analyticsSelect');
    if (currentPage === 'analytics' && sel.value === measurementPhone) {
      loadClientAnalytics(measurementPhone);
    }
  } catch (err) {
    toast('Error: ' + err.message, 'error');
  } finally {
    saveBtn.disabled = false; saveBtn.textContent = 'Save Measurement';
  }
}

// ─────────────────────────────────────────────────────────────────────────────
//  PAGE: AUTOMATIONS
// ─────────────────────────────────────────────────────────────────────────────
const AUTOMATIONS = [
  {
    id:       'reminders',
    name:     'Daily Reminders',
    icon:     '⏰',
    desc:     'Sends the daily check-in prompt to all active clients asking about workout, diet, water, and cardio.',
    schedule: 'Daily at 8:00 AM IST',
  },
  {
    id:       'risk-alerts',
    name:     'Risk Alerts',
    icon:     '🚨',
    desc:     'Checks all active clients for high-risk status (3+ days inactive or <40% consistency) and alerts trainer.',
    schedule: 'Daily at 8:00 PM IST',
  },
  {
    id:       'summary',
    name:     'Daily Trainer Summary',
    icon:     '📊',
    desc:     'Sends the trainer a full end-of-day report showing who checked in and who didn\'t respond.',
    schedule: 'Daily at 9:00 PM IST',
  },
  {
    id:       'weekly-clients',
    name:     'Weekly Client Reports',
    icon:     '📈',
    desc:     'Sends each client their personalized 7-day performance report with scores, streak, and motivational message.',
    schedule: 'Every Sunday at 8:00 PM IST',
  },
  {
    id:       'weekly-trainer',
    name:     'Weekly Trainer Analytics',
    icon:     '📋',
    desc:     'Sends the trainer a full week overview — top performers, needs-attention list, and risk summary.',
    schedule: 'Every Sunday at 9:00 PM IST',
  },
  {
    id:       'monthly-clients',
    name:     'Monthly Client Reports',
    icon:     '🏆',
    desc:     'Sends each client their monthly transformation report including body changes and week-by-week breakdown.',
    schedule: '1st of each month at 8:00 PM IST',
  },
  {
    id:       'monthly-trainer',
    name:     'Monthly Trainer Overview',
    icon:     '📅',
    desc:     'Sends the trainer a full monthly overview with per-client stats, insights, and overall program health.',
    schedule: '1st of each month at 9:00 PM IST',
  },
];

function renderAutomations() {
  const grid = document.getElementById('automationGrid');
  grid.innerHTML = AUTOMATIONS.map(a => `
    <div class="automation-card" id="auto-card-${a.id}">
      <div class="automation-icon">${a.icon}</div>
      <div>
        <div class="automation-name">${a.name}</div>
        <div class="automation-schedule">${a.schedule}</div>
      </div>
      <div class="automation-desc">${a.desc}</div>
      <button class="btn btn-primary btn-sm" id="trigger-${a.id}" onclick="triggerAutomation('${a.id}')">
        ▶ Trigger Now
      </button>
      <div class="trigger-result" id="result-${a.id}"></div>
    </div>
  `).join('');
}

async function triggerAutomation(id) {
  const btn    = document.getElementById(`trigger-${id}`);
  const result = document.getElementById(`result-${id}`);
  btn.disabled = true;
  btn.textContent = '⏳ Sending…';
  result.className = 'trigger-result';
  result.textContent = '';

  try {
    const res  = await apiFetch(`/trigger/${id}`, { method: 'POST' });
    const data = await res.json();
    if (!data.success) throw new Error(data.error);

    const r = data.result;
    let msg = '✅ Triggered successfully!';
    if (r && r.sent !== undefined) msg = `✅ Sent to ${r.sent} client${r.sent !== 1 ? 's' : ''}${r.failed ? ` (${r.failed} failed)` : ''}.`;
    if (r && r.alertsSent !== undefined) msg = `✅ ${r.alertsSent} risk alert${r.alertsSent !== 1 ? 's' : ''} sent.`;
    if (r && r.success !== undefined) msg = `✅ Report sent to trainer.`;

    result.textContent = msg;
    result.className   = 'trigger-result success';
    toast(msg, 'success');
  } catch (err) {
    result.textContent = '❌ ' + err.message;
    result.className   = 'trigger-result error';
    toast('Trigger failed: ' + err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = '▶ Trigger Now';
  }
}

// ─────────────────────────────────────────────────────────────────────────────
//  STATUS
// ─────────────────────────────────────────────────────────────────────────────
function updateStatus(msg) {
  document.getElementById('statusText').textContent = msg;
}

async function checkHealth() {
  try {
    const res  = await fetch('/health');
    const data = await res.json();
    if (data.status === 'ok') {
      updateStatus(`v${data.version} · ${Math.floor(data.uptime / 60)}m uptime`);
    }
  } catch {
    updateStatus('Cannot reach server');
  }
}

// ─────────────────────────────────────────────────────────────────────────────
//  UTILITIES
// ─────────────────────────────────────────────────────────────────────────────
function escHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escAttr(str) {
  return String(str || '').replace(/'/g, "\\'");
}

// ─────────────────────────────────────────────────────────────────────────────
//  INIT — wire up all event listeners
// ─────────────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  updateTopbarDate();

  // Sidebar navigation
  document.querySelectorAll('.nav-item[data-page]').forEach(el => {
    el.addEventListener('click', () => navigate(el.dataset.page));
  });

  // Refresh button
  document.getElementById('refreshBtn').addEventListener('click', () => {
    switch (currentPage) {
      case 'overview':  loadOverview(); break;
      case 'clients':   loadClients(); break;
      case 'checkins':  loadCheckins(); break;
      case 'analytics': {
        const v = document.getElementById('analyticsSelect').value;
        if (v) loadClientAnalytics(v);
        break;
      }
    }
  });

  // Hamburger (mobile)
  document.getElementById('hamburger').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
  });

  // Client modal
  document.getElementById('addClientBtn').addEventListener('click', openAddClient);
  document.getElementById('clientModalClose').addEventListener('click', closeClientModal);
  document.getElementById('clientModalCancel').addEventListener('click', closeClientModal);
  document.getElementById('clientModalSave').addEventListener('click', saveClient);

  // Check-in modal
  document.getElementById('checkinModalClose').addEventListener('click', closeCheckinModal);
  document.getElementById('checkinModalCancel').addEventListener('click', closeCheckinModal);
  document.getElementById('checkinModalSave').addEventListener('click', saveCheckin);
  document.getElementById('checkinRefresh').addEventListener('click', loadCheckins);

  // Measurement modal
  document.getElementById('measurementModalClose').addEventListener('click', closeMeasurementModal);
  document.getElementById('measurementModalCancel').addEventListener('click', closeMeasurementModal);
  document.getElementById('measurementModalSave').addEventListener('click', saveMeasurement);

  // Close modals on backdrop click
  ['clientModal','checkinModal','measurementModal','apiKeyModal'].forEach(id => {
    document.getElementById(id).addEventListener('click', (e) => {
      if (e.target.id === id) document.getElementById(id).classList.add('hidden');
    });
  });

  // Client search / filter
  document.getElementById('clientSearch').addEventListener('input', renderClientsTable);
  document.getElementById('clientFilter').addEventListener('change', renderClientsTable);

  // Analytics selector
  document.getElementById('analyticsSelect').addEventListener('change', (e) => {
    if (e.target.value) loadClientAnalytics(e.target.value);
    else {
      Object.values(chartInstances).forEach(c => c.destroy());
      chartInstances = {};
      document.getElementById('analyticsContent').innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">📈</div>
          <div class="empty-title">Select a client above</div>
          <div class="empty-desc">Choose a client to view their analytics, charts, and coaching insights.</div>
        </div>`;
    }
  });

  // API Key modal
  document.getElementById('apiKeyBtn').addEventListener('click', () => {
    document.getElementById('apiKeyInput').value = getApiKey();
    document.getElementById('apiKeyModal').classList.remove('hidden');
  });
  document.getElementById('apiKeyModalClose').addEventListener('click', () => {
    document.getElementById('apiKeyModal').classList.add('hidden');
  });
  document.getElementById('apiKeyCancel').addEventListener('click', () => {
    document.getElementById('apiKeyModal').classList.add('hidden');
  });
  document.getElementById('apiKeySave').addEventListener('click', () => {
    setApiKey(document.getElementById('apiKeyInput').value.trim());
    document.getElementById('apiKeyModal').classList.add('hidden');
    toast('API key saved!', 'success');
  });

  // Keyboard: close modals with Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      ['clientModal','checkinModal','measurementModal','apiKeyModal'].forEach(id => {
        document.getElementById(id).classList.add('hidden');
      });
    }
  });

  // Initial load
  checkHealth();
  loadOverview();
});
