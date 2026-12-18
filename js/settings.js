// Panel Pengaturan: tampilan, suara & notifikasi, Pomodoro, label, ekspor/impor data
(function () {
  'use strict';
  const WF = window.WF;

  let els;
  let pendingAction = null; // aksi yang menunggu konfirmasi (impor / hapus semua)

  // ---------- Buka / tutup ----------
  function open() {
    clearMessage();
    hideConfirm();
    render();
    if (typeof els.dialog.showModal === 'function') els.dialog.showModal();
    else els.dialog.setAttribute('open', '');
  }

  function close() {
    if (typeof els.dialog.close === 'function') els.dialog.close();
    else els.dialog.removeAttribute('open');
  }

  // ---------- Tampilan ----------
  function renderSeg(container, value) {
    container.querySelectorAll('button').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(btn.dataset.value === value));
    });
  }

  function renderNotif() {
    if (!('Notification' in window)) {
      els.notifStatus.textContent = 'Tidak didukung browser ini';
      els.notifBtn.hidden = true;
      return;
    }
    const p = Notification.permission;
    els.notifStatus.textContent =
      p === 'granted' ? 'Diizinkan' : p === 'denied' ? 'Diblokir — ubah lewat pengaturan situs di browser' : 'Belum diizinkan';
    els.notifBtn.hidden = p !== 'default';
  }

  function renderPomo() {
    const p = WF.settings.get().pomodoro;
    [
      ['focus', els.pomoFocus],
      ['shortBreak', els.pomoShort],
      ['longBreak', els.pomoLong],
      ['rounds', els.pomoRounds],
    ].forEach(([key, input]) => {
      if (document.activeElement !== input) input.value = p[key];
    });
  }

  function renderLabels() {
    els.labels.textContent = '';
    WF.labels.all().forEach((label) => {
      const li = document.createElement('li');
      li.className = 'chip set-label';
      const text = document.createElement('span');
      text.textContent = label;
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'set-label-del';
      del.dataset.label = label;
      del.setAttribute('aria-label', `Hapus label ${label} dari pilihan cepat`);
      del.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>';
      li.append(text, del);
      els.labels.appendChild(li);
    });
  }

  function render() {
    const s = WF.settings.get();
    renderSeg(els.theme, s.theme);
    renderSeg(els.format, s.format24h ? '24' : '12');
    els.sound.checked = !!s.sound;
    els.flip.checked = !!s.flipSound;
    renderSeg(els.flipVol, s.flipVolume);
    renderNotif();
    renderPomo();
    renderLabels();
  }

  // ---------- Pesan & konfirmasi ----------
  function showMessage(text, isError = false) {
    els.msg.textContent = text;
    els.msg.classList.toggle('is-error', isError);
  }

  function clearMessage() {
    els.msg.textContent = '';
  }

  function askConfirm(text, yesText, action) {
    pendingAction = action;
    els.confirmText.textContent = text;
    els.confirmYes.textContent = yesText;
    els.confirm.hidden = false;
    els.confirmNo.focus();
  }

  function hideConfirm() {
    pendingAction = null;
    els.confirm.hidden = true;
  }

  // ---------- Data ----------
  function todayStamp() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function exportData() {
    const backup = WF.storage.exportAll();
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `waktu-fokus-backup-${todayStamp()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    const d = backup.data;
    showMessage(
      `Cadangan dibuat: ${(d.tasks || []).length} task, ${(d.sessions || []).length} sesi.`
    );
  }

  function importFile(file) {
    if (!file) return;
    clearMessage();
    const reader = new FileReader();
    reader.onload = () => {
      let obj;
      try {
        obj = JSON.parse(reader.result);
      } catch (e) {
        showMessage('File tidak bisa dibaca. Pastikan ini file JSON hasil ekspor.', true);
        return;
      }
      const error = WF.storage.validateBackup(obj);
      if (error) {
        showMessage(error, true);
        return;
      }
      const d = obj.data;
      const when = obj.exportedAt ? new Date(obj.exportedAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : 'tanggal tidak diketahui';
      askConfirm(
        `Impor cadangan (${when}): ${(d.tasks || []).length} task, ${(d.sessions || []).length} sesi. ` +
          'Semua data di browser ini akan diganti.',
        'Ganti data',
        () => {
          try {
            WF.storage.importAll(obj);
            location.reload();
          } catch (e) {
            showMessage(e.message || 'Impor gagal.', true);
          }
        }
      );
    };
    reader.onerror = () => showMessage('File tidak bisa dibaca.', true);
    reader.readAsText(file);
  }

  function clearData() {
    askConfirm(
      'Semua task, sesi, label, dan pengaturan akan dihapus permanen dari browser ini. Tindakan ini tidak bisa dibatalkan — ekspor dulu jika perlu cadangan.',
      'Hapus semua',
      () => {
        WF.storage.clearAll();
        location.reload();
      }
    );
  }

  // ---------- Pomodoro ----------
  function readPomo(key, input, max) {
    const v = parseInt(input.value, 10);
    if (!Number.isFinite(v)) return;
    const val = Math.min(Math.max(v, 1), max);
    if (val !== WF.settings.get().pomodoro[key]) WF.settings.update({ pomodoro: { [key]: val } });
  }

  WF.settingsPanel = {
    open,
    init() {
      const $ = (id) => document.getElementById(id);
      els = {
        dialog: $('settings'),
        openBtn: $('settings-open'),
        closeBtn: $('settings-close'),
        theme: $('set-theme'),
        format: $('set-format'),
        sound: $('set-sound'),
        soundTest: $('set-sound-test'),
        flip: $('set-flip'),
        flipVol: $('set-flip-vol'),
        notifStatus: $('set-notif-status'),
        notifBtn: $('set-notif'),
        pomoFocus: $('set-pomo-focus'),
        pomoShort: $('set-pomo-short'),
        pomoLong: $('set-pomo-long'),
        pomoRounds: $('set-pomo-rounds'),
        labels: $('set-labels'),
        labelsReset: $('set-labels-reset'),
        exportBtn: $('set-export'),
        importBtn: $('set-import-btn'),
        importInput: $('set-import'),
        clearBtn: $('set-clear'),
        confirm: $('set-confirm'),
        confirmText: $('set-confirm-text'),
        confirmYes: $('set-confirm-yes'),
        confirmNo: $('set-confirm-no'),
        msg: $('set-msg'),
      };

      els.openBtn.addEventListener('click', open);
      els.closeBtn.addEventListener('click', close);
      // Klik di luar panel (backdrop) menutup panel
      els.dialog.addEventListener('click', (e) => {
        if (e.target === els.dialog) close();
      });

      els.theme.addEventListener('click', (e) => {
        const btn = e.target.closest('button');
        if (btn) WF.settings.update({ theme: btn.dataset.value });
      });
      els.format.addEventListener('click', (e) => {
        const btn = e.target.closest('button');
        if (btn) WF.settings.update({ format24h: btn.dataset.value === '24' });
      });

      els.sound.addEventListener('change', () => {
        WF.settings.update({ sound: els.sound.checked });
        if (els.sound.checked) {
          WF.sound.unlock();
          WF.sound.play('test');
        }
      });
      els.flip.addEventListener('change', () => {
        const on = els.flip.checked;
        // Menyalakan suara flip ikut menyalakan suara utama
        WF.settings.update(on ? { flipSound: true, sound: true } : { flipSound: false });
        if (on) {
          WF.sound.unlock();
          WF.sound.previewFlip();
        }
      });
      els.flipVol.addEventListener('click', (e) => {
        const btn = e.target.closest('button');
        if (!btn) return;
        WF.settings.update({ flipVolume: btn.dataset.value });
        WF.sound.unlock();
        if (!WF.settings.get().sound) {
          showMessage('Suara sedang dimatikan. Nyalakan dulu untuk mendengar contoh.', true);
          return;
        }
        WF.sound.previewFlip(btn.dataset.value);
      });
      els.soundTest.addEventListener('click', () => {
        WF.sound.unlock();
        if (!WF.settings.get().sound) {
          showMessage('Suara sedang dimatikan. Nyalakan dulu untuk menguji.', true);
          return;
        }
        WF.sound.play('timerEnd');
      });
      els.notifBtn.addEventListener('click', async () => {
        try {
          await Notification.requestPermission();
        } catch (e) {
          /* abaikan */
        }
        renderNotif();
      });

      [
        ['focus', els.pomoFocus, 99],
        ['shortBreak', els.pomoShort, 99],
        ['longBreak', els.pomoLong, 99],
        ['rounds', els.pomoRounds, 12],
      ].forEach(([key, input, max]) => {
        input.addEventListener('input', () => readPomo(key, input, max));
        input.addEventListener('blur', renderPomo);
        input.addEventListener('focus', () => input.select());
      });

      els.labels.addEventListener('click', (e) => {
        const btn = e.target.closest('.set-label-del');
        if (!btn) return;
        WF.labels.remove(btn.dataset.label);
        renderLabels();
      });
      els.labelsReset.addEventListener('click', () => {
        WF.labels.resetDefaults();
        renderLabels();
      });

      els.exportBtn.addEventListener('click', exportData);
      els.importBtn.addEventListener('click', () => els.importInput.click());
      els.importInput.addEventListener('change', () => {
        importFile(els.importInput.files[0]);
        els.importInput.value = ''; // agar file yang sama bisa dipilih lagi
      });
      els.clearBtn.addEventListener('click', clearData);
      els.confirmYes.addEventListener('click', () => {
        const action = pendingAction;
        hideConfirm();
        if (action) action();
      });
      els.confirmNo.addEventListener('click', hideConfirm);

      WF.settings.onChange(() => {
        if (els.dialog.open) render();
      });
    },
  };
})();
