// Penyimpanan data di localStorage
// Semua kunci diberi awalan "wf:" agar tidak bentrok dengan situs lain di domain yang sama.
(function () {
  'use strict';
  const WF = (window.WF = window.WF || {});
  const PREFIX = 'wf:';

  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) {
      console.warn('Gagal membaca data:', key, e);
      return fallback;
    }
  }

  function write(key, value) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
      return true;
    } catch (e) {
      console.warn('Gagal menyimpan data:', key, e);
      return false;
    }
  }

  function remove(key) {
    try {
      localStorage.removeItem(PREFIX + key);
    } catch (e) {
      /* abaikan */
    }
  }

  WF.storage = { read, write, remove };

  // ---------- Judul tab browser ----------
  // Timer & stopwatch bisa berjalan bersamaan; yang ditampilkan di judul
  // mengikuti urutan prioritas di bawah.
  const BASE_TITLE = document.title;
  const TITLE_PRIORITY = ['timer', 'stopwatch'];
  const titles = {};

  WF.title = {
    set(source, text) {
      titles[source] = text || null;
      const active = TITLE_PRIORITY.map((s) => titles[s]).find(Boolean);
      const next = active ? `${active} — ${BASE_TITLE}` : BASE_TITLE;
      if (document.title !== next) document.title = next;
    },
  };

  // ---------- Pengaturan ----------
  const DEFAULT_SETTINGS = {
    format24h: true,
    theme: 'system', // 'system' | 'light' | 'dark'
    sound: true,
    pomodoro: { focus: 25, shortBreak: 5, longBreak: 15, rounds: 4 },
  };

  function isPlainObject(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v);
  }

  function merge(base, patch) {
    const out = { ...base };
    if (!isPlainObject(patch)) return out;
    for (const key of Object.keys(patch)) {
      out[key] = isPlainObject(base[key]) && isPlainObject(patch[key])
        ? merge(base[key], patch[key])
        : patch[key];
    }
    return out;
  }

  let settings = merge(DEFAULT_SETTINGS, read('settings', {}));
  const listeners = [];

  WF.settings = {
    defaults: DEFAULT_SETTINGS,
    get() {
      return settings;
    },
    update(patch) {
      settings = merge(settings, patch);
      write('settings', settings);
      listeners.forEach((fn) => fn(settings));
    },
    onChange(fn) {
      listeners.push(fn);
    },
  };
})();
