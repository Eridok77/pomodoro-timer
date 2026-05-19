// ── DOM refs ──
const timeDisplay = document.getElementById('timeDisplay');
const phaseDisplay = document.getElementById('phaseDisplay');
const progressRing = document.getElementById('progressRing');
const btnStart = document.getElementById('btnStart');
const btnReset = document.getElementById('btnReset');
const btnSettings = document.getElementById('btnSettings');
const settingsPanel = document.getElementById('settingsPanel');
const inputWork = document.getElementById('workMinutes');
const inputBreak = document.getElementById('breakMinutes');
const btnSaveSettings = document.getElementById('btnSaveSettings');
const todayCount = document.getElementById('todayCount');
const weekCount = document.getElementById('weekCount');

// ── Constants ──
const CIRCUMFERENCE = 2 * Math.PI * 90;

const PHASE = { IDLE: 'idle', WORK: 'work', BREAK: 'break' };

const PHASE_LABEL = {
  [PHASE.IDLE]:  { running: '准备开始', paused: '准备开始' },
  [PHASE.WORK]:  { running: '工作中',   paused: '工作已暂停' },
  [PHASE.BREAK]: { running: '休息中',   paused: '休息已暂停' },
};

const DEFAULT_SETTINGS = { workMinutes: 25, breakMinutes: 5 };

// ── State ──
let state = {
  status: PHASE.IDLE,
  paused: false,
  remainingSeconds: 0,
  totalSeconds: 0,
  timerId: null,
  endTime: null,
};

// ── Settings ──
let settings = loadSettings();

function loadSettings() {
  try {
    const raw = localStorage.getItem('pomodoro_settings');
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch (_) { /* ignore */ }
  return { ...DEFAULT_SETTINGS };
}

function saveSettings() {
  localStorage.setItem('pomodoro_settings', JSON.stringify(settings));
}

// ── Stats (cached in memory, flushed to localStorage on change) ──
let _statsCache = null;

function _stats() {
  if (!_statsCache) {
    try {
      const raw = localStorage.getItem('pomodoro_stats');
      _statsCache = raw ? JSON.parse(raw) : {};
    } catch (_) { _statsCache = {}; }
  }
  return _statsCache;
}

function _flushStats() {
  localStorage.setItem('pomodoro_stats', JSON.stringify(_statsCache));
}

function _getDateKey(date) {
  const d = date || new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function recordPomodoro() {
  const today = _getDateKey();
  const stats = _stats();
  stats[today] = (stats[today] || 0) + 1;
  _flushStats();
}

function getTodayCount() {
  return _stats()[_getDateKey()] || 0;
}

function getWeekCount() {
  const stats = _stats();
  const today = new Date();
  let total = 0;
  for (let i = 0; i < 7; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    total += stats[_getDateKey(d)] || 0;
  }
  return total;
}

// ── Phase durations ──
function _phaseSeconds(phase) {
  return (phase === PHASE.BREAK ? settings.breakMinutes : settings.workMinutes) * 60;
}

// ── UI updates ──
function _pad2(n) {
  return String(n).padStart(2, '0');
}

function updateTime() {
  const m = Math.floor(state.remainingSeconds / 60);
  const s = state.remainingSeconds % 60;
  timeDisplay.textContent = `${_pad2(m)}:${_pad2(s)}`;

  const fraction = state.totalSeconds > 0
    ? (state.totalSeconds - state.remainingSeconds) / state.totalSeconds
    : 0;
  progressRing.style.strokeDashoffset = CIRCUMFERENCE * fraction;
}

function updatePhaseUI() {
  const label = PHASE_LABEL[state.status];
  const key = state.paused ? 'paused' : 'running';
  phaseDisplay.textContent = label ? label[key] : '';

  if (state.status === PHASE.BREAK) {
    progressRing.classList.add('break');
  } else {
    progressRing.classList.remove('break');
  }

  if (state.status === PHASE.IDLE) {
    progressRing.style.strokeDashoffset = 0;
  }
}

function updateButton() {
  if (state.status === PHASE.IDLE) {
    btnStart.textContent = '开始';
  } else if (state.paused) {
    btnStart.textContent = '继续';
  } else {
    btnStart.textContent = '暂停';
  }
}

function updateStats() {
  todayCount.textContent = `${getTodayCount()} 个番茄`;
  weekCount.textContent = `${getWeekCount()} 个番茄`;
}

// ── Timer logic ──
function startPhase(phase) {
  state.status = phase;
  state.totalSeconds = _phaseSeconds(phase);
  state.remainingSeconds = state.totalSeconds;
  state.paused = false;
  state.endTime = Date.now() + state.remainingSeconds * 1000;
  state.timerId = setInterval(tick, 200);
  updatePhaseUI();
  updateButton();
}

function stopTick() {
  clearInterval(state.timerId);
  state.timerId = null;
}

function tick() {
  const left = Math.max(0, Math.round((state.endTime - Date.now()) / 1000));
  state.remainingSeconds = left;
  updateTime();

  if (left <= 0) {
    phaseComplete();
  }
}

function phaseComplete() {
  stopTick();

  if (state.status === PHASE.WORK) {
    recordPomodoro();
    updateStats();
    startPhase(PHASE.BREAK);
  } else {
    resetToIdle();
  }
}

function resetToIdle() {
  stopTick();
  state.status = PHASE.IDLE;
  state.paused = false;
  state.totalSeconds = _phaseSeconds(PHASE.WORK);
  state.remainingSeconds = state.totalSeconds;
  state.endTime = null;
  updatePhaseUI();
  updateButton();
  updateStats();
  updateTime();
}

// ── Button handlers ──
btnStart.addEventListener('click', () => {
  if (state.status === PHASE.IDLE) {
    startPhase(PHASE.WORK);
  } else if (state.paused) {
    state.paused = false;
    state.endTime = Date.now() + state.remainingSeconds * 1000;
    state.timerId = setInterval(tick, 200);
    updatePhaseUI();
    updateButton();
  } else {
    state.paused = true;
    stopTick();
    updatePhaseUI();
    updateButton();
  }
});

btnReset.addEventListener('click', resetToIdle);

// ── Settings ──
btnSettings.addEventListener('click', () => {
  settingsPanel.classList.toggle('hidden');
  inputWork.value = settings.workMinutes;
  inputBreak.value = settings.breakMinutes;
});

btnSaveSettings.addEventListener('click', () => {
  const w = parseInt(inputWork.value, 10);
  const b = parseInt(inputBreak.value, 10);
  if (isNaN(w) || w < 1 || w > 120 || isNaN(b) || b < 1 || b > 60) return;

  settings.workMinutes = w;
  settings.breakMinutes = b;
  saveSettings();
  settingsPanel.classList.add('hidden');
  resetToIdle();
});

// ── Init ──
state.totalSeconds = _phaseSeconds(PHASE.WORK);
state.remainingSeconds = state.totalSeconds;
updatePhaseUI();
updateButton();
updateStats();
updateTime();
