// ==============================================================================
// MEDASSIST — DATA LAYER
// Enhanced with SQLite Synchronization Layer
// Implemented by: Antigravity (Advanced AI Coding Assistant)
// Description: Manages local memory cache, implements asynchronous data
//              sync with backend SQLite API, and provides a localStorage
//              fallback system.
// ==============================================================================

const MED_COLORS = [
  '#2C5E43', // Serene Sage Green
  '#588157', // Soft Olive Green
  '#D9745B', // Muted Terracotta
  '#C94A4A', // Soft Coral Red
  '#5B7898', // Muted Denim
  '#7A6A53', // Soft Taupe
  '#A07178', // Dusty Rose
  '#D0A96B', // Soft Gold
  '#6D5B80', // Soft Plum
  '#2C4F5E'  // Slate Blue
];

const DEFAULT_PROFILES = [
  { id: 'profile_primary', name: 'John Doe', relation: 'Self', age: 45, color: '#2C5E43' },
  { id: 'profile_mom', name: 'Eleanor Doe', relation: 'Mother', age: 72, color: '#6D5B80' },
  { id: 'profile_leo', name: 'Leo Doe', relation: 'Child', age: 10, color: '#D9745B' }
];

const DEFAULT_HEALTH_METRICS = [
  { id: 1, type: 'bp', systolic: 120, diastolic: 80, pulse: 72, context: 'Resting Morning', timestamp: new Date(Date.now() - 3600000 * 4).toISOString(), status: 'Optimal', profile_id: 'profile_primary' },
  { id: 2, type: 'glucose', val: 95, context: 'Fasting', timestamp: new Date(Date.now() - 3600000 * 8).toISOString(), status: 'Normal', profile_id: 'profile_primary' },
  { id: 3, type: 'bp', systolic: 124, diastolic: 82, pulse: 74, context: 'Post-Medication', timestamp: new Date(Date.now() - 86400000).toISOString(), status: 'Optimal', profile_id: 'profile_primary' },
  { id: 4, type: 'glucose', val: 128, context: '2h Post-Meal', timestamp: new Date(Date.now() - 86400000 + 7200000).toISOString(), status: 'Normal', profile_id: 'profile_primary' }
];

// CLINICAL DRUG-DRUG INTERACTION (DDI) PHARMACOPEIA
const DRUG_INTERACTIONS_DB = [
  {
    drugs: ['metformin', 'alcohol'],
    severity: 'severe',
    title: 'Severe Lactic Acidosis Hazard',
    mechanism: 'Alcohol potently exacerbates the effect of Metformin on lactate metabolism, leading to lactic acidosis.',
    action: 'Avoid alcohol consumption while on Metformin therapy.'
  },
  {
    drugs: ['amlodipine', 'simvastatin'],
    severity: 'moderate',
    title: 'Elevated Statin Plasma Level (Rhabdomyolysis Risk)',
    mechanism: 'Amlodipine inhibits CYP3A4-mediated clearance of Simvastatin, increasing systemic exposure and muscle toxicity.',
    action: 'Do not exceed 20mg daily dose of Simvastatin when co-administered with Amlodipine.'
  },
  {
    drugs: ['warfarin', 'aspirin'],
    severity: 'severe',
    title: 'Severe Synergistic Hemorrhage Hazard',
    mechanism: 'Concurrent platelet inhibition with anticoagulant factor suppression markedly amplifies major gastrointestinal and cranial bleeding risk.',
    action: 'Contraindicated unless explicitly managed under specialized clinical anticoagulation monitoring.'
  },
  {
    drugs: ['ibuprofen', 'lisinopril'],
    severity: 'moderate',
    title: 'Reduced Antihypertensive Response & Acute Kidney Stress',
    mechanism: 'NSAIDs attenuate renal vasodilatory prostaglandins, blunting the BP-lowering action of ACE inhibitors and precipitating hyperkalemia.',
    action: 'Avoid chronic NSAID co-administration; use Acetaminophen / Paracetamol as alternative analgesic.'
  },
  {
    drugs: ['omeprazole', 'clopidogrel'],
    severity: 'severe',
    title: 'Reduced Antiplatelet Cardioprotection',
    mechanism: 'Omeprazole competitively blocks the CYP2C19 bioactivation pathway of Clopidogrel, increasing thrombotic risk.',
    action: 'Switch to Pantoprazole or H2 receptor antagonist if gastric acid suppression is needed.'
  },
  {
    drugs: ['lisinopril', 'spironolactone'],
    severity: 'severe',
    title: 'Severe Hyperkalemia Risk',
    mechanism: 'Dual blockade of aldosterone and angiotensin activity leads to dangerous serum potassium retention and arrhythmia risk.',
    action: 'Regular serum potassium and creatinine monitoring mandated.'
  },
  {
    drugs: ['atorvastatin', 'clarithromycin'],
    severity: 'severe',
    title: 'High Myopathy & Rhabdomyolysis Danger',
    mechanism: 'Macrolides potently inhibit CYP3A4, causing massive accumulation of Atorvastatin in plasma.',
    action: 'Temporarily pause Atorvastatin during short-course macrolide antibiotic treatment.'
  },
  {
    drugs: ['metformin', 'contrast'],
    severity: 'severe',
    title: 'Contrast-Induced Nephropathy & Lactic Acidosis',
    mechanism: 'Intravenous iodinated contrast agents can cause acute renal failure, precipitating toxic Metformin accumulation.',
    action: 'Discontinue Metformin 48 hours before and 48 hours after contrast imaging.'
  }
];

