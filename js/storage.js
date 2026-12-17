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
