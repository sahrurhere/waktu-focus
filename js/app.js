// Inisialisasi aplikasi, tema, & navigasi tab
(function () {
  'use strict';
  const WF = window.WF;
  const root = document.documentElement;
  const body = document.body;

  const darkMq = window.matchMedia('(prefers-color-scheme: dark)');
  const desktopMq = window.matchMedia('(min-width: 900px)');

  // ---------- Tema ----------
  const THEMES = ['system', 'light', 'dark'];
  const THEME_NAMES = { system: 'Ikuti sistem', light: 'Terang', dark: 'Gelap' };
  const themeBtn = document.getElementById('theme-toggle');
  const themeMeta = document.querySelector('meta[name="theme-color"]');

  function applyTheme() {
    const pref = WF.settings.get().theme;
    const resolved = pref === 'system' ? (darkMq.matches ? 'dark' : 'light') : pref;
    root.dataset.theme = resolved;
    themeBtn.dataset.mode = pref;
    const label = `Tema: ${THEME_NAMES[pref]}. Klik untuk mengganti.`;
    themeBtn.setAttribute('aria-label', label);
    themeBtn.title = label;
    if (themeMeta) {
      themeMeta.content = getComputedStyle(root).getPropertyValue('--bg').trim();
    }
  }

  themeBtn.addEventListener('click', () => {
    const current = WF.settings.get().theme;
    const next = THEMES[(THEMES.indexOf(current) + 1) % THEMES.length];
    WF.settings.update({ theme: next });
  });
  darkMq.addEventListener('change', applyTheme);
  WF.settings.onChange(applyTheme);

  // ---------- Suara ----------
  const soundBtn = document.getElementById('sound-toggle');

  function renderSoundButton() {
    const on = WF.settings.get().sound;
    soundBtn.setAttribute('aria-pressed', String(on));
    const label = on ? 'Suara: nyala. Klik untuk mematikan.' : 'Suara: mati. Klik untuk menyalakan.';
    soundBtn.setAttribute('aria-label', label);
    soundBtn.title = label;
  }

  soundBtn.addEventListener('click', () => {
    const on = !WF.settings.get().sound;
    WF.settings.update({ sound: on });
    if (on) {
      WF.sound.unlock();
      WF.sound.play('test');
    }
  });
  WF.settings.onChange(renderSoundButton);

  // ---------- Navigasi ----------
  // data-view: tampilan aktif di HP (jam, timer, stopwatch, tasks, stats)
  // data-tool: alat aktif di desktop (timer, stopwatch, stats); jam & task selalu tampil
  const VIEWS = ['jam', 'timer', 'stopwatch', 'tasks', 'stats'];
  const TOOLS = ['timer', 'stopwatch', 'stats'];
  const tabs = Array.from(document.querySelectorAll('.tab'));

  function updateTabs() {
    const active = desktopMq.matches ? body.dataset.tool : body.dataset.view;
    tabs.forEach((tab) => {
      const on = tab.dataset.view === active;
      tab.classList.toggle('is-active', on);
      if (on) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    });
  }

  function setView(view) {
    if (!VIEWS.includes(view)) return;
    body.dataset.view = view;
    if (TOOLS.includes(view)) body.dataset.tool = view;
    WF.storage.write('ui', { view: body.dataset.view, tool: body.dataset.tool });
    updateTabs();
  }

  tabs.forEach((tab) => tab.addEventListener('click', () => setView(tab.dataset.view)));
  WF.navigate = setView;
  desktopMq.addEventListener('change', updateTabs);

  // ---------- Mulai ----------
  const ui = WF.storage.read('ui', {});
  if (TOOLS.includes(ui.tool)) body.dataset.tool = ui.tool;
  if (VIEWS.includes(ui.view)) body.dataset.view = ui.view;

  applyTheme();
  renderSoundButton();
  updateTabs();
  WF.clock.init();
  WF.timer.init();
  WF.stopwatch.init();
  WF.stats.init();
  WF.tasks.init();
  WF.settingsPanel.init();
  WF.focusMode.init();
})();
