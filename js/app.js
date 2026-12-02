// ==============================================================================
// MEDASSIST — APP LOGIC
// Modified by: Antigravity (Advanced AI Coding Assistant)
// Description: Implements asynchronous app data initialization on startup.
// ==============================================================================

let currentPage = 'dashboard';
let currentDose = null;
let weekOffset = 0;
let selectedDay = null;
let adherenceChart = null;
let reportChart = null;
let medBreakdownChart = null;

// ---- INIT ----
document.addEventListener('DOMContentLoaded', async () => {
  // Initialize app data from backend database (with localStorage fallback)
  await initAppData();

  // Update sidebar profile with user details
  const s = getSettings();
  if (s && s.name) {
    document.querySelector('.profile-name').textContent = s.name;
    document.querySelector('.profile-avatar').textContent = s.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
    const firstName = s.name.split(' ')[0];
    const greetingNameEl = document.getElementById('greeting-name');
    if (greetingNameEl) greetingNameEl.textContent = firstName;
  }

  // Greet
  const hour = new Date().getHours();
  const g = hour < 12 ? 'Morning' : hour < 17 ? 'Afternoon' : 'Evening';
  document.getElementById('greeting-time').textContent = g;
  document.getElementById('todayDate').textContent = new Date().toLocaleDateString('en-IN', {weekday:'short',month:'short',day:'numeric'});
  selectedDay = new Date().toISOString().split('T')[0];

  // Apply saved settings
  if (s.darkMode) { document.body.classList.add('dark'); document.getElementById('tog-dark').checked = true; }
  if (s.fontSize !== 'normal') document.body.classList.add('font-' + s.fontSize);

  // Nav
  document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', e => {
      e.preventDefault();
      switchPage(item.dataset.page);
      if (window.innerWidth <= 768) closeMobileSidebar();
    });
  });

  // Menu toggle
  document.getElementById('menuToggle').addEventListener('click', () => {
    const s = document.getElementById('sidebar');
    s.classList.toggle('mobile-open');
    document.getElementById('overlay').classList.toggle('open');
  });

  document.getElementById('overlay').addEventListener('click', closeMobileSidebar);

  // Notifications
  document.getElementById('notifBtn').addEventListener('click', () => {
    document.getElementById('notifPanel').classList.toggle('open');
    document.getElementById('overlay').classList.toggle('open');
    renderNotifications();
  });

  // Theme
  document.getElementById('themeToggle').addEventListener('click', toggleTheme);
  document.getElementById('tog-dark')?.addEventListener('change', e => {
    document.body.classList.toggle('dark', e.target.checked);
    const s = getSettings(); s.darkMode = e.target.checked; saveSettings(s);
  });

  // Medication search
  document.getElementById('medSearch').addEventListener('input', renderMedications);

  // Frequency change
  document.getElementById('medFrequency').addEventListener('change', updateTimeInputs);

  // Add med btn
  document.getElementById('addMedBtn').addEventListener('click', openAddMedModal);
  document.getElementById('addCaregiverBtn').addEventListener('click', () => openModal('addCaregiverModal'));

  // Schedule nav
  document.getElementById('prevWeek').addEventListener('click', () => { weekOffset--; renderWeekGrid(); });
  document.getElementById('nextWeek').addEventListener('click', () => { weekOffset++; renderWeekGrid(); });

  // History filter
  document.getElementById('historyFilter').addEventListener('change', renderHistory);
  document.getElementById('historyDate').addEventListener('change', renderHistory);

  // AI enter key
  document.getElementById('aiInput').addEventListener('keydown', e => { if (e.key === 'Enter') sendAIMessage(); });

  // Font size
  document.getElementById('s-font').addEventListener('change', e => {
    document.body.classList.remove('font-large','font-xlarge');
    if (e.target.value !== 'normal') document.body.classList.add('font-' + e.target.value);
  });

  // Color picker
  renderColorPicker();

  // Init color picker selection
  initMedColorPicker();

  // Sidebar Profile click handler to log out
  document.querySelector('.sidebar-profile')?.addEventListener('click', () => {
    if (confirm('Are you sure you want to log out?')) {
      logoutUser();
    }
  });

  renderDashboard();
  renderNotifBadge();

  // Auto-remind every minute
  setInterval(checkReminders, 60000);
});

function closeMobileSidebar() {
  document.getElementById('sidebar').classList.remove('mobile-open');
  document.getElementById('overlay').classList.remove('open');
  document.getElementById('notifPanel').classList.remove('open');
}

// ---- NAVIGATION ----
function switchPage(page) {
  currentPage = page;
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  const targetPage = document.getElementById('page-' + page);
  if (targetPage) targetPage.classList.add('active');
  const targetNav = document.querySelector(`.nav-item[data-page="${page}"]`);
  if (targetNav) targetNav.classList.add('active');

  const titles = {
    dashboard: 'Dashboard', scanner: 'Medicine Camera Scanner',
    medications: 'Medications', vitals: 'Health Vitals Tracker', schedule: 'Schedule',
    history: 'History', caregiver: 'Caregiver Portal',
    'ai-assistant': 'AI Health Assistant', reports: 'Reports & Share', settings: 'Settings'
  };
  document.getElementById('topbarTitle').textContent = titles[page] || page;

  if (page === 'dashboard') renderDashboard();
  else if (page === 'scanner') initScannerSpace();
  else if (page === 'vitals') renderVitalsPage();
  else if (page === 'medications') renderMedications();
  else if (page === 'schedule') renderSchedulePage();
  else if (page === 'history') renderHistory();
  else if (page === 'caregiver') renderCaregivers();
  else if (page === 'reports') renderReports();
  else if (page === 'settings') loadSettingsForm();
}