const DEFAULTS = {
  medications: [
    {
      id: 1, name: 'Metformin', dosage: '500mg', form: 'Tablet',
      frequency: 2, times: ['08:00','20:00'],
      start: '2026-06-01', end: '2026-12-31',
      food: 'with', color: '#5B7898',
      notes: 'Take with meals to reduce stomach upset',
      supply: 45, refill: 7, active: true, profile_id: 'profile_primary'
    },
    {
      id: 2, name: 'Amlodipine', dosage: '5mg', form: 'Tablet',
      frequency: 1, times: ['09:00'],
      start: '2026-06-01', end: '2026-12-31',
      food: 'after', color: '#588157',
      notes: 'Blood pressure medication',
      supply: 20, refill: 7, active: true, profile_id: 'profile_primary'
    },
    {
      id: 3, name: 'Vitamin D3', dosage: '1000IU', form: 'Capsule',
      frequency: 1, times: ['07:00'],
      start: '2026-06-01', end: '',
      food: 'with', color: '#D0A96B',
      notes: 'Take with breakfast',
      supply: 60, refill: 10, active: true, profile_id: 'profile_primary'
    },
    {
      id: 4, name: 'Omeprazole', dosage: '20mg', form: 'Capsule',
      frequency: 1, times: ['07:30'],
      start: '2026-06-01', end: '2026-09-30',
      food: 'before', color: '#6D5B80',
      notes: 'Take 30 mins before breakfast',
      supply: 5, refill: 7, active: true, profile_id: 'profile_primary'
    }
  ],
  history: [],
  caregivers: [
    {
      id: 1, name: 'Priya Doe', relation: 'Spouse',
      email: 'priya@email.com', phone: '+91 98765 11111',
      notify: true
    },
    {
      id: 2, name: 'Dr. Rajesh Kumar', relation: 'Doctor',
      email: 'dr.rajesh@hospital.com', phone: '+91 98765 22222',
      notify: false
    }
  ],
  settings: {
    name: 'John Doe', age: 45,
    email: 'tce@gmail.com', phone: '+91 98765 43210',
    pushNotif: true, emailAlerts: false,
    missedAlerts: true, refillReminders: true,
    darkMode: false, fontSize: 'normal'
  },
  profiles: DEFAULT_PROFILES,
  healthMetrics: DEFAULT_HEALTH_METRICS
};

// In-memory cache for fast, synchronous reads and offline fallback
let appDataCache = {
  medications: [],
  history: [],
  caregivers: [],
  settings: {},
  profiles: DEFAULT_PROFILES,
  activeProfileId: 'profile_primary',
  healthMetrics: DEFAULT_HEALTH_METRICS,
  snoozedDoses: {},
  refillRequests: []
};

