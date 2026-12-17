// Timer hitung mundur (Pomodoro menyusul di Tahap 4)
// Waktu dihitung dari stempel waktu (Date.now), bukan dari hitungan interval,
// sehingga tetap akurat walau tab ditinggal atau halaman di-refresh.
(function () {
  'use strict';
  const WF = window.WF;

  const KEY = 'activeTimer';
  const LAST_KEY = 'timerLast';
  const MAX_MS = (99 * 60 + 59) * 1000;
  const BASE_TITLE = document.title;

  /**
   * state = null (belum mulai) atau
   * { type: 'timer', status: 'running' | 'paused' | 'done',
   *   durationMs, elapsedMs, startedAt, sessionStartedAt, endedAt, label, taskId }
   * - elapsedMs: waktu terpakai sebelum segmen berjalan sekarang
   * - startedAt: kapan segmen berjalan sekarang dimulai (null saat dijeda)
   */
  let state = null;
  let durationMs = clampDuration(WF.storage.read(LAST_KEY, 25 * 60 * 1000));
  let display, els, tickId, endId;
  let missedEnd = null; // waktu selesai jika timer habis saat halaman ditutup

  const now = () => Date.now();
  const pad = (n) => String(n).padStart(2, '0');

  function clampDuration(ms) {
    const n = Number(ms);
    return Number.isFinite(n) ? Math.min(Math.max(0, Math.round(n / 1000) * 1000), MAX_MS) : 0;
  }

  function elapsed() {
    if (!state) return 0;
    return state.elapsedMs + (state.status === 'running' ? now() - state.startedAt : 0);
  }

  function remaining() {
    if (!state) return durationMs;
    if (state.status === 'done') return 0;
    return Math.max(0, state.durationMs - elapsed());
  }

  function formatClock(ms) {
    const total = Math.ceil(ms / 1000);
    return pad(Math.floor(total / 60)) + ':' + pad(total % 60);
  }

  function formatHour(ts) {
    return new Intl.DateTimeFormat('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: !WF.settings.get().format24h,
    }).format(ts);
  }

  function save() {
    if (state) WF.storage.write(KEY, state);
    else WF.storage.remove(KEY);
  }

  // ---------- Aksi ----------
  function start() {
    WF.sound.unlock();
    WF.notify.requestPermission();
    missedEnd = null;

    if (!state || state.status === 'done') {
      const ms = state ? state.durationMs : durationMs;
      if (ms <= 0) {
        setStatus('Atur waktunya dulu.', true);
        els.min.focus();
        return;
      }
      const t = now();
      state = {
        type: 'timer',
        status: 'running',
        durationMs: ms,
        elapsedMs: 0,
        startedAt: t,
        sessionStartedAt: t,
        endedAt: null,
        label: null, // diisi di Tahap 5
        taskId: null, // diisi di Tahap 6
      };
    } else if (state.status === 'paused') {
      state.status = 'running';
      state.startedAt = now();
    } else {
      return;
    }
    save();
    run();
    render();
  }

  function pause() {
    if (!state || state.status !== 'running') return;
    state.elapsedMs = elapsed();
    state.startedAt = null;
    state.status = 'paused';
    save();
    stopLoop();
    render();
  }

  function reset() {
    state = null;
    missedEnd = null;
    save();
    stopLoop();
    render();
  }

  function finish(silent) {
    if (!state || state.status !== 'running') return;
    stopLoop();
    state.endedAt = state.startedAt + (state.durationMs - state.elapsedMs);
    state.elapsedMs = state.durationMs;
    state.startedAt = null;
    state.status = 'done';
    save();
    // Tahap 5: sesi dicatat di sini
    if (silent) {
      missedEnd = state.endedAt;
    } else {
      WF.sound.play('timerEnd');
      WF.notify.show('Waktu habis!', `Timer ${formatClock(state.durationMs)} selesai.`);
    }
    render();
  }

  function onPrimary() {
    if (state && state.status === 'running') pause();
    else start();
  }

  // ---------- Perulangan ----------
  function run() {
    stopLoop();
    tickId = setInterval(update, 250);
    // Satu setTimeout tepat di waktu selesai (tidak berantai, jadi tidak
    // terlalu diperlambat browser saat tab di latar belakang).
    endId = setTimeout(() => finish(false), remaining());
  }

  function stopLoop() {
    clearInterval(tickId);
    clearTimeout(endId);
  }

  function update() {
    if (state && state.status === 'running' && remaining() <= 0) {
      finish(false);
      return;
    }
    renderTime();
  }

  // ---------- Tampilan ----------
  function setStatus(text, warn = false) {
    els.status.textContent = text;
    els.status.classList.toggle('is-warn', warn);
  }

  function renderTime() {
    const ms = remaining();
    const text = formatClock(ms);
    display.set(text.replace(':', ''));
    els.sr.textContent = `Sisa waktu ${text}`;

    const total = state ? state.durationMs : durationMs;
    const progress = state && total > 0 ? Math.min(1, elapsed() / total) : 0;
    els.progress.style.transform = `scaleX(${progress})`;

    if (state && state.status === 'running') {
      document.title = `${text} · Timer — ${BASE_TITLE}`;
    } else if (state && state.status === 'done') {
      document.title = `Waktu habis! — ${BASE_TITLE}`;
    } else {
      document.title = BASE_TITLE;
    }
  }

  function render() {
    const status = state ? state.status : 'idle';
    els.card.dataset.status = status;
    els.setup.hidden = status !== 'idle';
    els.reset.disabled = status === 'idle';

    els.primary.textContent = {
      idle: 'Mulai',
      running: 'Jeda',
      paused: 'Lanjutkan',
      done: 'Ulangi',
    }[status];

    if (status === 'running') {
      setStatus(`Selesai pukul ${formatHour(state.startedAt + remaining())}`);
    } else if (status === 'paused') {
      setStatus('Dijeda');
    } else if (status === 'done') {
      setStatus(missedEnd ? `Waktu habis pukul ${formatHour(missedEnd)}` : 'Waktu habis!');
    } else {
      setStatus('');
    }

    const tab = document.querySelector('.tab[data-view="timer"]');
    if (tab) tab.classList.toggle('is-running', status === 'running');

    renderPresets();
    renderTime();
  }

  // ---------- Pengaturan waktu ----------
  function syncInputs() {
    const total = Math.round(durationMs / 1000);
    els.min.value = pad(Math.floor(total / 60));
    els.sec.value = pad(total % 60);
  }

  function readInputs() {
    let m = parseInt(els.min.value, 10);
    let s = parseInt(els.sec.value, 10);
    m = Number.isFinite(m) ? Math.min(Math.max(m, 0), 99) : 0;
    s = Number.isFinite(s) ? Math.min(Math.max(s, 0), 59) : 0;
    setDuration((m * 60 + s) * 1000, false);
  }

  function setDuration(ms, updateInputs = true) {
    durationMs = clampDuration(ms);
    WF.storage.write(LAST_KEY, durationMs);
    if (updateInputs) syncInputs();
    renderPresets();
    renderTime();
  }

  function renderPresets() {
    els.presets.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.min) * 60000 === durationMs));
    });
  }

  // ---------- Mulai ----------
  function load() {
    const saved = WF.storage.read(KEY, null);
    if (!saved || saved.type !== 'timer' || !['running', 'paused', 'done'].includes(saved.status)) {
      return;
    }
    state = saved;
    if (state.status === 'running') {
      if (remaining() <= 0) finish(true);
      else run();
    }
  }

  WF.timer = {
    init() {
      const root = document.getElementById('view-timer');
      els = {
        card: root.querySelector('.timer-card'),
        status: document.getElementById('timer-status'),
        sr: document.getElementById('timer-sr'),
        progress: document.getElementById('timer-progress'),
        setup: document.getElementById('timer-setup'),
        min: document.getElementById('timer-min'),
        sec: document.getElementById('timer-sec'),
        primary: document.getElementById('timer-primary'),
        reset: document.getElementById('timer-reset'),
        presets: Array.from(root.querySelectorAll('.preset')),
      };
      display = WF.FlipDisplay(document.getElementById('timer-flip'), [2, 2]);

      els.primary.addEventListener('click', onPrimary);
      els.reset.addEventListener('click', reset);
      els.presets.forEach((btn) =>
        btn.addEventListener('click', () => setDuration(Number(btn.dataset.min) * 60000))
      );
      [els.min, els.sec].forEach((input) => {
        input.addEventListener('input', readInputs);
        input.addEventListener('blur', syncInputs);
        input.addEventListener('focus', () => input.select());
        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            readInputs();
            start();
          }
        });
      });

      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) update();
      });
      WF.settings.onChange(() => render());

      syncInputs();
      load();
      render();
    },
  };
})();
