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

  // ---------- Suara flip: kertas / halaman buku (dari noise, tanpa file) ----------
  let noiseBuf = null;

  function getNoise(ac) {
    if (!noiseBuf || noiseBuf.sampleRate !== ac.sampleRate) {
      noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); // 1 detik
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }

  // Sepotong noise yang disaring dengan selubung volume
  function burst(ac, at, dur, o) {
    const src = ac.createBufferSource();
    src.buffer = getNoise(ac);
    src.playbackRate.value = 0.9 + Math.random() * 0.2;
    const filter = ac.createBiquadFilter();
    filter.type = o.type;
    filter.frequency.setValueAtTime(o.freq, at);
    if (o.freqEnd) filter.frequency.exponentialRampToValueAtTime(o.freqEnd, at + dur);
    filter.Q.value = o.q || 0.7;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(o.peak, at + o.attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(filter).connect(gain).connect(ac.destination);
    src.start(at, Math.random() * 0.8, dur + 0.05);
  }

  const FLIP_VOLUME = { low: 0.35, medium: 0.75, high: 1.4 };

  /**
   * "Sret" kertas saat lembar jatuh, lalu "tak" lembut saat mendarat
   * (waktunya mengikuti animasi kartu 560 ms). Sedikit diacak tiap detik
   * agar tidak terdengar seperti mesin. Banyak angka berganti = lebih tebal.
   */
  function playFlip(count, compact, level) {
    const ac = getCtx();
    if (!ac) return;
    const r = () => 0.85 + Math.random() * 0.3;
    const v = (FLIP_VOLUME[level] || FLIP_VOLUME.medium) * Math.min(1 + 0.12 * (count - 1), 1.5);
    const t0 = ac.currentTime + 0.01;
    const land = compact ? 0.02 : 0.47;

    if (!compact) {
      // desis halaman yang dibalik
      burst(ac, t0, 0.34, { type: 'bandpass', freq: 1500 * r(), freqEnd: 4200 * r(), q: 0.6, peak: 0.16 * v, attack: 0.22 });
    }
    // lembar mendarat: tepukan kertas + sedikit "badan"
    burst(ac, t0 + land, 0.08, { type: 'bandpass', freq: 2400 * r(), q: 1.1, peak: 0.3 * v, attack: 0.004 });
    burst(ac, t0 + land, 0.06, { type: 'lowpass', freq: 450 * r(), q: 0.7, peak: 0.18 * v, attack: 0.003 });
    if (count >= 3) {
      burst(ac, t0 + land + 0.028, 0.07, { type: 'bandpass', freq: 2000 * r(), q: 1.1, peak: 0.16 * v, attack: 0.004 });
    }
  }

  WF.sound = {
    /** Suara flip tiap pergantian angka; hanya jika suara utama & suara flip menyala. */
    flip(count = 1, compact = false) {
      const s = WF.settings.get();
      if (!s.sound || !s.flipSound || count < 1) return;
      playFlip(count, compact, s.flipVolume);
    },
    /** Contoh suara flip untuk tombol uji (mengabaikan sakelar flip). */
    previewFlip(level) {
      if (!WF.settings.get().sound) return;
      playFlip(1, false, level || WF.settings.get().flipVolume);
    },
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
