// Jam digital (flip clock) & tanggal dalam Bahasa Indonesia
(function () {
  'use strict';
  const WF = (window.WF = window.WF || {});

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // ---------- Kartu flip (dipakai ulang oleh timer/stopwatch nanti) ----------
  function createCard() {
    const el = document.createElement('div');
    el.className = 'flip-card';
    el.innerHTML =
      '<div class="flip-half flip-top"><span></span></div>' +
      '<div class="flip-half flip-bottom"><span></span></div>' +
      '<div class="flip-half flip-top flip-flap flap-top"><span></span></div>' +
      '<div class="flip-half flip-bottom flip-flap flap-bottom"><span></span></div>';
    const [top, bottom, flapTop, flapBottom] = el.querySelectorAll('span');
    let value = null;

    function set(next, animate) {
      if (next === value) return false;
      const prev = value;
      value = next;
      if (!animate || prev === null) {
        top.textContent = bottom.textContent = next;
        el.classList.remove('is-flipping');
        return true;
      }
      // Setengah atas langsung menampilkan angka baru (tertutup lembar yang jatuh),
      // setengah bawah masih angka lama sampai lembar bawah menutupnya.
      top.textContent = next;
      bottom.textContent = prev;
      flapTop.textContent = prev;
      flapBottom.textContent = next;
      el.classList.remove('is-flipping');
      void el.offsetWidth; // mulai ulang animasi
      el.classList.add('is-flipping');
      return true;
    }

    el.addEventListener('animationend', (e) => {
      if (e.target.classList.contains('flap-bottom')) {
        bottom.textContent = value;
        el.classList.remove('is-flipping');
      }
    });

    return { el, set };
  }

  /**
   * Membuat tampilan flip di dalam `container`.
   * @param {HTMLElement} container
   * @param {number[]} groups jumlah digit per kelompok, misal [2, 2, 2] untuk jj:mm:dd
   */
  WF.FlipDisplay = function (container, groups) {
    container.textContent = '';
    const cards = [];
    groups.forEach((count, i) => {
      if (i > 0) {
        const sep = document.createElement('span');
        sep.className = 'flip-sep';
        container.appendChild(sep);
      }
      const group = document.createElement('div');
      group.className = 'flip-group';
      for (let k = 0; k < count; k++) {
        const card = createCard();
        cards.push(card);
        group.appendChild(card.el);
      }
      container.appendChild(group);
    });

    return {
      /** Mengembalikan jumlah kartu yang angkanya berganti. */
      set(digits, animate = true) {
        const canAnimate = animate && !reduceMotion.matches && !document.hidden;
        let changed = 0;
        cards.forEach((card, i) => {
          if (card.set(digits[i] || '0', canAnimate)) changed++;
        });
        return changed;
      },
      reducedMotion: () => reduceMotion.matches,
    };
  };

  // ---------- Jam ----------
  const dateFormat = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const pad = (n) => String(n).padStart(2, '0');

  let display, dateEl, ampmEl, srEl, formatBtn, timeoutId;
  let lastDateText = '';

  function render(animate) {
    const now = new Date();
    const is24 = WF.settings.get().format24h;
    let h = now.getHours();
    let ampm = '';
    if (!is24) {
      ampm = h < 12 ? 'AM' : 'PM';
      h = h % 12 || 12;
    }
    const hh = pad(h);
    const mm = pad(now.getMinutes());
    const ss = pad(now.getSeconds());

    display.set(hh + mm + ss, animate);
    ampmEl.textContent = ampm;
    ampmEl.hidden = is24;
    srEl.textContent = `${hh}:${mm}:${ss}${ampm ? ' ' + ampm : ''}`;

    const dateText = dateFormat.format(now);
    if (dateText !== lastDateText) {
      dateEl.textContent = dateText;
      dateEl.dateTime = now.toISOString().slice(0, 10);
      lastDateText = dateText;
    }
  }

  function tick() {
    render(true);
    schedule();
  }

  // Selaraskan ke pergantian detik agar tidak "melompat"
  function schedule() {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(tick, 1000 - (Date.now() % 1000) + 10);
  }

  function updateFormatButton() {
    const is24 = WF.settings.get().format24h;
    formatBtn.textContent = is24 ? '24 jam' : '12 jam';
    formatBtn.setAttribute('aria-label', `Format jam: ${is24 ? '24' : '12'} jam. Klik untuk mengganti.`);
  }

  WF.clock = {
    init() {
      display = WF.FlipDisplay(document.getElementById('flip-clock'), [2, 2, 2]);
      dateEl = document.getElementById('clock-date');
      ampmEl = document.getElementById('clock-ampm');
      srEl = document.getElementById('clock-sr');
      formatBtn = document.getElementById('format-toggle');

      formatBtn.addEventListener('click', () => {
        WF.settings.update({ format24h: !WF.settings.get().format24h });
      });
      WF.settings.onChange(() => {
        updateFormatButton();
        render(false);
      });
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
          render(false);
          schedule();
        }
      });

      updateFormatButton();
      render(false);
      schedule();
    },
  };
})();
