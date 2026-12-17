// Stopwatch, lap, dan target pengingat opsional
// Sama seperti timer: waktu dihitung dari stempel waktu, jadi tahan refresh.
(function () {
  'use strict';
  const WF = window.WF;

  const KEY = 'activeStopwatch';
  const TARGET_KEY = 'stopwatchTarget';

  /**
   * state = null (belum mulai) atau
   * { type: 'stopwatch', status: 'running' | 'paused',
   *   elapsedMs, startedAt, sessionStartedAt, laps: [{ lapMs, totalMs }],
   *   targetReachedAt, label, taskId }
   */
  let state = null;
  let targetMs = WF.storage.read(TARGET_KEY, null); // null = tanpa target
  let display, els, tickId, targetId, labelBox;
  let lastLapCount = -1;

  const now = () => Date.now();
  const pad = (n) => String(n).padStart(2, '0');

  function elapsed() {
    if (!state) return 0;
    return state.elapsedMs + (state.status === 'running' ? now() - state.startedAt : 0);
  }

  function split(ms) {
    const cs = Math.floor(ms / 10) % 100;
    const s = Math.floor(ms / 1000);
    return { h: Math.floor(s / 3600), m: Math.floor(s / 60) % 60, s: s % 60, cs };
  }

  /** Format teks: m:ss.cc atau j:mm:ss.cc */
  function formatLap(ms) {
    const t = split(ms);
    const main = t.h > 0 ? `${t.h}:${pad(t.m)}:${pad(t.s)}` : `${pad(t.m)}:${pad(t.s)}`;
    return `${main}.${pad(t.cs)}`;
  }

  function formatMinutes(ms) {
    const min = Math.round(ms / 60000);
    return min >= 60 && min % 60 === 0 ? `${min / 60} jam` : `${min} menit`;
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
  /** @param {{taskId: string, label: string}} [link] jika dimulai dari sebuah task */
  function start(link) {
    WF.sound.unlock();
    if (targetMs) WF.notify.requestPermission();

    let askLabel = false;
    if (!state) {
      askLabel = true;
      const t = now();
      state = {
        type: 'stopwatch',
        status: 'running',
        elapsedMs: 0,
        startedAt: t,
        sessionStartedAt: t,
        laps: [],
        targetReachedAt: null,
        label: link && link.taskId ? link.label : null,
        taskId: link && link.taskId ? link.taskId : null,
      };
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

  function onLabel(label) {
    if (!state) return;
    state.label = label;
    save();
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
    // Sesi stopwatch berakhir saat di-reset
    if (state) {
      WF.sessions.record({
        type: 'stopwatch',
        label: state.label,
        taskId: state.taskId,
        startedAt: state.sessionStartedAt,
        endedAt: now(),
        durationMs: elapsed(),
      });
    }
    state = null;
    save();
    stopLoop();
    render();
  }

  function lap() {
    if (!state || state.status !== 'running') return;
    const total = elapsed();
    const prev = state.laps.length ? state.laps[state.laps.length - 1].totalMs : 0;
    state.laps.push({ lapMs: total - prev, totalMs: total });
    save();
    renderLaps();
  }

  function onPrimary() {
    if (state && state.status === 'running') pause();
    else start();
  }

  // ---------- Target ----------
  function checkTarget(silent) {
    if (!state || !targetMs || state.targetReachedAt) return;
    const e = elapsed();
    if (e < targetMs) return;
    // Kapan tepatnya target tercapai (bisa di masa lalu jika halaman sempat ditutup)
    state.targetReachedAt = state.status === 'running'
      ? state.startedAt + (targetMs - state.elapsedMs)
      : now();
    save();
    if (!silent) {
      WF.sound.play('target');
      WF.notify.show('Target tercapai', `Stopwatch sudah ${formatMinutes(targetMs)}.`);
    }
    render();
  }

  function scheduleTarget() {
    clearTimeout(targetId);
    if (!state || state.status !== 'running' || !targetMs || state.targetReachedAt) return;
    targetId = setTimeout(() => checkTarget(false), Math.max(0, targetMs - elapsed()));
  }

  function setTarget(ms) {
    targetMs = ms && ms > 0 ? ms : null;
    WF.storage.write(TARGET_KEY, targetMs);
    if (state) {
      // Target baru di atas waktu sekarang: pengingat aktif lagi.
      // Target yang sudah terlewati: tandai tercapai tanpa bunyi.
      state.targetReachedAt = null;
      if (targetMs && elapsed() >= targetMs) state.targetReachedAt = now();
      save();
      scheduleTarget();
    }
    render();
  }

  function readTargetInput() {
    const v = parseInt(els.target.value, 10);
    setTarget(Number.isFinite(v) && v > 0 ? Math.min(v, 999) * 60000 : null);
  }

  // ---------- Perulangan ----------
  function run() {
    stopLoop();
    tickId = setInterval(renderTime, 50);
    scheduleTarget();
  }

  function stopLoop() {
    clearInterval(tickId);
    clearTimeout(targetId);
  }

  // ---------- Tampilan ----------
  function renderTime() {
    const ms = elapsed();
    const t = split(ms);
    display.set(pad(Math.min(t.h, 99)) + pad(t.m) + pad(t.s));
    els.cs.textContent = '.' + pad(t.cs);
    els.sr.textContent = `Waktu berjalan ${pad(t.h)}:${pad(t.m)}:${pad(t.s)}`;

    if (targetMs) {
      els.progress.style.transform = `scaleX(${Math.min(1, ms / targetMs)})`;
    }

    if (state && state.status === 'running') {
      WF.title.set('stopwatch', `${t.h ? t.h + ':' : ''}${pad(t.m)}:${pad(t.s)} · Stopwatch`);
    } else {
      WF.title.set('stopwatch', null);
    }
  }

  function render() {
    const status = state ? state.status : 'idle';
    els.card.dataset.status = status;
    els.card.dataset.target = targetMs ? 'on' : 'off';
    els.card.dataset.reached = state && state.targetReachedAt ? 'yes' : 'no';

    els.primary.textContent = { idle: 'Mulai', running: 'Jeda', paused: 'Lanjutkan' }[status];
    els.lap.disabled = status !== 'running';
    els.reset.disabled = status === 'idle';

    let text = '';
    if (state && state.targetReachedAt && targetMs) {
      text = `Target ${formatMinutes(targetMs)} tercapai pukul ${formatHour(state.targetReachedAt)}`;
    } else if (status === 'paused') {
      text = 'Dijeda';
    } else if (targetMs) {
      text = `Pengingat di ${formatMinutes(targetMs)}`;
    }
    els.status.textContent = text;
    els.clearTarget.hidden = !targetMs;

    const tab = document.querySelector('.tab[data-view="stopwatch"]');
    if (tab) tab.classList.toggle('is-running', status === 'running');

    labelBox.sync(!!state, state && state.label, !!(state && state.taskId));
    renderLaps();
    renderTime();
    document.dispatchEvent(new CustomEvent('wf:tools'));
  }

  function renderLaps() {
    const laps = state ? state.laps : [];
    if (laps.length === lastLapCount) return;
    lastLapCount = laps.length;

    els.laps.hidden = laps.length === 0;
    const body = els.laps.tBodies[0];
    body.textContent = '';

    let fastest = -1;
    let slowest = -1;
    if (laps.length >= 3) {
      laps.forEach((l, i) => {
        if (fastest < 0 || l.lapMs < laps[fastest].lapMs) fastest = i;
        if (slowest < 0 || l.lapMs > laps[slowest].lapMs) slowest = i;
      });
    }

    for (let i = laps.length - 1; i >= 0; i--) {
      const tr = document.createElement('tr');
      let tag = '';
      if (i === fastest) {
        tr.className = 'is-fastest';
        tag = ' <span class="lap-tag">tercepat</span>';
      } else if (i === slowest) {
        tr.className = 'is-slowest';
        tag = ' <span class="lap-tag">terlama</span>';
      }
      tr.innerHTML =
        `<td>Lap ${i + 1}${tag}</td>` +
        `<td>${formatLap(laps[i].lapMs)}</td>` +
        `<td>${formatLap(laps[i].totalMs)}</td>`;
      body.appendChild(tr);
    }
  }

  // ---------- Mulai ----------
  function load() {
    const saved = WF.storage.read(KEY, null);
    if (!saved || saved.type !== 'stopwatch' || !['running', 'paused'].includes(saved.status)) return;
    state = saved;
    if (!Array.isArray(state.laps)) state.laps = [];
    if (state.status === 'running') {
      checkTarget(true); // target yang tercapai saat halaman ditutup: tanpa bunyi
      run();
    }
  }

  WF.stopwatch = {
    /** Cuplikan tampilan untuk mode fokus. */
    snapshot() {
      const t = split(elapsed());
      return {
        digits: pad(Math.min(t.h, 99)) + pad(t.m) + pad(t.s),
        cs: '.' + pad(t.cs),
        status: state ? state.status : 'idle',
        title: 'Stopwatch',
        label: state ? state.label : null,
        fromTask: !!(state && state.taskId),
        statusText: els.status.textContent,
        primaryText: els.primary.textContent,
        reached: !!(state && state.targetReachedAt),
      };
    },
    primary() {
      els.primary.click();
    },
    /** Keadaan singkat untuk daftar task. */
    info() {
      return { status: state ? state.status : 'idle', taskId: state ? state.taskId : null };
    },
    /** Mulai stopwatch untuk sebuah task. Gagal jika stopwatch sedang dipakai. */
    startWithTask(task) {
      if (state) return false;
      start({ taskId: task.id, label: task.title });
      return true;
    },
    init() {
      const root = document.getElementById('view-stopwatch');
      els = {
        card: root.querySelector('.sw-card'),
        cs: document.getElementById('sw-cs'),
        sr: document.getElementById('sw-sr'),
        progress: document.getElementById('sw-progress'),
        status: document.getElementById('sw-status'),
        primary: document.getElementById('sw-primary'),
        lap: document.getElementById('sw-lap'),
        reset: document.getElementById('sw-reset'),
        target: document.getElementById('sw-target'),
        clearTarget: document.getElementById('sw-target-clear'),
        laps: document.getElementById('sw-laps'),
      };
      display = WF.FlipDisplay(document.getElementById('sw-flip'), [2, 2, 2]);
      labelBox = WF.LabelBox(document.getElementById('sw-label'), onLabel);

      els.primary.addEventListener('click', onPrimary);
      els.lap.addEventListener('click', lap);
      els.reset.addEventListener('click', reset);
      els.target.addEventListener('change', readTargetInput);
      els.target.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') els.target.blur();
      });
      els.clearTarget.addEventListener('click', () => {
        els.target.value = '';
        setTarget(null);
      });

      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && state && state.status === 'running') {
          checkTarget(false);
          renderTime();
        }
      });
      WF.settings.onChange(() => render());

      if (targetMs) els.target.value = Math.round(targetMs / 60000);
      load();
      render();
    },
  };
})();