// ---- Storage ----
function loadData(key) {
  try {
    const d = localStorage.getItem('medassist_' + key);
    return d ? JSON.parse(d) : null;
  } catch { return null; }
}

async function initAppData() {
  try {
    const res = await fetch('/api/all-data');
    if (res.status === 401) {
      console.warn('Unauthorized. Redirecting to login...');
      window.location.href = '/';
      return false;
    }
    if (!res.ok) throw new Error('API server returned error status');
    const data = await res.json();
    
    appDataCache.medications = data.medications || [];
    appDataCache.history = data.history || [];
    appDataCache.caregivers = data.caregivers || [];
    appDataCache.settings = data.settings || {};
    appDataCache.profiles = loadData('profiles') || DEFAULT_PROFILES;
    appDataCache.activeProfileId = loadData('active_profile_id') || 'profile_primary';
    appDataCache.healthMetrics = loadData('health_metrics') || DEFAULT_HEALTH_METRICS;
    appDataCache.snoozedDoses = loadData('snoozed_doses') || {};
    appDataCache.refillRequests = loadData('refill_requests') || [];
    
    console.log('App data successfully initialized with 10 extended feature layers:', appDataCache);
    return true;
  } catch (err) {
    console.warn('Backend unavailable, falling back to localStorage:', err);
    appDataCache.medications = loadData('medications') || DEFAULTS.medications;
    appDataCache.history = loadData('history') || generateSampleHistory();
    appDataCache.caregivers = loadData('caregivers') || DEFAULTS.caregivers;
    appDataCache.settings = loadData('settings') || DEFAULTS.settings;
    appDataCache.profiles = loadData('profiles') || DEFAULT_PROFILES;
    appDataCache.activeProfileId = loadData('active_profile_id') || 'profile_primary';
    appDataCache.healthMetrics = loadData('health_metrics') || DEFAULT_HEALTH_METRICS;
    appDataCache.snoozedDoses = loadData('snoozed_doses') || {};
    appDataCache.refillRequests = loadData('refill_requests') || [];
    return false;
  }
}

function saveData(key, value) {
  // Sync to local cache
  appDataCache[key] = value;
  
  // Backup to localStorage
  try {
    localStorage.setItem('medassist_' + key, JSON.stringify(value));
  } catch(e) { console.warn('Storage error:', e); }

  // Async sync to backend database
  syncToBackend(key, value);
}

async function syncToBackend(key, value) {
  try {
    let url = '';
    if (key === 'medications') url = '/api/medications/sync';
    else if (key === 'history') url = '/api/history/sync';
    else if (key === 'caregivers') url = '/api/caregivers/sync';
    else if (key === 'settings') url = '/api/settings';
    else return;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(value)
    });
    if (res.status === 401) {
      console.warn('Session expired. Redirecting to login...');
      window.location.href = '/';
      return;
    }
    if (!res.ok) console.error(`Failed to sync ${key} to backend`);
  } catch (err) {
    console.warn(`Connection error syncing ${key} to backend:`, err);
  }
}

async function logoutUser() {
  try {
    await fetch('/api/auth/logout', { method: 'POST' });
  } catch (err) {
    console.warn('Logout failed:', err);
  }
  // Clear local backups to allow fresh login session
  ['medications','history','caregivers','settings'].forEach(k => localStorage.removeItem('medassist_' + k));
  window.location.href = '/';
}

function getProfiles() {
  if (!appDataCache.profiles || appDataCache.profiles.length === 0) {
    appDataCache.profiles = loadData('profiles') || DEFAULT_PROFILES;
  }
  return appDataCache.profiles;
}

function saveProfiles(profiles) {
  saveData('profiles', profiles);
}

function getActiveProfile() {
  const profiles = getProfiles();
  const activeId = appDataCache.activeProfileId || loadData('active_profile_id') || 'profile_primary';
  return profiles.find(p => p.id === activeId) || profiles[0];
}

function setActiveProfile(profileId) {
  appDataCache.activeProfileId = profileId;
  saveData('active_profile_id', profileId);
}

