// Daftar task & hubungan ke timer / stopwatch / Pomodoro
(function () {
  'use strict';
  const WF = window.WF;

  const FILTER_KEY = 'taskFilter';
  const FILTERS = ['all', 'todo', 'done'];

  let filter = FILTERS.includes(WF.storage.read(FILTER_KEY, 'all')) ? WF.storage.read(FILTER_KEY, 'all') : 'all';
  let els;
  let menuFor = null; // id task yang menu ▶-nya sedang terbuka
  let editing = null; // id task yang sedang diedit
  let lastRemoved = null;
  let toastTimer;

  const ICONS = {
    play: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10-6.5z"/></svg>',
    edit: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>',
    del: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/></svg>',
  };

  // ---------- Keadaan alat ----------
  /** Task mana yang sedang diukur waktunya, oleh alat apa. */
  function activeLinks() {
    const links = {};
    const add = (id, text) => {
      if (!id) return;
      (links[id] = links[id] || []).push(text);
    };
    const t = WF.timer.info();
    if (t.taskId && (t.status === 'running' || t.status === 'paused')) {
      const name = t.type === 'pomodoro' ? 'Pomodoro' : 'Timer';
      add(t.taskId, t.status === 'running' ? `${name} berjalan` : `${name} dijeda`);
    }
    const s = WF.stopwatch.info();
    if (s.taskId) {
      add(s.taskId, s.status === 'running' ? 'Stopwatch berjalan' : 'Stopwatch dijeda');
    }
    return links;
  }

  function formatClock(ms) {
    const total = Math.round(ms / 1000);
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  }

  // ---------- Aksi ----------
  function addTask(e) {
    e.preventDefault();
    const title = els.input.value.replace(/\s+/g, ' ').trim().slice(0, 120);
    if (!title) {
      els.input.focus();
      return;
    }
    WF.taskStore.add(title);
    els.input.value = '';
    if (filter === 'done') setFilter('all');
  }

  function toggleDone(id, done) {
    WF.taskStore.update(id, { done, completedAt: done ? Date.now() : null });
  }

  function removeTask(id) {
    const task = WF.taskStore.get(id);
    if (!task) return;
    lastRemoved = WF.taskStore.remove(id);
    if (menuFor === id) menuFor = null;
    showToast(`"${task.title}" dihapus`);
  }

  function saveEdit(id, value) {
    editing = null;
    const title = value.replace(/\s+/g, ' ').trim().slice(0, 120);
    if (title) WF.taskStore.update(id, { title });
    else render();
  }

  function startTool(id, tool) {
    const task = WF.taskStore.get(id);
    if (!task) return;
    const ok =
      tool === 'stopwatch'
        ? WF.stopwatch.startWithTask(task)
        : WF.timer.startWithTask(task, tool === 'pomodoro');
    menuFor = null;
    render();
    if (ok) WF.navigate(tool === 'stopwatch' ? 'stopwatch' : 'timer');
  }

  function setFilter(next) {
    filter = next;
    WF.storage.write(FILTER_KEY, filter);
    render();
  }

  // ---------- Toast "Urungkan" ----------
  function showToast(message) {
    els.toastText.textContent = message;
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 6000);
  }

  function hideToast() {
    els.toast.hidden = true;
    lastRemoved = null;
  }

  // ---------- Tampilan ----------
  function sortTasks(list) {
    const todo = list.filter((t) => !t.done).sort((a, b) => a.createdAt - b.createdAt);
    const done = list.filter((t) => t.done).sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
    if (filter === 'todo') return todo;
    if (filter === 'done') return done;
    return todo.concat(done);
  }

  function buildItem(task, links) {
    const li = document.createElement('li');
    li.className = 'task-item';
    li.dataset.id = task.id;
    if (task.done) li.classList.add('is-done');
    const active = links[task.id];
    if (active) li.classList.add('is-active');

    const row = document.createElement('div');
    row.className = 'task-row';

    const check = document.createElement('input');
    check.type = 'checkbox';
    check.className = 'task-check';
    check.checked = task.done;
    check.setAttribute('aria-label', `Tandai selesai: ${task.title}`);

    const body = document.createElement('div');
    body.className = 'task-body';

    if (editing === task.id) {
      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'task-edit-input';
      input.value = task.title;
      input.maxLength = 120;
      input.setAttribute('aria-label', 'Ubah nama task');
      body.appendChild(input);
    } else {
      const title = document.createElement('span');
      title.className = 'task-title';
      title.textContent = task.title;
      body.appendChild(title);
    }

    const meta = document.createElement('span');
    meta.className = 'task-meta';
    if (task.totalMs > 0) {
      const time = document.createElement('span');
      time.className = 'task-time';
      time.textContent = WF.formatDuration(task.totalMs);
      meta.appendChild(time);
    }
    if (active) {
      const badge = document.createElement('span');
      badge.className = 'task-badge';
      badge.textContent = active.join(' · ');
      meta.appendChild(badge);
    }
    if (meta.childNodes.length) body.appendChild(meta);

    row.append(check, body);

    if (!task.done) {
      const play = document.createElement('button');
      play.type = 'button';
      play.className = 'task-btn task-play';
      play.innerHTML = ICONS.play;
      play.setAttribute('aria-label', `Ukur waktu: ${task.title}`);
      play.setAttribute('aria-expanded', String(menuFor === task.id));
      play.title = 'Ukur waktu';
      row.appendChild(play);
    }

    li.appendChild(row);

    if (menuFor === task.id) li.appendChild(buildMenu(task));
    return li;
  }

  /** Menu task: pilihan alat (untuk task yang belum selesai) + Ubah / Hapus. */
  function buildMenu(task) {
    const menu = document.createElement('div');
    menu.className = 'task-menu';
    if (!task.done) appendTools(menu);

    const actions = document.createElement('div');
    actions.className = 'task-actions';
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'task-action task-edit';
    edit.innerHTML = ICONS.edit + '<span>Ubah</span>';
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'task-action task-del';
    del.innerHTML = ICONS.del + '<span>Hapus</span>';
    actions.append(edit, del);
    menu.appendChild(actions);
    return menu;
  }

  function appendTools(menu) {
    const t = WF.timer.info();
    const s = WF.stopwatch.info();
    const timerBusy = t.status === 'running' || t.status === 'paused';
    const swBusy = s.status !== 'idle';
    const p = WF.settings.get().pomodoro;

    const label = document.createElement('span');
    label.className = 'task-menu-label';
    label.textContent = 'Ukur dengan:';
    menu.appendChild(label);

    [
      { tool: 'stopwatch', text: 'Stopwatch', busy: swBusy },
      { tool: 'timer', text: `Timer ${formatClock(t.durationMs)}`, busy: timerBusy },
      { tool: 'pomodoro', text: `Pomodoro ${p.focus}m`, busy: timerBusy },
    ].forEach(({ tool, text, busy }) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip task-tool';
      btn.dataset.tool = tool;
      btn.textContent = text;
      btn.disabled = busy;
      if (busy) btn.title = 'Sedang dipakai — selesaikan atau reset dulu';
      menu.appendChild(btn);
    });
    if (timerBusy || swBusy) {
      const note = document.createElement('small');
      note.className = 'task-menu-note';
      note.textContent = 'Alat yang sedang dipakai tidak bisa dipilih.';
      menu.appendChild(note);
    }
  }

  function render() {
    const all = WF.taskStore.all();
    const links = activeLinks();
    const list = sortTasks(all);
    const counts = {
      all: all.length,
      todo: all.filter((t) => !t.done).length,
      done: all.filter((t) => t.done).length,
    };

    els.filters.forEach((btn) => {
      const f = btn.dataset.filter;
      btn.setAttribute('aria-pressed', String(f === filter));
      btn.querySelector('.count').textContent = counts[f];
    });

    els.list.textContent = '';
    list.forEach((task) => els.list.appendChild(buildItem(task, links)));

    els.empty.hidden = list.length > 0;
    els.empty.textContent =
      all.length === 0
        ? 'Belum ada task. Tambahkan di atas.'
        : filter === 'done'
          ? 'Belum ada task yang selesai.'
          : 'Semua task sudah selesai. 🎉';

    // Fokuskan kolom edit
    if (editing) {
      const input = els.list.querySelector('.task-edit-input');
      if (input) {
        input.focus();
        input.select();
      }
    }

    // Tab Task di HP: tandai jika ada task aktif
    const tab = document.querySelector('.tab[data-view="tasks"]');
    if (tab) tab.classList.toggle('is-running', Object.keys(links).length > 0);
  }

  // ---------- Event ----------
  function onListClick(e) {
    const li = e.target.closest('.task-item');
    if (!li) return;
    const id = li.dataset.id;

    if (e.target.closest('.task-play')) {
      menuFor = menuFor === id ? null : id;
      render();
    } else if (e.target.closest('.task-edit')) {
      editing = id;
      menuFor = null;
      render();
    } else if (e.target.closest('.task-del')) {
      removeTask(id);
    } else if (e.target.closest('.task-tool')) {
      startTool(id, e.target.closest('.task-tool').dataset.tool);
    } else if (e.target.closest('.task-title')) {
      // Ketuk judul = buka/tutup menu task
      menuFor = menuFor === id ? null : id;
      render();
    }
  }

  function onListChange(e) {
    if (e.target.classList.contains('task-check')) {
      toggleDone(e.target.closest('.task-item').dataset.id, e.target.checked);
    }
  }

  function onListKey(e) {
    if (!e.target.classList.contains('task-edit-input')) return;
    const id = e.target.closest('.task-item').dataset.id;
    if (e.key === 'Enter') {
      e.preventDefault();
      saveEdit(id, e.target.value);
    } else if (e.key === 'Escape') {
      editing = null;
      render();
    }
  }

  function onListBlur(e) {
    if (!e.target.classList.contains('task-edit-input') || editing === null) return;
    saveEdit(e.target.closest('.task-item').dataset.id, e.target.value);
  }

  WF.tasks = {
    init() {
      els = {
        form: document.getElementById('task-form'),
        input: document.getElementById('task-input'),
        list: document.getElementById('task-list'),
        empty: document.getElementById('task-empty'),
        filters: Array.from(document.querySelectorAll('.task-filter')),
        toast: document.getElementById('toast'),
        toastText: document.getElementById('toast-text'),
        toastUndo: document.getElementById('toast-undo'),
      };

      els.form.addEventListener('submit', addTask);
      els.filters.forEach((btn) => btn.addEventListener('click', () => setFilter(btn.dataset.filter)));
      els.list.addEventListener('click', onListClick);
      els.list.addEventListener('change', onListChange);
      els.list.addEventListener('keydown', onListKey);
      els.list.addEventListener('focusout', onListBlur);
      els.toastUndo.addEventListener('click', () => {
        if (lastRemoved) WF.taskStore.restore(lastRemoved);
        hideToast();
      });

      WF.taskStore.onChange(render);
      WF.settings.onChange(render);
      document.addEventListener('wf:tools', render);
      render();
    },
  };
})();
