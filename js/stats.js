// Statistik 7 hari terakhir & riwayat sesi
// Grafik dibuat dengan HTML/CSS biasa, tanpa library.
(function () {
  'use strict';
  const WF = window.WF;

  const DAYS = 7;
  const DAY_MS = 86400000;
  const TYPE_NAMES = { timer: 'Timer', stopwatch: 'Stopwatch', pomodoro: 'Pomodoro' };

  /** Format durasi ringkas: "1j 20m", "25m", "45 dtk". */
  WF.formatDuration = function (ms) {
    const totalSec = Math.round(ms / 1000);
    if (totalSec < 60) return `${totalSec} dtk`;
    const totalMin = Math.round(totalSec / 60);
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    if (h === 0) return `${m}m`;
    return m ? `${h}j ${m}m` : `${h}j`;
  };

  const fmtWeekday = new Intl.DateTimeFormat('id-ID', { weekday: 'short' });
  const fmtLong = new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long' });

  function startOfDay(ts) {
    const d = new Date(ts);
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }

  /** Awal hari ke-i dari 7 hari terakhir (0 = 6 hari lalu, 6 = hari ini). Aman untuk pergantian jam musim. */
  function dayStartAt(i) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - (DAYS - 1 - i));
    return d.getTime();
  }

  function formatHour(ts) {
    return new Intl.DateTimeFormat('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: !WF.settings.get().format24h,
    }).format(ts);
  }

  let els;
  let selectedDay = DAYS - 1; // indeks hari untuk riwayat (6 = hari ini)
  let editingId = null;
  let renderedDay = startOfDay(Date.now());

  // ---------- Data ----------
  function collect() {
    const days = [];
    for (let i = 0; i < DAYS; i++) {
      const start = dayStartAt(i);
      const end = i === DAYS - 1 ? start + DAY_MS * 2 : dayStartAt(i + 1);
      days.push({ start, end, total: 0, sessions: [] });
    }
    const first = days[0].start;
    const all = WF.sessions.all().filter((s) => s.startedAt >= first);
    all.forEach((s) => {
      const day = days.find((d) => s.startedAt >= d.start && s.startedAt < d.end);
      if (!day) return;
      day.total += s.durationMs;
      day.sessions.push(s);
    });
    return { days, sessions: all };
  }

  // ---------- Ringkasan hari ini ----------
  function renderToday(today) {
    els.focus.textContent = today.total ? WF.formatDuration(today.total) : '0m';
    const doneToday = WF.taskStore
      .all()
      .filter((t) => t.done && t.completedAt >= today.start && t.completedAt < today.end).length;
    els.tasksDone.textContent = doneToday;
    els.pomo.textContent = today.sessions.filter((s) => s.type === 'pomodoro' && s.complete).length;
  }

  // ---------- Grafik batang 7 hari ----------
  function renderChart(days) {
    const max = Math.max(...days.map((d) => d.total));
    const weekTotal = days.reduce((sum, d) => sum + d.total, 0);
    els.weekTotal.textContent = weekTotal ? `Total ${WF.formatDuration(weekTotal)}` : '';
    els.chartEmpty.hidden = weekTotal > 0;

    // Indeks batang yang diberi label nilai: hari ini & nilai tertinggi
    const maxIndex = max > 0 ? days.findIndex((d) => d.total === max) : -1;

    els.chart.textContent = '';
    els.tableBody.textContent = '';
    days.forEach((d, i) => {
      const isToday = i === DAYS - 1;
      const col = document.createElement('button');
      col.type = 'button';
      col.className = 'wc-col';
      col.dataset.index = i;
      if (isToday) col.classList.add('is-today');
      if (i === selectedDay) col.classList.add('is-selected');
      col.setAttribute('aria-pressed', String(i === selectedDay));
      const longName = fmtLong.format(d.start);
      const value = d.total ? WF.formatDuration(d.total) : 'belum ada';
      col.setAttribute('aria-label', `${longName}: ${value}. Tampilkan riwayat hari ini.`);
      col.dataset.tip = `${d.total ? WF.formatDuration(d.total) : '0m'}|${isToday ? 'Hari ini' : longName}`;

      const plot = document.createElement('span');
      plot.className = 'wc-plot';
      const bar = document.createElement('span');
      bar.className = 'wc-bar';
      // Ruang 18% di atas untuk label nilai
      bar.style.height = max > 0 ? `${(d.total / max) * 82}%` : '0';
      if (d.total > 0 && (isToday || i === maxIndex)) {
        const label = document.createElement('span');
        label.className = 'wc-value';
        label.textContent = WF.formatDuration(d.total);
        plot.appendChild(label);
      }
      plot.appendChild(bar);

      const dayName = document.createElement('span');
      dayName.className = 'wc-day';
      dayName.textContent = isToday ? 'Hari ini' : fmtWeekday.format(d.start);
      const date = document.createElement('span');
      date.className = 'wc-date';
      date.textContent = new Date(d.start).getDate();

      col.append(plot, dayName, date);
      els.chart.appendChild(col);

      // Tampilan tabel
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.scope = 'row';
      th.textContent = fmtLong.format(d.start);
      const td = document.createElement('td');
      td.textContent = d.total ? WF.formatDuration(d.total) : '–';
      const tdCount = document.createElement('td');
      tdCount.textContent = d.sessions.length;
      tr.append(th, td, tdCount);
      els.tableBody.appendChild(tr);
    });
  }

  function showTip(col) {
    const [value, name] = col.dataset.tip.split('|');
    els.tipValue.textContent = value;
    els.tipName.textContent = name;
    els.tip.hidden = false;
    const card = els.chart.getBoundingClientRect();
    const c = col.getBoundingClientRect();
    const plot = col.querySelector('.wc-plot').getBoundingClientRect();
    const barTop = col.querySelector('.wc-bar').getBoundingClientRect().top;
    const x = c.left - card.left + c.width / 2;
    const y = Math.min(barTop, plot.bottom - 2) - card.top;
    els.tip.style.left = `${x}px`;
    els.tip.style.top = `${y}px`;
  }

  function hideTip() {
    els.tip.hidden = true;
  }

  // ---------- Rincian per label ----------
  function renderLabels(sessions) {
    const totals = new Map();
    sessions.forEach((s) => {
      const key = s.label || null;
      totals.set(key, (totals.get(key) || 0) + s.durationMs);
    });
    const rows = Array.from(totals.entries()).sort((a, b) => b[1] - a[1]);
    const max = rows.length ? rows[0][1] : 0;

    els.labelList.textContent = '';
    els.labelEmpty.hidden = rows.length > 0;
    rows.forEach(([label, ms]) => {
      const li = document.createElement('li');
      li.className = 'lb-row' + (label ? '' : ' is-none');
      const name = document.createElement('span');
      name.className = 'lb-name';
      name.textContent = label || WF.labels.NONE;
      name.title = label || WF.labels.NONE;
      const track = document.createElement('span');
      track.className = 'lb-track';
      const bar = document.createElement('span');
      bar.className = 'lb-bar';
      bar.style.width = `${Math.max(2, (ms / max) * 100)}%`;
      track.appendChild(bar);
      const value = document.createElement('span');
      value.className = 'lb-value';
      value.textContent = WF.formatDuration(ms);
      li.append(name, track, value);
      els.labelList.appendChild(li);
    });
  }

  // ---------- Riwayat sesi ----------
  function renderHistory(days) {
    const day = days[selectedDay];
    els.dayName.textContent = selectedDay === DAYS - 1 ? 'Hari ini' : fmtLong.format(day.start);
    els.dayPrev.disabled = selectedDay === 0;
    els.dayNext.disabled = selectedDay === DAYS - 1;

    const list = day.sessions.slice().sort((a, b) => b.startedAt - a.startedAt);
    els.empty.hidden = list.length > 0;
    els.list.textContent = '';
    list.forEach((s) => els.list.appendChild(buildSession(s)));

    if (editingId) {
      const input = els.list.querySelector('.session-edit input');
      if (input) input.focus();
    }
  }

  function buildSession(s) {
    const li = document.createElement('li');
    li.className = 'session-item';
    li.dataset.id = s.id;

    const time = document.createElement('span');
    time.className = 'session-time';
    time.textContent = formatHour(s.startedAt);
    time.title = `${formatHour(s.startedAt)}–${formatHour(s.endedAt)}`;

    const main = document.createElement('span');
    main.className = 'session-main';

    if (editingId === s.id) {
      const form = document.createElement('form');
      form.className = 'session-edit';
      const input = document.createElement('input');
      input.type = 'text';
      input.maxLength = 40;
      input.value = s.label || '';
      input.placeholder = WF.labels.NONE;
      input.setAttribute('list', 'label-options');
      input.setAttribute('aria-label', 'Label sesi');
      const save = document.createElement('button');
      save.type = 'submit';
      save.className = 'label-save';
      save.textContent = 'Simpan';
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'label-skip session-cancel';
      cancel.textContent = 'Batal';
      form.append(input, save, cancel);
      main.appendChild(form);
    } else {
      const label = document.createElement('span');
      label.className = 'session-label' + (s.label ? '' : ' is-empty');
      label.textContent = s.label || WF.labels.NONE;
      const type = document.createElement('span');
      type.className = 'session-type';
      let typeText = TYPE_NAMES[s.type] || s.type;
      if (s.taskId) typeText += ' · dari task';
      if (s.type === 'pomodoro' && !s.complete) typeText += ' · tidak penuh';
      type.textContent = typeText;
      main.append(label, type);
    }

    const dur = document.createElement('span');
    dur.className = 'session-dur';
    dur.textContent = WF.formatDuration(s.durationMs);

    li.append(time, main, dur);

    if (editingId !== s.id) {
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'task-btn session-edit-btn';
      edit.innerHTML =
        '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/></svg>';
      edit.setAttribute('aria-label', `Ubah label sesi pukul ${formatHour(s.startedAt)}`);
      edit.title = 'Ubah label';
      li.appendChild(edit);
    }
    return li;
  }

  function fillLabelOptions() {
    els.options.textContent = '';
    WF.labels.all().forEach((l) => {
      const opt = document.createElement('option');
      opt.value = l;
      els.options.appendChild(opt);
    });
  }

  // ---------- Render ----------
  function render() {
    renderedDay = startOfDay(Date.now());
    const { days, sessions } = collect();
    renderToday(days[DAYS - 1]);
    renderChart(days);
    renderLabels(sessions);
    renderHistory(days);
  }

  function selectDay(i) {
    selectedDay = Math.min(Math.max(i, 0), DAYS - 1);
    editingId = null;
    render();
  }

  // ---------- Event ----------
  function onListClick(e) {
    const li = e.target.closest('.session-item');
    if (!li) return;
    if (e.target.closest('.session-edit-btn')) {
      editingId = li.dataset.id;
      fillLabelOptions();
      render();
    } else if (e.target.closest('.session-cancel')) {
      editingId = null;
      render();
    }
  }

  function onListSubmit(e) {
    e.preventDefault();
    const li = e.target.closest('.session-item');
    const input = e.target.querySelector('input');
    const text = WF.labels.clean(input.value);
    // Label manual baru ikut disimpan sebagai pilihan cepat
    const label = text ? WF.labels.add(text) : null;
    editingId = null;
    WF.sessions.update(li.dataset.id, { label }); // memicu render
  }

  function onListKey(e) {
    if (e.key === 'Escape' && editingId) {
      editingId = null;
      render();
    }
  }

  WF.stats = {
    init() {
      els = {
        focus: document.getElementById('stat-focus'),
        tasksDone: document.getElementById('stat-tasks'),
        pomo: document.getElementById('stat-pomo'),
        chart: document.getElementById('week-chart'),
        chartEmpty: document.getElementById('week-empty'),
        weekTotal: document.getElementById('week-total'),
        tableBody: document.querySelector('#week-table tbody'),
        tip: document.getElementById('chart-tip'),
        tipValue: document.querySelector('#chart-tip strong'),
        tipName: document.querySelector('#chart-tip span'),
        labelList: document.getElementById('label-bars'),
        labelEmpty: document.getElementById('label-empty'),
        list: document.getElementById('session-list'),
        empty: document.getElementById('session-empty'),
        dayName: document.getElementById('day-name'),
        dayPrev: document.getElementById('day-prev'),
        dayNext: document.getElementById('day-next'),
        options: document.getElementById('label-options'),
      };

      els.chart.addEventListener('click', (e) => {
        const col = e.target.closest('.wc-col');
        if (col) selectDay(Number(col.dataset.index));
      });
      els.chart.addEventListener('pointerover', (e) => {
        const col = e.target.closest('.wc-col');
        if (col) showTip(col);
      });
      els.chart.addEventListener('pointerleave', hideTip);
      els.chart.addEventListener('focusin', (e) => {
        const col = e.target.closest('.wc-col');
        if (col) showTip(col);
      });
      els.chart.addEventListener('focusout', hideTip);

      els.dayPrev.addEventListener('click', () => selectDay(selectedDay - 1));
      els.dayNext.addEventListener('click', () => selectDay(selectedDay + 1));
      els.list.addEventListener('click', onListClick);
      els.list.addEventListener('submit', onListSubmit);
      els.list.addEventListener('keydown', onListKey);

      WF.sessions.onChange(render);
      WF.taskStore.onChange(render);
      WF.settings.onChange(render);

      // Ganti hari (lewat tengah malam): geser jendela 7 hari
      const checkDay = () => {
        if (startOfDay(Date.now()) !== renderedDay) {
          selectedDay = DAYS - 1;
          render();
        }
      };
      setInterval(checkDay, 60000);
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) checkDay();
      });

      fillLabelOptions();
      render();
    },
  };
})();
