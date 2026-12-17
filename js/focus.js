// Mode fokus: layar bersih berisi jam sekarang + timer ATAU stopwatch.
// Dibuka dengan klik/ketuk angka timer/stopwatch. Keluar: klik latar, ×, atau Esc.
(function () {
  'use strict';
  const WF = window.WF;

  const CONTROLS_HIDE_MS = 2500;

  let els, clockDisplay, mainDisplay;
  let tool = null; // 'timer' | 'stopwatch' saat terbuka
  let tickId, hideId, wakeLock = null;
  let lastInfo = '';

  const pad = (n) => String(n).padStart(2, '0');

  // ---------- Buka / tutup ----------
  function open(which) {
    if (tool) return;
    tool = which;
    els.root.dataset.tool = which;
    mainDisplay = WF.FlipDisplay(els.main, which === 'timer' ? [2, 2] : [2, 2, 2]);
    els.cs.hidden = which !== 'stopwatch';
    lastInfo = '';

    els.root.hidden = false;
    els.app.inert = true;
    document.body.classList.add('is-focus-mode');

    render(false);
    tickId = setInterval(() => render(true), 100);
    showControls();

    // Layar penuh sungguhan (harus dipanggil di dalam klik pengguna)
    const el = document.documentElement;
    if (el.requestFullscreen && !document.fullscreenElement) {
      el.requestFullscreen().catch(() => {});
    }
    requestWakeLock();
    els.root.focus();
  }

  function close() {
    if (!tool) return;
    const which = tool;
    tool = null;
    clearInterval(tickId);
    clearTimeout(hideId);
    els.root.hidden = true;
    els.app.inert = false;
    document.body.classList.remove('is-focus-mode');
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    releaseWakeLock();
    // Kembalikan fokus keyboard ke angka yang tadi diklik
    const back = document.querySelector(which === 'timer' ? '.timer-display' : '.sw-display');
    if (back) back.focus();
  }

  // ---------- Layar tetap menyala ----------
  async function requestWakeLock() {
    if (!('wakeLock' in navigator) || wakeLock) return;
    try {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => {
        wakeLock = null;
      });
    } catch (e) {
      wakeLock = null; // tidak didukung / ditolak: abaikan
    }
  }

  function releaseWakeLock() {
    if (wakeLock) wakeLock.release().catch(() => {});
    wakeLock = null;
  }

  // ---------- Kontrol (muncul saat mouse bergerak / layar diketuk) ----------
  function showControls() {
    els.root.classList.add('show-controls');
    clearTimeout(hideId);
    hideId = setTimeout(() => els.root.classList.remove('show-controls'), CONTROLS_HIDE_MS);
  }

  function controlsVisible() {
    return els.root.classList.contains('show-controls');
  }

  // ---------- Tampilan ----------
  function render(animate) {
    if (!tool) return;
    const now = new Date();
    const is24 = WF.settings.get().format24h;
    let h = now.getHours();
    let ampm = '';
    if (!is24) {
      ampm = h < 12 ? 'AM' : 'PM';
      h = h % 12 || 12;
    }
    clockDisplay.set(pad(h) + pad(now.getMinutes()) + pad(now.getSeconds()), animate);
    els.ampm.textContent = ampm;
    els.ampm.hidden = is24;

    const s = tool === 'timer' ? WF.timer.snapshot() : WF.stopwatch.snapshot();
    mainDisplay.set(s.digits, animate);
    if (tool === 'stopwatch') els.cs.textContent = s.cs;

    els.root.dataset.status = s.status;
    els.root.dataset.break = s.isBreak ? 'yes' : 'no';
    els.root.dataset.reached = s.reached ? 'yes' : 'no';
    els.primary.textContent = s.primaryText;

    // Baris keterangan: jenis/fase · indikator sesi · label
    const dots = s.dots || [];
    const label = s.label ? (s.fromTask ? 'Task: ' : '') + s.label : '';
    const info = [s.title, dots.join(','), label, s.statusText].join('|');
    if (info !== lastInfo) {
      lastInfo = info;
      els.info.textContent = '';
      const sep = () => {
        const x = document.createElement('span');
        x.className = 'fm-sep';
        x.textContent = '·';
        return x;
      };
      els.info.append(s.title);
      if (dots.length) {
        const wrap = document.createElement('span');
        wrap.className = 'pomo-dots';
        wrap.setAttribute('role', 'img');
        const done = dots.filter((d) => d === 'done').length;
        wrap.setAttribute('aria-label', `${done} dari ${dots.length} sesi fokus selesai`);
        dots.forEach((d) => {
          const dot = document.createElement('span');
          dot.className = 'pomo-dot' + (d === 'done' ? ' is-done' : d === 'current' ? ' is-current' : '');
          wrap.appendChild(dot);
        });
        els.info.append(sep(), wrap);
      }
      if (label) els.info.append(sep(), label);
      els.status.textContent = s.statusText;
    }
  }

  // ---------- Event ----------
  function onRootClick(e) {
    if (e.target instanceof Element && e.target.closest('.fm-primary, .fm-close')) return;
    // Ketuk pertama memunculkan kontrol; ketuk berikutnya di latar = keluar
    if (!controlsVisible()) showControls();
    else close();
  }

  function onKey(e) {
    if (!tool) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === ' ' && !(e.target instanceof Element && e.target.closest('button'))) {
      // Spasi = Jeda / Lanjutkan
      e.preventDefault();
      WF[tool].primary();
      showControls();
      render(false);
    } else {
      showControls();
    }
  }

  function makeOpener(el, which) {
    el.setAttribute('role', 'button');
    el.tabIndex = 0;
    el.setAttribute('aria-label', 'Buka mode fokus');
    el.title = 'Klik untuk mode fokus';
    el.addEventListener('click', () => open(which));
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open(which);
      }
    });
  }

  WF.focusMode = {
    open,
    close,
    isOpen: () => !!tool,
    init() {
      els = {
        app: document.querySelector('.app'),
        root: document.getElementById('focus-mode'),
        clock: document.getElementById('fm-clock'),
        ampm: document.getElementById('fm-ampm'),
        main: document.getElementById('fm-main'),
        cs: document.getElementById('fm-cs'),
        info: document.getElementById('fm-info'),
        status: document.getElementById('fm-status'),
        primary: document.getElementById('fm-primary'),
        close: document.getElementById('fm-close'),
      };
      clockDisplay = WF.FlipDisplay(els.clock, [2, 2, 2]);

      makeOpener(document.querySelector('.timer-display'), 'timer');
      makeOpener(document.querySelector('.sw-display'), 'stopwatch');
      document.querySelectorAll('.fm-open').forEach((btn) =>
        btn.addEventListener('click', () => open(btn.dataset.tool))
      );

      els.root.addEventListener('click', onRootClick);
      els.root.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'mouse') showControls();
      });
      els.primary.addEventListener('click', () => {
        WF[tool].primary();
        showControls();
        render(false);
      });
      els.close.addEventListener('click', close);
      document.addEventListener('keydown', onKey);

      // Keluar dari layar penuh (mis. tombol Esc browser) = keluar mode fokus
      document.addEventListener('fullscreenchange', () => {
        if (!document.fullscreenElement && tool) close();
      });
      // Wake lock dilepas browser saat tab disembunyikan; minta lagi saat kembali
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden && tool) {
          requestWakeLock();
          render(false);
        }
      });
    },
  };
})();