function getMeds() {
  const activeProfile = getActiveProfile();
  const allMeds = appDataCache.medications || [];
  // Return medications belonging to active profile or untagged legacy meds
  return allMeds.filter(m => !m.profile_id || m.profile_id === activeProfile.id);
}

function getAllMedsAcrossProfiles() {
  return appDataCache.medications || [];
}

function saveMeds(meds) {
  const activeProfile = getActiveProfile();
  const otherProfileMeds = (appDataCache.medications || []).filter(m => m.profile_id && m.profile_id !== activeProfile.id);
  // Tag current meds with active profile
  const tagged = meds.map(m => ({ ...m, profile_id: m.profile_id || activeProfile.id }));
  saveData('medications', [...otherProfileMeds, ...tagged]);
}

function getHistory() {
  if (!appDataCache.history || appDataCache.history.length === 0) {
    appDataCache.history = generateSampleHistory();
  }
  return appDataCache.history;
}

function saveHistory(hist) {
  saveData('history', hist);
}

function getCaregivers() {
  return appDataCache.caregivers;
}

function saveCaregivers(cgs) {
  saveData('caregivers', cgs);
}

function getSettings() {
  return appDataCache.settings;
}

function saveSettings(s) {
  saveData('settings', s);
}

// ---- Health Metrics (Vitals Tracker) ----
function getHealthMetrics() {
  const activeProfile = getActiveProfile();
  const all = appDataCache.healthMetrics || loadData('health_metrics') || DEFAULT_HEALTH_METRICS;
  return all.filter(m => !m.profile_id || m.profile_id === activeProfile.id);
}

function saveHealthMetric(entry) {
  const all = appDataCache.healthMetrics || loadData('health_metrics') || DEFAULT_HEALTH_METRICS;
  const activeProfile = getActiveProfile();
  entry.id = Date.now();
  entry.profile_id = activeProfile.id;
  all.unshift(entry);
  saveData('health_metrics', all);
}

function deleteHealthMetric(id) {
  const all = (appDataCache.healthMetrics || []).filter(m => m.id !== id);
  saveData('health_metrics', all);
}

// ---- Clinical Drug-Drug Interaction Checker Engine ----
function checkDrugInteractions(medList) {
  if (!medList || medList.length < 2) return [];
  const activeNames = medList.map(m => (m.name || '').toLowerCase().trim());
  const detected = [];

  for (const item of DRUG_INTERACTIONS_DB) {
    const [d1, d2] = item.drugs;
    const match1 = activeNames.find(n => n.includes(d1));
    const match2 = activeNames.find(n => n.includes(d2));
    if (match1 && match2 && match1 !== match2) {
      detected.push({
        ...item,
        med1: capitalize(match1),
        med2: capitalize(match2)
      });
    }
  }
  return detected;
}

// ---- Dose Snoozing Mechanism ----
function snoozeDose(medId, time, date, minutes = 30) {
  const doseKey = `${date}_${medId}_${time}`;
  if (!appDataCache.snoozedDoses) appDataCache.snoozedDoses = {};
  const snoozedUntil = new Date(Date.now() + minutes * 60000).toISOString();
  appDataCache.snoozedDoses[doseKey] = { snoozedUntil, minutes };
  saveData('snoozed_doses', appDataCache.snoozedDoses);
}

// ---- One-Tap Prescription Refill Engine ----
function requestOneTapRefill(medId, quantity = 30, recipient = 'Apollo Pharmacy') {
  const meds = getMeds();
  const med = meds.find(m => m.id === medId);
  if (!med) return false;

  med.refill_status = 'requested';
  med.last_refill_requested = new Date().toISOString();
  saveMeds(meds);

  if (!appDataCache.refillRequests) appDataCache.refillRequests = [];
  appDataCache.refillRequests.push({
    id: Date.now(),
    medId: med.id,
    medName: med.name,
    dosage: med.dosage,
    quantity,
    recipient,
    requestedAt: new Date().toISOString(),
    status: 'Transmitted to Pharmacy / Caregiver'
  });
  saveData('refill_requests', appDataCache.refillRequests);
  return true;
}

