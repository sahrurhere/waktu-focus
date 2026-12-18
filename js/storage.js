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

  // ---------- Ekspor / impor ----------
  const APP_ID = 'waktu-fokus';
  // Hanya kunci ini yang diekspor/diimpor
  const DATA_KEYS = [
    'settings', 'tasks', 'sessions', 'labels', 'ui', 'taskFilter',
    'activeTimer', 'activeStopwatch', 'stopwatchTarget', 'timerLast', 'timerMode',
  ];
  const ARRAY_KEYS = ['tasks', 'sessions', 'labels'];

  function ownKeys() {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith(PREFIX)) keys.push(k);
    }
    return keys;
  }

  function exportAll() {
    const data = {};
    DATA_KEYS.forEach((key) => {
      const value = read(key, undefined);
      if (value !== undefined) data[key] = value;
    });
    return { app: APP_ID, version: 1, exportedAt: new Date().toISOString(), data };
  }

  /** Periksa isi file cadangan. Mengembalikan pesan kesalahan, atau null jika valid. */
  function validateBackup(obj) {
    if (!obj || typeof obj !== 'object' || obj.app !== APP_ID) {
      return 'File ini bukan cadangan Waktu Fokus.';
    }
    if (!obj.data || typeof obj.data !== 'object' || Array.isArray(obj.data)) {
      return 'Isi cadangan tidak lengkap.';
    }
    for (const key of ARRAY_KEYS) {
      if (key in obj.data && !Array.isArray(obj.data[key])) return `Data "${key}" rusak.`;
    }
    return null;
  }

  function clearAll() {
    try {
      ownKeys().forEach((k) => localStorage.removeItem(k));
    } catch (e) {
      /* abaikan */
    }
  }

  function importAll(obj) {
    const error = validateBackup(obj);
    if (error) throw new Error(error);
    clearAll();
    DATA_KEYS.forEach((key) => {
      if (key in obj.data) write(key, obj.data[key]);
    });
  }

  WF.storage = { read, write, remove, exportAll, validateBackup, importAll, clearAll };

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
    flipSound: false, // suara kertas tiap angka berganti (hanya di layar penuh)
    flipVolume: 'medium', // 'low' | 'medium' | 'high'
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

  // ---------- Sesi ----------
  // { id, type: 'timer' | 'stopwatch' | 'pomodoro', label, taskId, startedAt, endedAt, durationMs }
  const SESSION_KEEP_DAYS = 30;
  const MIN_SESSION_MS = 1000; // sesi di bawah 1 detik dianggap tidak sengaja
  const sessionListeners = [];

  function makeId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function readSessions() {
    const list = read('sessions', []);
    return Array.isArray(list) ? list : [];
  }

  function writeSessions(list) {
    write('sessions', list);
    sessionListeners.forEach((fn) => fn(list));
  }

  WF.sessions = {
    all: readSessions,
    /** Catat satu sesi. Mengembalikan id, atau null jika terlalu singkat. */
    record({ type, label = null, taskId = null, startedAt, endedAt, durationMs, complete = false }) {
      if (!(durationMs >= MIN_SESSION_MS)) return null;
      const session = {
        id: makeId(),
        type,
        label: label || null,
        taskId: taskId || null,
        startedAt,
        endedAt,
        durationMs: Math.round(durationMs),
        complete: !!complete, // selesai penuh (timer habis / fase fokus tuntas)
      };
      const list = readSessions();
      list.push(session);
      writeSessions(list);
      if (session.taskId) WF.taskStore.addTime(session.taskId, session.durationMs);
      return session.id;
    },
    update(id, patch) {
      const list = readSessions();
      const s = list.find((x) => x.id === id);
      if (!s) return;
      Object.assign(s, patch);
      writeSessions(list);
    },
    onChange(fn) {
      sessionListeners.push(fn);
    },
  };

  // Hapus otomatis sesi yang lebih tua dari 30 hari
  (function pruneSessions() {
    const limit = Date.now() - SESSION_KEEP_DAYS * 86400000;
    const list = readSessions();
    const kept = list.filter((s) => s.endedAt >= limit);
    if (kept.length !== list.length) write('sessions', kept);
  })();

  // ---------- Task ----------
  // { id, title, done, createdAt, completedAt, totalMs }
  // totalMs disimpan di task (bukan dihitung dari sesi) agar tidak hilang
  // saat sesi lama dihapus otomatis.
  const taskListeners = [];

  function readTasks() {
    const list = read('tasks', []);
    return Array.isArray(list) ? list : [];
  }

  function writeTasks(list) {
    write('tasks', list);
    taskListeners.forEach((fn) => fn(list));
  }

  WF.taskStore = {
    all: readTasks,
    get(id) {
      return readTasks().find((t) => t.id === id) || null;
    },
    add(title) {
      const task = {
        id: makeId(),
        title,
        done: false,
        createdAt: Date.now(),
        completedAt: null,
        totalMs: 0,
      };
      const list = readTasks();
      list.push(task);
      writeTasks(list);
      return task;
    },
    update(id, patch) {
      const list = readTasks();
      const task = list.find((t) => t.id === id);
      if (!task) return;
      Object.assign(task, patch);
      writeTasks(list);
    },
    /** Hapus task; mengembalikan data untuk "Urungkan". */
    remove(id) {
      const list = readTasks();
      const index = list.findIndex((t) => t.id === id);
      if (index < 0) return null;
      const [task] = list.splice(index, 1);
      writeTasks(list);
      return { task, index };
    },
    restore({ task, index }) {
      const list = readTasks();
      list.splice(Math.min(index, list.length), 0, task);
      writeTasks(list);
    },
    addTime(id, ms) {
      const list = readTasks();
      const task = list.find((t) => t.id === id);
      if (!task) return;
      task.totalMs = (task.totalMs || 0) + Math.round(ms);
      writeTasks(list);
    },
    onChange(fn) {
      taskListeners.push(fn);
    },
  };

  // ---------- Label (pilihan cepat) ----------
  const DEFAULT_LABELS = ['Belajar', 'Kerja', 'Olahraga', 'Baca', 'Istirahat'];

  WF.labels = {
    NONE: 'Tanpa label',
    all() {
      const list = read('labels', null);
      return Array.isArray(list) ? list : DEFAULT_LABELS.slice();
    },
    /** Rapikan teks label: hapus spasi berlebih, maksimal 40 karakter. */
    clean(text) {
      return String(text || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    },
    /** Simpan label manual agar muncul sebagai pilihan cepat berikutnya. */
    add(text) {
      const label = WF.labels.clean(text);
      if (!label) return null;
      const list = WF.labels.all();
      const existing = list.find((l) => l.toLowerCase() === label.toLowerCase());
      if (existing) return existing;
      list.push(label);
      write('labels', list);
      return label;
    },
    /** Hapus dari pilihan cepat (sesi yang sudah memakai label ini tidak berubah). */
    remove(label) {
      write('labels', WF.labels.all().filter((l) => l !== label));
    },
    resetDefaults() {
      remove('labels');
    },
    isDefault(label) {
      return DEFAULT_LABELS.includes(label);
    },
  };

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