// ---- DASHBOARD ----
function renderDashboard() {
  const stats = getStats();
  document.getElementById('stat-taken').textContent = stats.taken;
  document.getElementById('stat-pending').textContent = stats.pending;
  document.getElementById('stat-missed').textContent = stats.missed;
  document.getElementById('stat-adherence').textContent = stats.adherence + '%';

  renderDashboardSafetyAlerts();
  renderTodaySchedule();
  renderMedSummary();
  renderAdherenceChart();
  renderStreakSection();
}

function renderDashboardSafetyAlerts() {
  // 1. Check Drug Interactions
  const activeMeds = getMeds().filter(m => m.active);
  const interactions = checkDrugInteractions(activeMeds);
  const interactionBanner = document.getElementById('dashboardInteractionBanner');
  if (interactionBanner) {
    if (interactions.length > 0) {
      interactionBanner.style.display = 'flex';
      const first = interactions[0];
      document.getElementById('interactionBannerTitle').textContent = `⚠️ Safety Warning: ${first.med1} + ${first.med2}`;
      document.getElementById('interactionBannerText').textContent = first.title + ' — ' + first.mechanism;
    } else {
      interactionBanner.style.display = 'none';
    }
  }

  // 2. Check Low Supply for 1-Tap Refill
  const lowSupplyMed = activeMeds.find(m => m.supply !== undefined && m.supply <= (m.refill || 7));
  const refillBanner = document.getElementById('dashboardRefillBanner');
  if (refillBanner) {
    if (lowSupplyMed) {
      refillBanner.style.display = 'flex';
      document.getElementById('refillBannerTitle').textContent = `Low Supply Alert: ${lowSupplyMed.name} (${lowSupplyMed.supply} pills remaining)`;
      document.getElementById('refillBannerText').textContent = `Configured refill threshold is ${lowSupplyMed.refill || 7} pills. Tap to transmit instant refill requisition.`;
    } else {
      refillBanner.style.display = 'none';
    }
  }
}

function renderTodaySchedule() {
  const schedule = getTodaySchedule();
  const container = document.getElementById('todaySchedule');
  
  if (!schedule.length) {
    container.innerHTML = '<div class="empty-state"><i class="fa-solid fa-pills"></i><p>No medications scheduled for today.</p></div>';
    return;
  }

  container.innerHTML = schedule.map(dose => {
    const isSnoozed = dose.status === 'snoozed';
    let snoozeText = '';
    if (isSnoozed && dose.snoozedUntil) {
      const dt = new Date(dose.snoozedUntil);
      snoozeText = `⏰ Snoozed until ${formatTime12(dt.toTimeString().slice(0, 5))}`;
    }

    return `
      <div class="dose-item" onclick="openDoseModal(${dose.medId}, '${dose.time}', '${dose.name}', '${dose.dosage}', '${dose.color}', '${dose.food}')">
        <div class="dose-color-dot" style="background:${dose.color}"></div>
        <div class="dose-info">
          <div class="dose-name">${dose.name} ${isSnoozed ? '<span class="tag" style="background:#EDE9FE;color:#6D28D9;font-size:10px;margin-left:6px;">SNOOZED</span>' : ''}</div>
          <div class="dose-detail">${dose.dosage} · ${dose.form || ''} ${getFoodLabel(dose.food)} ${snoozeText ? `<span style="color:#7C3AED;font-weight:600;display:block;">${snoozeText}</span>` : ''}</div>
        </div>
        <div class="dose-time">${formatTime12(dose.time)}</div>
        <div class="dose-status status-${dose.status}">${isSnoozed ? 'Snoozed' : capitalize(dose.status)}</div>
      </div>
    `;
  }).join('');
}

function renderMedSummary() {
  const meds = getMeds().filter(m => m.active);
  const container = document.getElementById('medSummary');
  
  if (!meds.length) {
    container.innerHTML = '<div class="empty-state"><p>No medications added yet.</p></div>';
    return;
  }

  container.innerHTML = meds.map(med => {
    const pct = med.supply !== undefined ? Math.min(100, Math.round((med.supply / 30) * 100)) : 100;
    const supplyColor = pct > 30 ? 'var(--accent)' : pct > 10 ? 'var(--warn)' : 'var(--danger)';
    return `
      <div class="med-summary-item">
        <div class="med-color-pill" style="background:${med.color}"></div>
        <div class="med-summary-info">
          <div class="med-summary-name">${med.name}</div>
          <div class="med-summary-sub">${med.dosage} · ${med.times.join(', ')}</div>
        </div>
        <div class="supply-bar-wrap">
          <div class="supply-bar"><div class="supply-fill" style="width:${pct}%;background:${supplyColor}"></div></div>
          <div class="supply-label">${med.supply ?? '?'} left</div>
        </div>
      </div>
    `;
  }).join('');
}

