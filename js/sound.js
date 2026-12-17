// Bunyi (Web Audio API, tanpa file audio) & notifikasi browser
(function () {
  'use strict';
  const WF = (window.WF = window.WF || {});

  // ---------- Bunyi ----------
  let ctx = null;

  function getCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(ac, freq, at, duration, volume = 0.25) {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, at);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
    osc.connect(gain).connect(ac.destination);
    osc.start(at);
    osc.stop(at + duration + 0.05);
  }

  // Pola bunyi: [frekuensi Hz, mulai detik, durasi detik]
  const PATTERNS = {
    // Timer habis: tiga kali "ding-dong"
    timerEnd: [0, 0.9, 1.8].flatMap((t) => [
      [880, t, 0.3],
      [1318.5, t + 0.2, 0.55],
    ]),
    // Pergantian fase Pomodoro: dua nada lembut
    phase: [
      [659.3, 0, 0.35],
      [987.8, 0.25, 0.6],
    ],
    // Target stopwatch tercapai: satu denting
    target: [
      [1046.5, 0, 0.7],
    ],
    // Uji suara
    test: [
      [880, 0, 0.35],
    ],
  };

  WF.sound = {
    /** Panggil di dalam klik pengguna agar browser mengizinkan audio. */
    unlock() {
      getCtx();
    },
    play(kind) {
      if (!WF.settings.get().sound) return;
      const ac = getCtx();
      if (!ac) return;
      const t0 = ac.currentTime + 0.05;
      (PATTERNS[kind] || PATTERNS.test).forEach(([f, t, d]) => tone(ac, f, t0 + t, d));
    },
  };

  // ---------- Notifikasi browser ----------
  const supported = 'Notification' in window;

  WF.notify = {
    /** Minta izin hanya sekali, saat pertama kali dibutuhkan. */
    requestPermission() {
      if (!supported || Notification.permission !== 'default') return;
      try {
        Notification.requestPermission();
      } catch (e) {
        /* browser lama */
      }
    },
    /** Tampilkan notifikasi hanya jika tab sedang tidak dilihat. */
    show(title, body) {
      if (!supported || Notification.permission !== 'granted' || !document.hidden) return;
      try {
        const n = new Notification(title, { body, tag: 'waktu-fokus' });
        n.onclick = () => {
          window.focus();
          n.close();
        };
      } catch (e) {
        /* sebagian browser HP butuh service worker; abaikan */
      }
    },
  };
})();