// ---- Shareable Doctor Link Generator ----
function generateDoctorShareToken(expiry = '7d') {
  const token = 'med_share_' + Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
  const expiryHours = expiry === '24h' ? 24 : expiry === '30d' ? 720 : 168;
  const expiresAt = new Date(Date.now() + expiryHours * 3600000).toISOString();
  const linkData = {
    token,
    expiresAt,
    profileId: getActiveProfile().id,
    created: new Date().toISOString()
  };
  saveData('latest_doctor_share', linkData);
  const baseUrl = window.location.origin;
  return `${baseUrl}/pages/shared_summary.html?token=${token}`;
}

// ---- Generate sample history for demo ----
function generateSampleHistory() {
  const meds = getMeds();
  const history = [];
  const today = new Date();
  
  for (let d = 6; d >= 1; d--) {
    const date = new Date(today);
    date.setDate(today.getDate() - d);
    const dateStr = date.toISOString().split('T')[0];
    
    meds.forEach(med => {
      med.times.forEach(time => {
        const rand = Math.random();
        let status = rand > 0.15 ? 'taken' : (rand > 0.05 ? 'missed' : 'skipped');
        history.push({
          id: Date.now() + Math.random(),
          medId: med.id,
          medName: med.name,
          dosage: med.dosage,
          time: time,
          date: dateStr,
          status: status,
          loggedAt: new Date(date.getTime() + timeToMs(time)).toISOString(),
          color: med.color
        });
      });
    });
  }
  
  saveData('history', history);
  return history;
}

function timeToMs(timeStr) {
  const [h, m] = timeStr.split(':').map(Number);
  return (h * 60 + m) * 60000;
}

// ---- Compute today's schedule ----
function getTodaySchedule() {
  const meds = getMeds();
  const today = new Date().toISOString().split('T')[0];
  const history = getHistory();
  const now = new Date();
  const schedule = [];

  meds.forEach(med => {
    if (!med.active) return;
    if (med.start && med.start > today) return;
    if (med.end && med.end < today) return;

    med.times.forEach(time => {
      const doseKey = `${today}_${med.id}_${time}`;
      const logged = history.find(h => h.date === today && h.medId === med.id && h.time === time);
      
      const [h, m] = time.split(':').map(Number);
      const snoozeInfo = (appDataCache.snoozedDoses || {})[doseKey];
      let status = 'upcoming';
      let snoozedUntil = null;
      if (snoozeInfo && new Date(snoozeInfo.snoozedUntil) > now) {
        status = 'snoozed';
        snoozedUntil = snoozeInfo.snoozedUntil;
      } else if (logged) {
        status = logged.status;
      } else if (doseTime <= now) {
        status = 'pending';
      }

      schedule.push({
        medId: med.id,
        name: med.name,
        dosage: med.dosage,
        form: med.form,
        food: med.food,
        time: time,
        color: med.color,
        status: status,
        doseKey: doseKey,
        notes: med.notes,
        snoozedUntil: snoozedUntil
      });
    });
  });

  schedule.sort((a, b) => a.time.localeCompare(b.time));
  return schedule;
}

// ---- Compute stats ----
function getStats() {
  const schedule = getTodaySchedule();
  const taken = schedule.filter(d => d.status === 'taken').length;
  const missed = schedule.filter(d => d.status === 'missed').length;
  const pending = schedule.filter(d => d.status === 'pending' || d.status === 'upcoming').length;
  
  const history = getHistory();
  const today = new Date();
  const week7 = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    week7.push(d.toISOString().split('T')[0]);
  }
  
  const weekHistory = history.filter(h => week7.includes(h.date));
  const weekTotal = weekHistory.length;
  const weekTaken = weekHistory.filter(h => h.status === 'taken').length;
  const adherence = weekTotal > 0 ? Math.round((weekTaken / weekTotal) * 100) : 0;

  return { taken, missed, pending, adherence };
}

// ---- Streak ----
function getStreak() {
  const history = getHistory();
  const today = new Date();
  let streak = 0;
  
  for (let i = 0; i < 30; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const dateStr = d.toISOString().split('T')[0];
    const dayHistory = history.filter(h => h.date === dateStr);
    
    if (dayHistory.length === 0 && i > 0) break;
    const takenAll = dayHistory.every(h => h.status === 'taken');
    if (takenAll && dayHistory.length > 0) streak++;
    else if (i > 0) break;
  }
  
  return streak;
}