function renderAdherenceChart() {
  const { labels, data } = getWeeklyChartData();
  const ctx = document.getElementById('adherenceChart').getContext('2d');
  
  if (adherenceChart) adherenceChart.destroy();
  
  adherenceChart = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Adherence %',
        data,
        backgroundColor: data.map(v => v === null ? 'var(--border)' : v >= 80 ? '#10B981' : v >= 50 ? '#F59E0B' : '#EF4444'),
        borderRadius: 6,
      }]
    },
    options: {
      responsive: true,
      plugins: { legend: { display: false }, tooltip: { callbacks: { label: ctx => `${ctx.raw ?? 0}%` } } },
      scales: {
        y: { beginAtZero: true, max: 100, ticks: { callback: v => v + '%' }, grid: { color: 'rgba(0,0,0,0.05)' } },
        x: { grid: { display: false } }
      }
    }
  });
}

function renderStreakSection() {
  const streak = getStreak();
  document.getElementById('streakCount').textContent = streak;
  
  const achievements = [
    { icon: '🔥', label: '3-Day', days: 3 },
    { icon: '⭐', label: '7-Day', days: 7 },
    { icon: '🏆', label: '14-Day', days: 14 },
    { icon: '💎', label: '30-Day', days: 30 },
  ];
  
  document.getElementById('achievementBadges').innerHTML = achievements.map(a => `
    <div class="badge-item ${streak >= a.days ? 'earned' : ''}">
      <span class="badge-icon">${a.icon}</span>
      <span class="badge-label">${a.label}</span>
    </div>
  `).join('');
}

