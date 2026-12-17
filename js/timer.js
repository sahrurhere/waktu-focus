// Timer hitung mundur & mode Pomodoro
// Waktu dihitung dari stempel waktu (Date.now), bukan dari hitungan interval,
// sehingga tetap akurat walau tab ditinggal atau halaman di-refresh.
(function () {
  'use strict';
  const WF = window.WF;

  const KEY = 'activeTimer';
  const LAST_KEY = 'timerLast';
  const MODE_KEY = 'timerMode';
  const MAX_MS = (99 * 60 + 59) * 1000;

  const PHASE_NAMES = {
    focus: 'Fokus',
    short: 'Istirahat pendek',
    long: 'Istirahat panjang',
  };

  /**
   * state = null (belum mulai) atau
   * { type: 'timer' | 'pomodoro', status: 'running' | 'paused' | 'done',
   *   durationMs, elapsedMs, startedAt, sessionStartedAt, endedAt, label, taskId,
   *   phase: 'focus' | 'short' | 'long',   // khusus pomodoro
   *   completed: number }                   // sesi fokus selesai dalam siklus ini
   * - elapsedMs: waktu terpakai sebelum segmen berjalan sekarang
   * - startedAt: kapan segmen berjalan sekarang dimulai (null saat dijeda)
   */
  let state = null;
  let mode = WF.storage.read(MODE_KEY, 'timer') === 'pomodoro' ? 'pomodoro' : 'timer';
  let durationMs = clampDuration(WF.storage.read(LAST_KEY, 25 * 60 * 1000));
  let display, els, tickId, endId, labelBox;
  let missedEnd = null; // waktu selesai jika fase habis saat halaman ditutup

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
    if (!state) return idleDuration();
    if (state.status === 'done') return 0;
    return Math.max(0, state.durationMs - elapsed());
  }

  function endTime() {
    return state.startedAt + (state.durationMs - state.elapsedMs);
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

  // ---------- Pomodoro ----------
  function pomo() {
    return WF.settings.get().pomodoro;
  }

  function phaseDuration(phase) {
    const p = pomo();
    const min = { focus: p.focus, short: p.shortBreak, long: p.longBreak }[phase];
    return clampDuration(min * 60000);
  }

  /** Fase berikutnya: fokus → istirahat pendek, atau istirahat panjang setelah N sesi fokus. */
  function nextPhase(phase, completed) {
    if (phase === 'focus') {
      const done = completed + 1;
      return { phase: done >= pomo().rounds ? 'long' : 'short', completed: done };
    }
    return { phase: 'focus', completed: phase === 'long' ? 0 : completed };
  }

  function idleDuration() {
    return mode === 'pomodoro' ? phaseDuration('focus') : durationMs;
  }

  function newState(type, ms, startAt, extra = {}) {
    return {
      type,
      status: 'running',
      durationMs: ms,
      elapsedMs: 0,
      startedAt: startAt,
      sessionStartedAt: startAt,
      endedAt: null,
      label: null, // diisi di Tahap 5
      taskId: null, // diisi di Tahap 6
      ...extra,
    };
  }

  /** Mulai fase berikutnya pada waktu `at` (tepat saat fase sebelumnya berakhir). */
  function enterNextPhase(at) {
    const next = nextPhase(state.phase, state.completed);
    state = newState('pomodoro', phaseDuration(next.phase), at, {
      phase: next.phase,
      completed: next.completed,
      label: state.label,
      taskId: state.taskId,
    });
  }

  // ---------- Pencatatan sesi ----------
  /** Catat sesi yang sedang berjalan. Istirahat Pomodoro tidak dicatat sebagai waktu fokus. */
  function recordCurrent(endedAt, durationMs, complete = false) {
    if (state.type === 'pomodoro' && state.phase !== 'focus') return null;
    return WF.sessions.record({
      type: state.type,
      label: state.label,
      taskId: state.taskId,
      startedAt: state.sessionStartedAt,
      endedAt,
      durationMs,
      complete,
    });
  }

  function onLabel(label) {
    if (!state) return;
    state.label = label;
    // Sesi yang baru saja selesai ikut diperbarui labelnya
    if (state.status === 'done' && state.lastSessionId) {
      WF.sessions.update(state.lastSessionId, { label });
    }
    save();
  }

  /** Dipanggil saat fase pomodoro yang berjalan habis: pindah fase otomatis. */
  function advancePhase() {
    if (!state || state.type !== 'pomodoro' || state.status !== 'running') return;
    stopLoop();
    // Bisa lebih dari satu fase terlewat (misal laptop sempat tidur)
    let guard = 0;
    while (state.status === 'running' && remaining() <= 0 && guard++ < 50) {
      const endedAt = endTime();
      recordCurrent(endedAt, state.durationMs, true);
      enterNextPhase(endedAt);
    }
    save();
    WF.sound.play('phase');
    WF.notify.show(
      state.phase === 'focus' ? 'Waktunya fokus lagi' : 'Waktunya istirahat',
      `${PHASE_NAMES[state.phase]} ${formatClock(state.durationMs)}`
    );
    run();
    render();
  }

  // ---------- Aksi ----------
  /** @param {{taskId: string, label: string}} [link] jika dimulai dari sebuah task */
  function start(link) {
    WF.sound.unlock();
    WF.notify.requestPermission();
    const wasDone = state && state.status === 'done';
    const fromTask = link && link.taskId ? { taskId: link.taskId, label: link.label } : {};
    let askLabel = false;
    missedEnd = null;

    if (!state || wasDone) {
      if (mode === 'pomodoro') {
        if (wasDone && state.type === 'pomodoro') {
          enterNextPhase(now()); // lanjut siklus, label ikut terbawa
        } else {
          state = newState('pomodoro', phaseDuration('focus'), now(), {
            phase: 'focus',
            completed: 0,
            ...fromTask,
          });
          askLabel = true;
        }
      } else {
        const ms = wasDone ? state.durationMs : durationMs;
        if (ms <= 0) {
          setStatus('Atur waktunya dulu.', true);
          els.min.focus();
          return;
        }
        state = newState('timer', ms, now(), fromTask);
        askLabel = true;
      }
    } else if (state.status === 'paused') {
      state.status = 'running';
      state.startedAt = now();
    } else {
      return;
    }
    save();
    run();
    // Sesi baru: tanya "Dalam rangka apa?" — kecuali dimulai dari task (label = nama task)
    if (askLabel && !state.taskId) labelBox.ask(state.label);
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
    // Dihentikan sebelum habis: waktu yang sudah terpakai tetap dicatat
    if (state && state.status !== 'done') recordCurrent(now(), elapsed());
    state = null;
    missedEnd = null;
    save();
    stopLoop();
    render();
  }

  /** Pomodoro: akhiri fase sekarang lebih awal dan langsung masuk fase berikutnya. */
  function skip() {
    if (!state || state.type !== 'pomodoro' || state.status === 'done') return;
    recordCurrent(now(), elapsed()); // fokus yang dilewati tetap dicatat sebagian
    enterNextPhase(now());
    save();
    run();
    render();
  }

  /** Timer biasa habis, atau fase pomodoro habis saat halaman ditutup. */
  function finish(silent) {
    if (!state || state.status !== 'running') return;
    stopLoop();
    state.endedAt = endTime();
    state.elapsedMs = state.durationMs;
    state.startedAt = null;
    state.status = 'done';
    state.lastSessionId = recordCurrent(state.endedAt, state.durationMs, true);
    save();
    if (silent) {
      missedEnd = state.endedAt;
    } else {
      WF.sound.play('timerEnd');
      WF.notify.show('Waktu habis!', `Timer ${formatClock(state.durationMs)} selesai.`);
    }
    render();
  }

  function onEnd() {
    if (state && state.type === 'pomodoro') advancePhase();
    else finish(false);
  }

  function onPrimary() {
    if (state && state.status === 'running') pause();
    else start();
  }

  function setMode(next) {
    if (state || next === mode) return; // mode hanya bisa diganti saat timer tidak aktif
    mode = next;
    WF.storage.write(MODE_KEY, mode);
    render();
  }

  // ---------- Perulangan ----------
  function run() {
    stopLoop();
    tickId = setInterval(update, 250);
    // Satu setTimeout tepat di waktu selesai (tidak berantai, jadi tidak
    // terlalu diperlambat browser saat tab di latar belakang).
    endId = setTimeout(onEnd, remaining());
  }

  function stopLoop() {
    clearInterval(tickId);
    clearTimeout(endId);
  }

  function update() {
    if (state && state.status === 'running' && remaining() <= 0) {
      onEnd();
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

    const total = state ? state.durationMs : idleDuration();
    const progress = state && total > 0 ? Math.min(1, elapsed() / total) : 0;
    els.progress.style.transform = `scaleX(${progress})`;

    const what = state && state.type === 'pomodoro' ? PHASE_NAMES[state.phase] : 'Timer';
    if (state && state.status === 'running') {
      WF.title.set('timer', `${text} · ${what}`);
    } else if (state && state.status === 'done') {
      WF.title.set('timer', state.type === 'pomodoro' ? `${what} selesai` : 'Waktu habis!');
    } else {
      WF.title.set('timer', null);
    }
  }

  function renderPomodoro() {
    const isPomo = mode === 'pomodoro';
    els.pomoInfo.hidden = !isPomo;
    if (!isPomo) return;

    const phase = state ? state.phase : 'focus';
    const completed = state ? state.completed : 0;
    const rounds = pomo().rounds;
    els.card.dataset.phase = phase;
    els.phase.textContent = PHASE_NAMES[phase];

    // Indikator sesi: ● selesai, ◉ sedang fokus, ○ belum
    els.dots.textContent = '';
    for (let i = 0; i < rounds; i++) {
      const dot = document.createElement('span');
      dot.className = 'pomo-dot';
      if (i < completed) dot.classList.add('is-done');
      else if (i === completed && phase === 'focus' && state) dot.classList.add('is-current');
      els.dots.appendChild(dot);
    }
    const current = Math.min(phase === 'focus' ? completed + 1 : completed, rounds);
    els.dots.setAttribute('aria-label', `Sesi fokus ${current} dari ${rounds}`);
  }

  function render() {
    const status = state ? state.status : 'idle';
    const isPomo = mode === 'pomodoro';
    els.card.dataset.status = status;
    els.card.dataset.mode = mode;

    els.modeBtns.forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.mode === mode));
      btn.disabled = !!state && btn.dataset.mode !== mode;
    });

    els.setup.hidden = status !== 'idle' || isPomo;
    els.pomoSettings.hidden = status !== 'idle' || !isPomo;
    els.reset.disabled = status === 'idle';
    els.skip.hidden = !isPomo || status === 'idle' || status === 'done';

    // Label tombol utama
    let primary = { idle: 'Mulai', running: 'Jeda', paused: 'Lanjutkan', done: 'Ulangi' }[status];
    if (isPomo && status === 'idle') primary = 'Mulai fokus';
    if (isPomo && status === 'done') {
      primary = nextPhase(state.phase, state.completed).phase === 'focus' ? 'Mulai fokus' : 'Mulai istirahat';
    }
    els.primary.textContent = primary;

    // Status
    if (status === 'running') {
      let text = `Selesai pukul ${formatHour(endTime())}`;
      if (state.type === 'pomodoro') {
        const next = nextPhase(state.phase, state.completed);
        const min = Math.round(phaseDuration(next.phase) / 60000);
        text += next.phase === 'focus' ? ` · lalu fokus ${min} menit` : ` · lalu istirahat ${min} menit`;
      }
      setStatus(text);
    } else if (status === 'paused') {
      setStatus('Dijeda');
    } else if (status === 'done') {
      const what = state.type === 'pomodoro' ? `${PHASE_NAMES[state.phase]} selesai` : 'Waktu habis';
      setStatus(missedEnd ? `${what} pukul ${formatHour(missedEnd)}` : `${what}!`);
    } else {
      setStatus('');
    }

    const tab = document.querySelector('.tab[data-view="timer"]');
    if (tab) tab.classList.toggle('is-running', status === 'running');

    labelBox.sync(!!state, state && state.label, !!(state && state.taskId));
    renderPomodoro();
    renderPresets();
    renderTime();
    document.dispatchEvent(new CustomEvent('wf:tools'));
  }

  // ---------- Pengaturan waktu (timer biasa) ----------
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

  // ---------- Pengaturan Pomodoro ----------
  const POMO_FIELDS = [
    { id: 'pomo-focus', key: 'focus', max: 99 },
    { id: 'pomo-short', key: 'shortBreak', max: 99 },
    { id: 'pomo-long', key: 'longBreak', max: 99 },
    { id: 'pomo-rounds', key: 'rounds', max: 12 },
  ];

  function syncPomoInputs() {
    const p = pomo();
    POMO_FIELDS.forEach((f) => {
      const input = document.getElementById(f.id);
      if (document.activeElement !== input) input.value = p[f.key]; // jangan ganggu yang sedang diketik
    });
  }

  function readPomoInput(field, input) {
    const v = parseInt(input.value, 10);
    if (!Number.isFinite(v)) return;
    const val = Math.min(Math.max(v, 1), field.max);
    if (val !== pomo()[field.key]) WF.settings.update({ pomodoro: { [field.key]: val } });
  }

  // ---------- Mulai ----------
  function load() {
    const saved = WF.storage.read(KEY, null);
    if (
      !saved ||
      !['timer', 'pomodoro'].includes(saved.type) ||
      !['running', 'paused', 'done'].includes(saved.status)
    ) {
      return;
    }
    state = saved;
    mode = saved.type;
    if (state.status === 'running') {
      if (remaining() <= 0) finish(true); // habis saat halaman ditutup: berhenti, tanpa bunyi
      else run();
    }
  }

  WF.timer = {
    /** Cuplikan tampilan untuk mode fokus. */
    snapshot() {
      const isPomo = state ? state.type === 'pomodoro' : mode === 'pomodoro';
      const phase = state ? state.phase : 'focus';
      // Indikator sesi: 'done' | 'current' | 'todo'
      const dots = [];
      if (isPomo) {
        const completed = state ? state.completed : 0;
        for (let i = 0; i < pomo().rounds; i++) {
          dots.push(i < completed ? 'done' : i === completed && phase === 'focus' && state ? 'current' : 'todo');
        }
      }
      return {
        digits: formatClock(remaining()).replace(':', ''),
        status: state ? state.status : 'idle',
        title: isPomo ? PHASE_NAMES[phase] : 'Timer',
        isBreak: isPomo && phase !== 'focus',
        dots,
        label: state ? state.label : null,
        fromTask: !!(state && state.taskId),
        statusText: els.status.textContent,
        primaryText: els.primary.textContent,
      };
    },
    /** Tombol utama (Mulai / Jeda / Lanjutkan / Ulangi), sama seperti di kartu. */
    primary() {
      els.primary.click();
    },
    /** Keadaan singkat untuk daftar task. */
    info() {
      return {
        status: state ? state.status : 'idle',
        type: state ? state.type : mode,
        taskId: state ? state.taskId : null,
        durationMs,
      };
    },
    /** Mulai timer/pomodoro untuk sebuah task. Gagal jika timer sedang dipakai. */
    startWithTask(task, asPomodoro) {
      if (state && state.status !== 'done') return false;
      if (state) {
        state = null;
        save();
      }
      mode = asPomodoro ? 'pomodoro' : 'timer';
      WF.storage.write(MODE_KEY, mode);
      start({ taskId: task.id, label: task.title });
      if (!state) render(); // misal durasi timer 0
      return !!state;
    },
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
        skip: document.getElementById('timer-skip'),
        presets: Array.from(root.querySelectorAll('.preset')),
        modeBtns: Array.from(root.querySelectorAll('.mode-switch button')),
        pomoInfo: document.getElementById('pomo-info'),
        phase: document.getElementById('pomo-phase'),
        dots: document.getElementById('pomo-dots'),
        pomoSettings: document.getElementById('pomo-settings'),
      };
      display = WF.FlipDisplay(document.getElementById('timer-flip'), [2, 2]);
      labelBox = WF.LabelBox(document.getElementById('timer-label'), onLabel);

      els.primary.addEventListener('click', onPrimary);
      els.reset.addEventListener('click', reset);
      els.skip.addEventListener('click', skip);
      els.modeBtns.forEach((btn) => btn.addEventListener('click', () => setMode(btn.dataset.mode)));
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
      POMO_FIELDS.forEach((field) => {
        const input = document.getElementById(field.id);
        input.addEventListener('input', () => readPomoInput(field, input));
        input.addEventListener('blur', syncPomoInputs);
        input.addEventListener('focus', () => input.select());
      });

      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) update();
      });
      WF.settings.onChange(() => {
        syncPomoInputs(); // durasi bisa diubah dari panel Pengaturan
        render();
      });

      syncInputs();
      syncPomoInputs();
      load();
      render();
    },
  };
})();
