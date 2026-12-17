# Waktu Fokus

Website satu halaman yang menggabungkan **jam, timer, stopwatch, dan daftar task**.
Task bisa dihubungkan ke timer/stopwatch supaya waktu pengerjaannya tercatat, dan ada
**statistik 7 hari terakhir** untuk melihat waktu dipakai untuk apa saja.

🔗 **Situs:** _(isi link GitHub Pages di sini)_

## Fitur

- **Jam** digital besar dengan hari & tanggal dalam Bahasa Indonesia (format 12/24 jam)
- **Timer** hitung mundur dengan preset 5/10/15/25 menit, bunyi, dan notifikasi
- **Mode Pomodoro** sekali klik (fokus → istirahat → istirahat panjang)
- **Stopwatch** dengan lap dan target pengingat opsional
- **"Dalam rangka apa?"** — beri label pada tiap sesi waktu
- **Daftar task** yang bisa dihubungkan ke timer/stopwatch/Pomodoro
- **Statistik 7 hari** — grafik, rincian per label, dan riwayat sesi
- Tema **terang & gelap**, tampilan responsif untuk **HP & desktop**
- Semua data tersimpan di **localStorage** browser, dengan ekspor/impor JSON

Dibuat dengan HTML, CSS, dan JavaScript biasa — tanpa framework, tanpa build step, tanpa backend.

## Cara Membuka Secara Lokal

**Cara cepat:** klik dua kali `index.html` untuk membukanya di browser.

**Lewat server lokal** (disarankan, agar notifikasi browser bekerja dengan baik):

```bash
# Python 3
python -m http.server 8000
```

Lalu buka <http://localhost:8000> di browser.

## Struktur Folder

```
├── index.html
├── css/
│   ├── style.css  # layout, tema, komponen
│   └── clock.css  # tampilan flip clock (ubah lewat CSS variables)
├── js/            # app, clock, timer, stopwatch, tasks, stats, labels, sound, storage
└── docs/
    ├── PLAN.md    # rencana lengkap
    └── ui/        # contoh desain
```

Rencana lengkap ada di [`docs/PLAN.md`](docs/PLAN.md).