// ---- MEDICATIONS ----
function renderMedications() {
  const meds = getMeds();
  const activeMeds = meds.filter(m => m.active);

  // Check and render interaction shield
  const shieldEl = document.getElementById('medPageInteractionShield');
  if (shieldEl) {
    const interactions = checkDrugInteractions(activeMeds);
    if (interactions.length > 0) {
      shieldEl.style.display = 'flex';
      shieldEl.innerHTML = `
        <div style="display:flex;align-items:center;gap:12px;">
          <i class="fa-solid fa-triangle-exclamation" style="color:#DC2626;font-size:20px;"></i>
          <div>
            <strong style="color:#DC2626;">Clinical Drug Interaction Warning:</strong>
            <span style="font-size:13px;color:var(--text);margin-left:6px;">${interactions.length} active combination(s) flagged with potential contraindications.</span>
          </div>
        </div>
        <button class="btn-small" style="background:#DC2626;color:white;" onclick="openInteractionDetailsModal()">Review Safety Details</button>
      `;
    } else {
      shieldEl.style.display = 'none';
    }
  }

  const query = (document.getElementById('medSearch').value || '').toLowerCase();
  const filtered = query ? meds.filter(m => m.name.toLowerCase().includes(query) || m.dosage.toLowerCase().includes(query)) : meds;
  const container = document.getElementById('medList');
  
  if (!filtered.length) {
    container.innerHTML = '<div class="empty-state"><i class="fa-solid fa-pills"></i><p>No medications found. Add or scan your first medication!</p></div>';
    return;
  }

  container.innerHTML = filtered.map(med => {
    const pct = med.supply !== undefined ? Math.min(100, Math.round((med.supply / 30) * 100)) : 100;
    const supplyColor = pct > 30 ? '#10B981' : pct > 10 ? '#F59E0B' : '#EF4444';
    const lowSupply = med.supply !== undefined && med.supply <= (med.refill || 7);
    const refillRequested = med.refill_status === 'requested';
    
    return `
      <div class="med-card">
        <div class="med-card-top" style="background:${med.color}"></div>
        <div class="med-card-body">
          <div class="med-card-name">${med.name}</div>
          <div class="med-card-dosage">${med.dosage} · ${med.form}</div>
          <div class="med-card-tags">
            <span class="tag">${med.times.length}x daily</span>
            <span class="tag">${getFoodLabel(med.food)}</span>
            ${!med.active ? '<span class="tag" style="background:var(--danger-light);color:var(--danger)">Inactive</span>' : ''}
            ${lowSupply ? `<span class="tag" style="background:#FEE2E2;color:#991B1B;">⚠️ Low Supply (${med.supply} left)</span>` : ''}
            ${refillRequested ? `<span class="tag" style="background:#D1FAE5;color:#065F46;">✓ Refill Requested</span>` : ''}
          </div>
          <div class="med-supply-row">
            <div class="med-supply-header">
              <span>Supply</span><span>${med.supply ?? '?'} remaining</span>
            </div>
            <div class="med-supply-bar">
              <div class="med-supply-fill" style="width:${pct}%;background:${supplyColor}"></div>
            </div>
          </div>
          ${med.notes ? `<div style="font-size:12px;color:var(--text-muted);margin-bottom:12px;background:var(--bg);padding:8px;border-radius:6px;border-left:3px solid ${med.color}">📝 ${med.notes}</div>` : ''}
          <div class="med-card-actions">
            ${lowSupply ? `<button class="btn-small" onclick="triggerOneTapRefill(${med.id})" style="background:#FEF3C7;color:#B45309;font-weight:700;"><i class="fa-solid fa-truck-fast"></i> 1-Tap Refill</button>` : ''}
            <button class="btn-small" onclick="editMedication(${med.id})" style="flex:1;text-align:center">✏️ Edit</button>
            <button class="btn-small" onclick="toggleMedActive(${med.id})" style="flex:1;text-align:center;background:${med.active ? 'var(--warn-light)' : 'var(--accent-light)'};color:${med.active ? 'var(--warn)' : 'var(--accent)'}">
              ${med.active ? '⏸ Pause' : '▶ Resume'}
            </button>
            <button class="btn-small" onclick="deleteMedication(${med.id})" style="background:var(--danger-light);color:var(--danger)">🗑</button>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

// ---- SCHEDULE PAGE ----
function renderSchedulePage() {
  renderWeekGrid();
  renderDaySchedule(selectedDay);
}

function renderWeekGrid() {
  const today = new Date();
  const startOfWeek = new Date(today);
  startOfWeek.setDate(today.getDate() - today.getDay() + (weekOffset * 7));
  
  document.getElementById('weekLabel').textContent = startOfWeek.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  
  const history = getHistory();
  const grid = document.getElementById('weekGrid');
  grid.innerHTML = '';

  for (let i = 0; i < 7; i++) {
    const d = new Date(startOfWeek);
    d.setDate(startOfWeek.getDate() + i);
    const dateStr = d.toISOString().split('T')[0];
    const todayStr = today.toISOString().split('T')[0];
    const isToday = dateStr === todayStr;
    const isSelected = dateStr === selectedDay;
    
    const dayH = history.filter(h => h.date === dateStr);
    const takenCount = dayH.filter(h => h.status === 'taken').length;
    const missedCount = dayH.filter(h => h.status === 'missed').length;
    
    const cell = document.createElement('div');
    cell.className = `day-cell ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''}`;
    cell.innerHTML = `
      <div class="day-name">${d.toLocaleDateString('en', {weekday:'short'})}</div>
      <div class="day-num">${d.getDate()}</div>
      <div class="day-dots">
        ${takenCount > 0 ? `<div class="day-dot" style="background:#10B981"></div>` : ''}
        ${missedCount > 0 ? `<div class="day-dot" style="background:#EF4444"></div>` : ''}
      </div>
    `;
    cell.addEventListener('click', () => {
      selectedDay = dateStr;
      document.querySelectorAll('.day-cell').forEach(c => c.classList.remove('selected'));
      cell.classList.add('selected');
      renderDaySchedule(dateStr);
      document.getElementById('selectedDayLabel').textContent = d.toLocaleDateString('en-IN', { weekday: 'long', month: 'long', day: 'numeric' });
    });
    grid.appendChild(cell);
  }

  document.getElementById('selectedDayLabel').textContent = new Date(selectedDay).toLocaleDateString('en-IN', { weekday: 'long', month: 'long', day: 'numeric' });
}

function renderDaySchedule(dateStr) {
  const schedule = getScheduleForDate(dateStr);
  const container = document.getElementById('dayScheduleList');
  
  if (!schedule.length) {
    container.innerHTML = '<div class="empty-state"><i class="fa-regular fa-calendar"></i><p>No medications scheduled for this day.</p></div>';
    return;
  }

  const todayStr = new Date().toISOString().split('T')[0];
  container.innerHTML = schedule.map(dose => `
    <div class="dose-item" onclick="${dateStr === todayStr ? `openDoseModal(${dose.medId}, '${dose.time}', '${dose.name}', '${dose.dosage}', '${dose.color}', '${dose.food}')` : ''}">
      <div class="dose-color-dot" style="background:${dose.color}"></div>
      <div class="dose-info">
        <div class="dose-name">${dose.name}</div>
        <div class="dose-detail">${dose.dosage} ${getFoodLabel(dose.food)}</div>
      </div>
      <div class="dose-time">${formatTime12(dose.time)}</div>
      <div class="dose-status status-${dose.status}">${capitalize(dose.status)}</div>
    </div>
  `).join('');
}

// ---- HISTORY ----
function renderHistory() {
  const history = getHistory();
  const filter = document.getElementById('historyFilter').value;
  const dateFilter = document.getElementById('historyDate').value;
  
  let filtered = [...history].reverse();
  if (filter !== 'all') filtered = filtered.filter(h => h.status === filter);
  if (dateFilter) filtered = filtered.filter(h => h.date === dateFilter);

  const container = document.getElementById('historyList');
  if (!filtered.length) {
    container.innerHTML = '<div class="empty-state"><i class="fa-solid fa-clock-rotate-left"></i><p>No history entries found.</p></div>';
    return;
  }

  container.innerHTML = filtered.slice(0, 100).map(h => {
    const icons = { taken: 'fa-check', missed: 'fa-xmark', skipped: 'fa-forward' };
    return `
      <div class="history-item">
        <div class="history-status-icon hi-${h.status}">
          <i class="fa-solid ${icons[h.status] || 'fa-circle'}"></i>
        </div>
        <div class="history-info">
          <div class="history-name">${h.medName}</div>
          <div class="history-detail">${h.dosage} · ${formatTime12(h.time)}</div>
        </div>
        <div class="history-time">
          <div>${formatDate(h.date)}</div>
          <div class="dose-status status-${h.status}" style="margin-top:4px">${capitalize(h.status)}</div>
        </div>
      </div>
    `;
  }).join('');
}

// ---- CAREGIVERS ----
function renderCaregivers() {
  const cgs = getCaregivers();
  const container = document.getElementById('caregiverList');
  const select = document.getElementById('caregiverSelect');
  
  select.innerHTML = '<option value="">Select caregiver...</option>' + cgs.map(cg => `<option value="${cg.id}">${cg.name}</option>`).join('');
  
  if (!cgs.length) {
    container.innerHTML = '<div class="empty-state"><i class="fa-solid fa-user-nurse"></i><p>No caregivers added yet.</p></div>';
    return;
  }

  container.innerHTML = cgs.map(cg => `
    <div class="caregiver-card">
      <div class="cg-avatar">${cg.name.split(' ').map(w => w[0]).join('').slice(0,2).toUpperCase()}</div>
      <div class="cg-info">
        <div class="cg-name">${cg.name}</div>
        <div class="cg-relation">${cg.relation}</div>
        <div class="cg-contact">${cg.email} · ${cg.phone}</div>
      </div>
      ${cg.notify ? '<span class="cg-badge">Notified on miss</span>' : ''}
      <button class="btn-small" style="background:var(--danger-light);color:var(--danger)" onclick="deleteCaregiver(${cg.id})">Remove</button>
    </div>
  `).join('');
}

function saveCaregiver() {
  const name = document.getElementById('cgName').value.trim();
  if (!name) { showToast('Please enter caregiver name', 'error'); return; }
  const cgs = getCaregivers();
  cgs.push({
    id: Date.now(),
    name,
    relation: document.getElementById('cgRelation').value,
    email: document.getElementById('cgEmail').value,
    phone: document.getElementById('cgPhone').value,
    notify: document.getElementById('cgNotify').checked
  });
  saveCaregivers(cgs);
  closeModal('addCaregiverModal');
  document.getElementById('cgName').value = '';
  renderCaregivers();
  showToast('Caregiver added successfully!', 'success');
}

function deleteCaregiver(id) {
  if (!confirm('Remove this caregiver?')) return;
  const cgs = getCaregivers().filter(c => c.id !== id);
  saveCaregivers(cgs);
  renderCaregivers();
  showToast('Caregiver removed', 'info');
}

function sendReport() {
  const id = document.getElementById('caregiverSelect').value;
  if (!id) { showToast('Please select a caregiver', 'warn'); return; }
  const cg = getCaregivers().find(c => c.id == id);
  const s = document.getElementById('reportStatus');
  const stats = getStats();
  s.className = 'report-status success';
  s.innerHTML = `✅ Adherence report sent to <strong>${cg.name}</strong> (${cg.email}). This week's adherence: <strong>${stats.adherence}%</strong>`;
  showToast(`Report sent to ${cg.name}!`, 'success');
}

// ---- REPORTS ----
function renderReports() {
  const history = getHistory();
  const meds = getMeds();
  const today = new Date();
  
  // Weekly
  const weekDates = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today); d.setDate(today.getDate() - i);
    weekDates.push(d.toISOString().split('T')[0]);
  }
  const weekH = history.filter(h => weekDates.includes(h.date));
  const weekAdh = weekH.length > 0 ? Math.round((weekH.filter(h => h.status === 'taken').length / weekH.length) * 100) : 0;
  
  // Monthly
  const monthDates = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(today); d.setDate(today.getDate() - i);
    monthDates.push(d.toISOString().split('T')[0]);
  }
  const monthH = history.filter(h => monthDates.includes(h.date));
  const monthAdh = monthH.length > 0 ? Math.round((monthH.filter(h => h.status === 'taken').length / monthH.length) * 100) : 0;
  const totalMissed = history.filter(h => h.status === 'missed').length;

  document.getElementById('rep-week').textContent = weekAdh + '%';
  document.getElementById('rep-month').textContent = monthAdh + '%';
  document.getElementById('rep-total').textContent = history.length;
  document.getElementById('rep-missed').textContent = totalMissed;

  // 30-day chart
  const ctx = document.getElementById('reportChart').getContext('2d');
  if (reportChart) reportChart.destroy();
  const chartLabels = [], chartData = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(today); d.setDate(today.getDate() - i);
    const dateStr = d.toISOString().split('T')[0];
    chartLabels.push(d.getDate().toString());
    const dayH = history.filter(h => h.date === dateStr);
    const taken = dayH.filter(h => h.status === 'taken').length;
    chartData.push(dayH.length > 0 ? Math.round((taken / dayH.length) * 100) : null);
  }
  reportChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: chartLabels,
      datasets: [{
        label: 'Adherence %',
        data: chartData,
        borderColor: '#0EA5E9',
        backgroundColor: 'rgba(14,165,233,0.08)',
        borderWidth: 2,
        pointRadius: 3,
        fill: true,
        tension: 0.4,
        spanGaps: true
      }]
    },
    options: {
      responsive: true,
      plugins: { legend: { display: false } },
      scales: {
        y: { beginAtZero: true, max: 100, ticks: { callback: v => v + '%' } },
        x: { grid: { display: false } }
      }
    }
  });

  // Med breakdown chart
  const medLabels = meds.map(m => m.name);
  const medData = meds.map(med => {
    const medH = history.filter(h => h.medId === med.id);
    return medH.length > 0 ? Math.round((medH.filter(h => h.status === 'taken').length / medH.length) * 100) : 0;
  });
  const ctx2 = document.getElementById('medBreakdownChart').getContext('2d');
  if (medBreakdownChart) medBreakdownChart.destroy();
  medBreakdownChart = new Chart(ctx2, {
    type: 'doughnut',
    data: {
      labels: medLabels,
      datasets: [{ data: medData, backgroundColor: meds.map(m => m.color), borderWidth: 2, borderColor: 'var(--surface)' }]
    },
    options: {
      responsive: true,
      plugins: { legend: { position: 'bottom', labels: { font: { size: 12 } } }, tooltip: { callbacks: { label: ctx => `${ctx.label}: ${ctx.raw}%` } } }
    }
  });

  // Per-med
  document.getElementById('perMedReport').innerHTML = meds.map(med => {
    const medH = history.filter(h => h.medId === med.id);
    const pct = medH.length > 0 ? Math.round((medH.filter(h => h.status === 'taken').length / medH.length) * 100) : 0;
    return `
      <div class="per-med-row">
        <div class="per-med-name">${med.name}</div>
        <div class="per-med-bar-wrap">
          <div class="per-med-bar"><div class="per-med-fill" style="width:${pct}%;background:${med.color}"></div></div>
        </div>
        <div class="per-med-pct" style="color:${med.color}">${pct}%</div>
      </div>
    `;
  }).join('');
}

