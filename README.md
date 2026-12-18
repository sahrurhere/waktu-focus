# Waktu Fokus

Website satu halaman yang menggabungkan **jam, timer, stopwatch, Pomodoro, dan daftar task**.
Task bisa dihubungkan ke timer/stopwatch supaya waktu pengerjaannya tercatat, dan ada
**statistik 7 hari terakhir** untuk melihat waktu dipakai untuk apa saja.

🔗 **Situs:** _(isi link GitHub Pages di sini)_

## Fitur

- **Jam flip clock**: jam:menit:detik dengan animasi lipat, tanggal dalam Bahasa Indonesia, format 12/24 jam
- **Timer** hitung mundur dengan preset 5/10/15/25 menit, bunyi, dan notifikasi browser
- **Mode Pomodoro**: fokus → istirahat → istirahat panjang, berganti otomatis dengan indikator sesi (●●○○)
- **Stopwatch** dengan lap (tercepat/terlama ditandai) dan target pengingat opsional
- **Mode fokus**: klik angka timer/stopwatch → layar penuh berisi jam sekarang + timer/stopwatch saja (Spasi = jeda/lanjut, Esc = keluar)
- **Jam layar penuh**: klik jam di bagian atas → jam besar + tanggal saja
- **Suara flip** (bawaan mati): bunyi kertas tiap angka berganti di layar penuh, volume Pelan/Sedang/Keras. Nyalakan lewat tombol speaker di layar penuh atau di Pengaturan
- **"Dalam rangka apa?"**: beri label pada tiap sesi; label buatan sendiri tersimpan sebagai pilihan cepat
- **Daftar task**: tambah, ubah, centang, hapus (bisa diurungkan), filter, dan ▶ untuk mengukur waktunya
- **Statistik 7 hari**: ringkasan hari ini, grafik batang, rincian per label, dan riwayat sesi (label bisa diubah)
- **Pengaturan**: tema terang/gelap/ikut sistem, suara, notifikasi, durasi Pomodoro, kelola label
- **Ekspor / impor data (JSON)** untuk cadangan atau pindah perangkat
- Timer & stopwatch **tetap akurat** walau tab ditinggal, halaman di-refresh, atau browser ditutup
- Tampilan responsif untuk **HP & desktop**

Dibuat dengan HTML, CSS, dan JavaScript biasa — tanpa framework, tanpa build step, tanpa backend.

## Cara Membuka Secara Lokal

**Cara cepat:** klik dua kali `index.html` untuk membukanya di browser.

**Lewat server lokal** (disarankan, agar notifikasi browser bekerja dengan baik):

```bash
# Python 3
python -m http.server 8000
```

Lalu buka <http://localhost:8000> di browser.

## Data

Semua data (task, sesi, label, pengaturan) disimpan di **localStorage** browser — tidak ada server.
Artinya data berbeda per perangkat/browser dan bisa hilang jika data situs dihapus.
Gunakan **Pengaturan → Ekspor JSON** secara berkala untuk cadangan. Sesi yang lebih tua
dari 30 hari dihapus otomatis (total waktu di tiap task tetap tersimpan).

## Struktur Folder

```
├── index.html
├── css/
│   ├── style.css      # layout, tema, komponen
│   └── clock.css      # tampilan flip clock (ubah lewat CSS variables)
├── js/
│   ├── storage.js     # localStorage: pengaturan, sesi, task, label, ekspor/impor
│   ├── sound.js       # bunyi (Web Audio API) & notifikasi
│   ├── clock.js       # jam & komponen kartu flip
│   ├── labels.js      # kotak "Dalam rangka apa?"
│   ├── timer.js       # timer & Pomodoro
│   ├── stopwatch.js   # stopwatch, lap, target
│   ├── tasks.js       # daftar task
│   ├── stats.js       # statistik & riwayat
│   ├── settings.js    # panel pengaturan
│   ├── focus.js       # mode fokus (layar penuh)
│   └── app.js         # inisialisasi, tema, navigasi tab
└── docs/
    ├── PLAN.md        # rencana lengkap
    └── ui/            # contoh desain
```

Rencana lengkap ada di [`docs/PLAN.md`](docs/PLAN.md).
