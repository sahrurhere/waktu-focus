// Kotak "Dalam rangka apa?" (label sesi)
// Muncul di bawah tombol saat Mulai ditekan — bukan pop-up penutup layar.
// Waktu tetap berjalan; label bisa dipilih kapan saja selama sesi.
(function () {
  'use strict';
  const WF = window.WF;

  /**
   * @param {HTMLElement} container tempat kotak ditaruh
   * @param {(label: string|null) => void} onChange dipanggil saat label dipilih/diubah
   */
  WF.LabelBox = function (container, onChange) {
    container.classList.add('label-box');
    container.innerHTML =
      '<div class="label-ask">' +
      '  <p class="label-q">Dalam rangka apa?</p>' +
      '  <div class="label-chips" role="group" aria-label="Pilihan cepat"></div>' +
      '  <form class="label-form">' +
      '    <input type="text" maxlength="40" placeholder="Tulis sendiri…" aria-label="Label sendiri" autocomplete="off">' +
      '    <button type="submit" class="label-save">Simpan</button>' +
      '  </form>' +
      '  <button type="button" class="label-skip">Lewati</button>' +
      '</div>' +
      '<div class="label-set">' +
      '  <span class="label-text"></span>' +
      '  <button type="button" class="label-edit"></button>' +
      '</div>';

    const ask = container.querySelector('.label-ask');
    const set = container.querySelector('.label-set');
    const chips = container.querySelector('.label-chips');
    const form = container.querySelector('.label-form');
    const input = form.querySelector('input');
    const text = container.querySelector('.label-text');
    const editBtn = container.querySelector('.label-edit');
    const skipBtn = container.querySelector('.label-skip');

    let mode = 'hidden'; // 'hidden' | 'asking' | 'set'
    let current = null;
    let isTask = false; // sesi dari task: label = nama task, tidak ditanya

    function renderChips() {
      chips.textContent = '';
      WF.labels.all().forEach((label) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip';
        btn.textContent = label;
        btn.setAttribute('aria-pressed', String(label === current));
        btn.addEventListener('click', () => choose(label));
        chips.appendChild(btn);
      });
    }

    function render() {
      container.hidden = mode === 'hidden';
      ask.hidden = mode !== 'asking';
      set.hidden = mode !== 'set';
      if (mode === 'asking') renderChips();
      if (mode === 'set') {
        text.innerHTML = '';
        editBtn.hidden = isTask;
        if (current) {
          text.append(isTask ? 'Task: ' : 'Dalam rangka: ');
          const strong = document.createElement('strong');
          strong.textContent = current;
          text.appendChild(strong);
          editBtn.textContent = 'ubah';
        } else {
          text.textContent = WF.labels.NONE;
          editBtn.textContent = 'isi label';
        }
      }
    }

    function choose(label) {
      current = label;
      mode = 'set';
      input.value = '';
      onChange(label);
      render();
    }

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const label = WF.labels.add(input.value);
      if (label) choose(label);
      else input.focus();
    });

    // "Lewati" (sesi baru) / "Batal" (saat mengubah): tutup tanpa mengubah label
    skipBtn.addEventListener('click', () => {
      mode = 'set';
      render();
    });

    editBtn.addEventListener('click', () => {
      mode = 'asking';
      skipBtn.textContent = 'Batal';
      input.value = '';
      render();
    });

    return {
      /** Tampilkan pertanyaan (dipanggil saat sesi baru dimulai). */
      ask(label = null) {
        current = label;
        mode = 'asking';
        skipBtn.textContent = 'Lewati';
        render();
      },
      /**
       * Samakan dengan keadaan alat. `active` = ada sesi berjalan/dijeda/selesai.
       * Kotak yang sedang bertanya dibiarkan terbuka.
       */
      sync(active, label, fromTask = false) {
        current = label || null;
        isTask = fromTask;
        if (!active) mode = 'hidden';
        else if (fromTask) mode = 'set';
        else if (mode === 'hidden') mode = 'set';
        render();
      },
    };
  };
})();