function exportReport() {
  const stats = getStats();
  const content = `
MEDASSIST HEALTH REPORT
Generated: ${new Date().toLocaleDateString('en-IN', { dateStyle: 'full' })}
===========================
Patient: John Doe

TODAY'S STATS:
- Taken: ${stats.taken}
- Pending: ${stats.pending}  
- Missed: ${stats.missed}
- 7-Day Adherence: ${stats.adherence}%

MEDICATIONS:
${getMeds().filter(m => m.active).map(m => `- ${m.name} ${m.dosage} × ${m.times.length}/day`).join('\n')}

Export from MedAssist Digital Medication Platform
  `.trim();
  
  const blob = new Blob([content], { type: 'text/plain' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'MedAssist_Report.txt'; a.click();
  URL.revokeObjectURL(url);
  showToast('Report exported!', 'success');
}

// ---- MEDICATION MODAL ----
function openAddMedModal() {
  document.getElementById('medModalTitle').textContent = 'Add Medication';
  document.getElementById('editMedIndex').value = -1;
  document.getElementById('medName').value = '';
  document.getElementById('medDosage').value = '';
  document.getElementById('medForm').value = 'Tablet';
  document.getElementById('medFrequency').value = 1;
  document.getElementById('medStart').value = new Date().toISOString().split('T')[0];
  document.getElementById('medEnd').value = '';
  document.getElementById('medFood').value = 'no';
  document.getElementById('medRefill').value = 7;
  document.getElementById('medSupply').value = 30;
  document.getElementById('medNotes').value = '';
  updateTimeInputs();
  initMedColorPicker();
  openModal('addMedModal');
}

function editMedication(id) {
  const med = getMeds().find(m => m.id === id);
  if (!med) return;
  document.getElementById('medModalTitle').textContent = 'Edit Medication';
  document.getElementById('editMedIndex').value = id;
  document.getElementById('medName').value = med.name;
  document.getElementById('medDosage').value = med.dosage;
  document.getElementById('medForm').value = med.form;
  document.getElementById('medFrequency').value = med.frequency <= 4 ? med.frequency : 'custom';
  document.getElementById('medStart').value = med.start;
  document.getElementById('medEnd').value = med.end || '';
  document.getElementById('medFood').value = med.food;
  document.getElementById('medRefill').value = med.refill || 7;
  document.getElementById('medSupply').value = med.supply || 30;
  document.getElementById('medNotes').value = med.notes || '';
  updateTimeInputs(med.times);
  initMedColorPicker(med.color);
  openModal('addMedModal');
}

function updateTimeInputs(prefillTimes) {
  const freq = document.getElementById('medFrequency').value;
  const container = document.getElementById('timeInputs');
  const customGroup = document.getElementById('customTimesGroup');
  customGroup.style.display = freq === 'custom' ? 'block' : 'none';
  
  const defaults = { 1: ['08:00'], 2: ['08:00','20:00'], 3: ['08:00','14:00','21:00'], 4: ['07:00','12:00','17:00','21:00'] };
  const count = parseInt(freq) || 0;
  if (!count || freq === 'custom') { container.innerHTML = ''; return; }
  
  const times = prefillTimes && prefillTimes.length === count ? prefillTimes : defaults[count];
  container.innerHTML = times.map((t, i) => `
    <div class="time-input-item">
      <label>Dose ${i+1} Time</label>
      <input type="time" class="dose-time-input" value="${t}" />
    </div>
  `).join('');
}

function saveMedication() {
  const name = document.getElementById('medName').value.trim();
  const dosage = document.getElementById('medDosage').value.trim();
  const start = document.getElementById('medStart').value;
  
  if (!name || !dosage || !start) { showToast('Please fill required fields', 'error'); return; }
  
  const freq = document.getElementById('medFrequency').value;
  let times;
  if (freq === 'custom') {
    times = document.getElementById('customTimes').value.split(',').map(t => t.trim()).filter(Boolean);
  } else {
    times = [...document.querySelectorAll('.dose-time-input')].map(i => i.value);
  }
  
  if (!times.length) times = ['08:00'];
  
  const selectedColor = document.querySelector('.color-swatch.selected')?.dataset.color || MED_COLORS[0];
  const editId = parseInt(document.getElementById('editMedIndex').value);
  
  const med = {
    name, dosage,
    form: document.getElementById('medForm').value,
    frequency: parseInt(freq) || times.length,
    times,
    start, end: document.getElementById('medEnd').value,
    food: document.getElementById('medFood').value,
    color: selectedColor,
    notes: document.getElementById('medNotes').value,
    refill: parseInt(document.getElementById('medRefill').value) || 7,
    supply: parseInt(document.getElementById('medSupply').value) || 30,
    active: true
  };

  const meds = getMeds();
  if (editId > 0) {
    const idx = meds.findIndex(m => m.id === editId);
    if (idx >= 0) { meds[idx] = { ...meds[idx], ...med, id: editId }; }
  } else {
    med.id = Date.now();
    meds.push(med);
  }
  
  saveMeds(meds);
  closeModal('addMedModal');
  renderMedications();
  renderNotifBadge();
  showToast(editId > 0 ? 'Medication updated!' : 'Medication added!', 'success');
}

function deleteMedication(id) {
  if (!confirm('Delete this medication?')) return;
  const meds = getMeds().filter(m => m.id !== id);
  saveMeds(meds);
  renderMedications();
  showToast('Medication deleted', 'info');
}

function toggleMedActive(id) {
  const meds = getMeds();
  const m = meds.find(x => x.id === id);
  if (m) { m.active = !m.active; saveMeds(meds); }
  renderMedications();
  showToast(`Medication ${m.active ? 'activated' : 'paused'}`, 'info');
}

// ---- DOSE MODAL ----
function openDoseModal(medId, time, name, dosage, color, food) {
  currentDose = { medId, time, date: new Date().toISOString().split('T')[0] };
  document.getElementById('doseModalTitle').textContent = 'Log Dose';
  document.getElementById('doseMedIcon').style.color = color;
  document.getElementById('doseModalMed').textContent = name;
  document.getElementById('doseModalInfo').textContent = `${dosage} · ${formatTime12(time)} · ${getFoodLabel(food)}`;
  openModal('doseModal');
}

function logDose(status) {
  if (!currentDose) return;
  const { medId, time, date } = currentDose;
  logDoseToHistory(medId, date, time, status);
  closeModal('doseModal');
  
  const icons = { taken: '✅', skipped: '⏭️', missed: '❌' };
  showToast(`${icons[status]} Dose logged as ${status}`, status === 'taken' ? 'success' : status === 'missed' ? 'error' : 'warn');
  
  if (status === 'taken') {
    checkStreakCelebration();
  }

  if (currentPage === 'dashboard') renderDashboard();
  else if (currentPage === 'schedule') renderDaySchedule(selectedDay);
  renderNotifBadge();
}

function snoozeCurrentDose(minutes = 30) {
  if (!currentDose) return;
  const { medId, time, date } = currentDose;
  snoozeDose(medId, time, date, minutes);
  closeModal('doseModal');
  document.getElementById('snoozeMenu')?.classList.remove('open');
  
  showToast(`⏰ Dose snoozed for ${minutes} minutes. Reminder rescheduled.`, 'info');
  
  if (currentPage === 'dashboard') renderDashboard();
  else if (currentPage === 'schedule') renderDaySchedule(selectedDay);
  renderNotifBadge();
}

function toggleSnoozeMenu(e) {
  e.stopPropagation();
  const menu = document.getElementById('snoozeMenu');
  if (menu) menu.classList.toggle('open');
}

// Close snooze menu on document click
document.addEventListener('click', () => {
  document.getElementById('snoozeMenu')?.classList.remove('open');
});

// ---- COLOR PICKER ----
function renderColorPicker() {
  const container = document.getElementById('medColorPicker');
  container.innerHTML = MED_COLORS.map((c, i) => `
    <div class="color-swatch ${i === 0 ? 'selected' : ''}" 
         style="background:${c}" 
         data-color="${c}"
         onclick="selectColor(this)">
    </div>
  `).join('');
}

function initMedColorPicker(selectedColor) {
  const color = selectedColor || MED_COLORS[0];
  document.querySelectorAll('.color-swatch').forEach(s => {
    s.classList.toggle('selected', s.dataset.color === color);
  });
}

function selectColor(el) {
  document.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('selected'));
  el.classList.add('selected');
}

// ---- SETTINGS ----
function loadSettingsForm() {
  const s = getSettings();
  document.getElementById('s-name').value = s.name || '';
  document.getElementById('s-age').value = s.age || '';
  document.getElementById('s-email').value = s.email || '';
  document.getElementById('s-phone').value = s.phone || '';
  document.getElementById('tog-push').checked = s.pushNotif !== false;
  document.getElementById('tog-email').checked = s.emailAlerts === true;
  document.getElementById('tog-missed').checked = s.missedAlerts !== false;
  document.getElementById('tog-refill').checked = s.refillReminders !== false;
  document.getElementById('tog-dark').checked = s.darkMode === true;
  document.getElementById('s-font').value = s.fontSize || 'normal';
}

function saveSettings() {
  const s = {
    name: document.getElementById('s-name').value,
    age: parseInt(document.getElementById('s-age').value),
    email: document.getElementById('s-email').value,
    phone: document.getElementById('s-phone').value,
    pushNotif: document.getElementById('tog-push').checked,
    emailAlerts: document.getElementById('tog-email').checked,
    missedAlerts: document.getElementById('tog-missed').checked,
    refillReminders: document.getElementById('tog-refill').checked,
    darkMode: document.getElementById('tog-dark').checked,
    fontSize: document.getElementById('s-font').value
  };
  saveData('settings', s);
  showToast('Settings saved!', 'success');
  
  // Update sidebar profile and dashboard greeting
  document.querySelector('.profile-name').textContent = s.name;
  document.querySelector('.profile-avatar').textContent = s.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  const firstName = s.name.split(' ')[0];
  const greetingNameEl = document.getElementById('greeting-name');
  if (greetingNameEl) greetingNameEl.textContent = firstName;
}

function exportData() { exportAllData(); showToast('Data exported!', 'success'); }
function clearData() { clearAllData(); }

// ---- NOTIFICATIONS ----
function renderNotifBadge() {
  const notifs = getNotifications();
  const badge = document.getElementById('notifBadge');
  badge.textContent = notifs.length;
  badge.style.display = notifs.length ? 'flex' : 'none';
}

function renderNotifications() {
  const notifs = getNotifications();
  const container = document.getElementById('notifList');
  if (!notifs.length) {
    container.innerHTML = '<div class="empty-state"><i class="fa-solid fa-bell-slash"></i><p>No notifications</p></div>';
    return;
  }
  container.innerHTML = notifs.map(n => `
    <div class="notif-item">
      <div class="notif-title">${n.title}</div>
      <div>${n.body}</div>
      <div class="notif-time">${n.time}</div>
    </div>
  `).join('');
}

function checkReminders() {
  const schedule = getTodaySchedule();
  const pending = schedule.filter(d => d.status === 'pending');
  if (pending.length > 0) {
    renderNotifBadge();
    if ('Notification' in window && Notification.permission === 'granted') {
      pending.forEach(d => {
        new Notification(`Time to take ${d.name}`, { body: `${d.dosage} · ${formatTime12(d.time)}`, icon: '💊' });
      });
    }
  }
}

// Request notification permission
if ('Notification' in window && Notification.permission === 'default') {
  Notification.requestPermission();
}

// ---- MODAL HELPERS ----
function openModal(id) { document.getElementById(id).classList.add('open'); }
function closeModal(id) { document.getElementById(id).classList.remove('open'); }

// Close modal on backdrop click
document.querySelectorAll('.modal-backdrop').forEach(b => {
  b.addEventListener('click', e => { if (e.target === b) b.classList.remove('open'); });
});

// ---- THEME ----
function toggleTheme() {
  document.body.classList.toggle('dark');
  const icon = document.getElementById('themeToggle').querySelector('i');
  icon.className = document.body.classList.contains('dark') ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
  const s = getSettings(); s.darkMode = document.body.classList.contains('dark'); saveData('settings', s);
  if (document.getElementById('tog-dark')) document.getElementById('tog-dark').checked = s.darkMode;
}

// ---- TOAST ----
function showToast(msg, type = 'info') {
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  const icons = { success: '✅', error: '❌', info: 'ℹ️', warn: '⚠️' };
  t.innerHTML = `<span>${icons[type] || ''}</span>${msg}`;
  document.getElementById('toastContainer').appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transform = 'translateX(40px)'; t.style.transition = '0.3s'; setTimeout(() => t.remove(), 300); }, 3000);
}

// ---- HELPERS ----
function formatTime12(time) {
  if (!time) return '';
  const [h, m] = time.split(':').map(Number);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${h12}:${m.toString().padStart(2,'0')} ${ampm}`;
}

function formatDate(dateStr) {
  return new Date(dateStr + 'T12:00:00').toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' });
}

function getFoodLabel(food) {
  const labels = { before: '🍽 Before food', with: '🍽 With food', after: '🍽 After food', no: '' };
  return labels[food] || '';
}

function capitalize(s) {
  if (!s) return '';
  return s.charAt(0).toUpperCase() + s.slice(1);
}