// ---- Weekly chart data ----
function getWeeklyChartData() {
  const history = getHistory();
  const today = new Date();
  const labels = [], data = [];
  
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const dateStr = d.toISOString().split('T')[0];
    const day = d.toLocaleDateString('en', { weekday: 'short' });
    labels.push(day);
    
    const dayH = history.filter(h => h.date === dateStr);
    const total = dayH.length;
    const taken = dayH.filter(h => h.status === 'taken').length;
    data.push(total > 0 ? Math.round((taken/total)*100) : null);
  }
  
  return { labels, data };
}

// ---- Schedule for specific date ----
function getScheduleForDate(dateStr) {
  const meds = getMeds();
  const history = getHistory();
  const today = new Date().toISOString().split('T')[0];
  const result = [];

  meds.forEach(med => {
    if (!med.active) return;
    if (med.start && med.start > dateStr) return;
    if (med.end && med.end < dateStr) return;

    med.times.forEach(time => {
      const logged = history.find(h => h.date === dateStr && h.medId === med.id && h.time === time);
      let status = dateStr < today ? 'missed' : 'upcoming';
      if (logged) status = logged.status;
      else if (dateStr === today) {
        const now = new Date();
        const [h, m] = time.split(':').map(Number);
        const doseTime = new Date(); doseTime.setHours(h, m, 0, 0);
        status = doseTime <= now ? 'pending' : 'upcoming';
      }
      result.push({ medId: med.id, name: med.name, dosage: med.dosage, form: med.form, food: med.food, time, color: med.color, status, notes: med.notes });
    });
  });

  return result.sort((a, b) => a.time.localeCompare(b.time));
}

// ---- Log a dose ----
function logDoseToHistory(medId, date, time, status) {
  const history = getHistory();
  const meds = getMeds();
  const med = meds.find(m => m.id === medId);
  if (!med) return;

  const existing = history.findIndex(h => h.medId === medId && h.date === date && h.time === time);
  const entry = {
    id: Date.now(),
    medId, medName: med.name, dosage: med.dosage,
    time, date, status,
    loggedAt: new Date().toISOString(),
    color: med.color
  };

  if (existing >= 0) history[existing] = entry;
  else history.push(entry);
  
  saveHistory(history);

  // Reduce supply if taken
  if (status === 'taken') {
    const meds2 = getMeds();
    const m = meds2.find(x => x.id === medId);
    if (m) {
      m.supply = Math.max(0, (m.supply || 0) - 1);
      saveMeds(meds2);
    }
  }
}

// ---- Export data ----
function exportAllData() {
  const data = {
    medications: getMeds(),
    history: getHistory(),
    caregivers: getCaregivers(),
    settings: getSettings(),
    exportedAt: new Date().toISOString()
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'medassist_export.json';
  a.click();
  URL.revokeObjectURL(url);
}

// ---- Clear all data ----
async function clearAllData() {
  if (confirm('Are you sure you want to clear ALL your data? This cannot be undone.')) {
    ['medications','history','caregivers','settings'].forEach(k => localStorage.removeItem('medassist_' + k));
    try {
      await fetch('/api/clear-all', { method: 'POST' });
    } catch (err) {
      console.warn('Backend clear failed:', err);
    }
    location.reload();
  }
}

// ---- Notifications data ----
function getNotifications() {
  const schedule = getTodaySchedule();
  const notifs = [];
  const now = new Date();

  schedule.filter(d => d.status === 'pending').forEach(d => {
    notifs.push({
      title: `Time to take ${d.name}`,
      body: `${d.dosage} — ${d.time}`,
      type: 'pending',
      time: 'Now'
    });
  });

  const meds = getMeds();
  meds.filter(m => m.supply !== undefined && m.supply <= (m.refill || 7)).forEach(m => {
    notifs.push({
      title: `Low supply: ${m.name}`,
      body: `Only ${m.supply} ${m.form.toLowerCase()}s remaining. Time to refill!`,
      type: 'refill',
      time: 'Today'
    });
  });

  return notifs;
}
