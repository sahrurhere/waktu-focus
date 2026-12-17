// Statistik & riwayat sesi
// Tahap 5: daftar sesi hari ini (sementara). Grafik 7 hari dibuat di Tahap 7.
(function () {
  'use strict';
  const WF = window.WF;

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

  function startOfDay(ts) {
    const d = new Date(ts);
    d.setHours(0, 0, 0, 0);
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

  function render() {
    const today = startOfDay(Date.now());
    const sessions = WF.sessions
      .all()
      .filter((s) => s.startedAt >= today)
      .sort((a, b) => b.startedAt - a.startedAt);

    els.empty.hidden = sessions.length > 0;
    els.list.textContent = '';
    sessions.forEach((s) => {
      const li = document.createElement('li');
      li.className = 'session-item';

      const time = document.createElement('span');
      time.className = 'session-time';
      time.textContent = formatHour(s.startedAt);

      const main = document.createElement('span');
      main.className = 'session-main';
      const label = document.createElement('span');
      label.className = 'session-label' + (s.label ? '' : ' is-empty');
      label.textContent = s.label || WF.labels.NONE;
      const type = document.createElement('span');
      type.className = 'session-type';
      type.textContent = TYPE_NAMES[s.type] || s.type;
      main.append(label, type);

      const dur = document.createElement('span');
      dur.className = 'session-dur';
      dur.textContent = WF.formatDuration(s.durationMs);

      li.append(time, main, dur);
      els.list.appendChild(li);
    });
  }

  WF.stats = {
    init() {
      els = {
        list: document.getElementById('session-list'),
        empty: document.getElementById('session-empty'),
      };
      WF.sessions.onChange(render);
      WF.settings.onChange(render);
      render();
    },
  };
})();
