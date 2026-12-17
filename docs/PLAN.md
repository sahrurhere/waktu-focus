# Rencana Website Waktu & Task

> Dokumen rencana untuk dibangun dengan Claude Code.
> Pemilik: Saruu' · Disusun: 18 Desember 2026

---

## 1. Ringkasan

Website satu halaman yang menggabungkan **jam, timer, stopwatch, dan daftar task**. Bisa dipakai terpisah, atau task bisa dihubungkan ke timer/stopwatch supaya waktu pengerjaannya tercatat. Ada **statistik 7 hari terakhir** supaya kelihatan waktu dipakai untuk apa saja.

- Tampilan: **minimalis & bersih** (gaya lain menyusul)
- Perangkat: **HP dan desktop** (responsif)
- Hosting: **GitHub Pages** (repo & deploy dikerjakan sendiri oleh Saruu', bukan oleh Claude Code)
- Teknologi: **HTML + CSS + JavaScript biasa**, tanpa framework, tanpa backend

Nama sementara repo: `waktu-fokus` (boleh diganti).

---

## 2. Fitur

### 2.1 Jam
- Jam digital besar: `jam:menit:detik`
- Hari dan tanggal dalam Bahasa Indonesia (contoh: *Jumat, 18 Desember 2026*)
- Pengaturan format 12/24 jam (default 24 jam)
- Desain jam akan mengikuti contoh di folder `docs/ui/` (lihat bagian 6)

### 2.2 Timer (hitung mundur)
- Atur menit & detik, tombol **Mulai / Jeda / Reset**
- Preset cepat: 5, 10, 15, 25 menit
- **Bunyi** saat waktu habis, plus notifikasi browser (jika diizinkan)
- Timer tetap akurat walau tab ditinggal atau halaman di-refresh (hitung dari waktu mulai, bukan dari hitungan interval)

### 2.3 Mode Pomodoro (sekali klik)
- Tombol **Pomodoro** di bagian timer
- Default: 25 menit fokus → 5 menit istirahat, setelah 4 sesi fokus → istirahat panjang 15 menit
- Pindah fase otomatis, ada bunyi di tiap pergantian
- Indikator sesi (misal: ●●○○)
- Durasi bisa diubah di pengaturan

### 2.4 Stopwatch
- Tombol **Mulai / Jeda / Reset / Lap**
- Daftar lap (waktu per putaran & total)
- **Target opsional**: misal "ingatkan di 30 menit". Stopwatch tetap jalan, tapi berbunyi saat target tercapai

### 2.5 "Dalam rangka apa?" (label sesi)
Berlaku untuk **stopwatch, timer, dan Pomodoro**.

- Saat menekan **Mulai**, muncul kotak kecil di bawah tombol (bukan pop-up penutup layar):
  - Pertanyaan: *"Dalam rangka apa?"*
  - **Pilihan cepat** (chip): Belajar, Kerja, Olahraga, Baca, Istirahat
  - **Kolom isi manual** untuk label sendiri
  - Tombol **Lewati**: waktu tetap jalan tanpa label
- Waktu langsung berjalan saat Mulai ditekan; label bisa dipilih sambil jalan
- Label manual yang pernah diketik disimpan dan muncul sebagai pilihan cepat berikutnya
- Jika dimulai dari sebuah task, kotak ini tidak muncul: label otomatis = nama task
- **Label bisa diubah/diisi belakangan** dari riwayat sesi
- Sesi tanpa label tercatat sebagai "Tanpa label"

### 2.6 Daftar Task
- Tambah, edit, centang selesai, hapus task
- Bisa dipakai **terpisah** tanpa timer
- Tiap task punya tombol ▶ untuk **menghubungkan** ke stopwatch, timer, atau Pomodoro
- Total waktu yang terpakai tampil di tiap task (contoh: *Belajar JS · 1j 20m*)
- Task aktif (yang sedang diukur waktunya) ditandai jelas
- Filter: Semua / Belum / Selesai

### 2.7 Statistik 7 Hari Terakhir
- **Hari ini**: total waktu fokus, jumlah task selesai, jumlah sesi Pomodoro
- **Grafik batang 7 hari** total waktu per hari
- **Rincian per label** (contoh: Belajar 1j 20m, Olahraga 30m, Tanpa label 15m)
- **Riwayat sesi** per hari: jam mulai, durasi, jenis (timer/stopwatch/pomodoro), label, dan tombol ubah label
- Grafik dibuat dengan HTML/CSS/SVG sederhana, tanpa library

### 2.8 Suara & Notifikasi
- Bunyi dibuat dengan **Web Audio API** (tidak perlu file audio)
- Bunyi untuk: timer habis, pergantian fase Pomodoro, target stopwatch tercapai
- Tombol nyalakan/matikan suara
- Notifikasi browser opsional (minta izin saat pertama kali dibutuhkan)

---

## 3. Tampilan

**Gaya:** minimalis & bersih. Satu jenis font sans-serif, warna netral dengan satu warna aksen, banyak ruang kosong. Mode **terang & gelap** (ikut pengaturan sistem, bisa diganti manual).

**Desktop (≥ 900px):**
```
┌──────────────────────────────┬─────────────────┐
│          JAM BESAR           │   DAFTAR TASK   │
│     Jumat, 18 Des 2026       │                 │
├──────────────────────────────┤                 │
│ [Timer] [Stopwatch] [Statistik]                │
│                              │                 │
│      area alat aktif         │                 │
└──────────────────────────────┴─────────────────┘
```

**HP:** satu kolom. Jam di atas, konten di tengah, **tab bar di bawah**: Jam · Timer · Stopwatch · Task · Statistik.

---

## 4. Penyimpanan Data

Semua data di **localStorage** browser (tidak ada server). Data berbeda per perangkat/browser.

Usulan struktur:

```js
// tasks
{ id, title, done, createdAt, completedAt, totalMs }

// sessions (satu catatan per sesi waktu)
{ id, type: "timer" | "stopwatch" | "pomodoro",
  label: string | null, taskId: string | null,
  startedAt, endedAt, durationMs }

// labels (pilihan cepat)
["Belajar", "Kerja", "Olahraga", "Baca", "Istirahat", ...labelManual]

// settings
{ format24h, theme, sound, pomodoro: { focus, shortBreak, longBreak, rounds } }

// activeTimer (agar tetap jalan setelah refresh)
{ type, startedAt, pausedMs, targetMs, label, taskId }
```

- Statistik hanya menampilkan **7 hari terakhir**; sesi lebih tua dari 30 hari boleh dihapus otomatis
- Sediakan tombol **Ekspor / Impor data (JSON)** di pengaturan sebagai cadangan

---

## 5. Struktur Folder

```
waktu-fokus/
├── index.html
├── css/
│   └── style.css
├── js/
│   ├── app.js        # inisialisasi & navigasi tab
│   ├── clock.js
│   ├── timer.js      # termasuk pomodoro
│   ├── stopwatch.js
│   ├── tasks.js
│   ├── stats.js
│   ├── labels.js     # kotak "Dalam rangka apa?"
│   ├── sound.js
│   └── storage.js
├── docs/
│   ├── PLAN.md       # salinan dokumen ini
│   └── ui/           # contoh desain dari Saruu' (terutama jam)
│       └── README.md
├── README.md
└── .gitignore
```

---

## 6. Folder `docs/ui/` (Contoh Desain)

- Claude Code **membuat folder `docs/ui/`** beserta `README.md` berisi petunjuk singkat:
  *"Taruh gambar/screenshot contoh desain di sini (terutama jam). Beri nama file yang jelas, misal `jam-contoh-1.png`. Tambahkan catatan di file ini kalau ada bagian yang ingin ditiru atau dihindari."*
- **Sebelum membuat atau mengubah tampilan**, Claude Code wajib memeriksa isi `docs/ui/`:
  - Jika ada gambar → ikuti gaya tersebut, khususnya untuk jam
  - Jika masih kosong → pakai gaya minimalis default, dan buat tampilan jam mudah diganti nanti (CSS terpisah, ukuran & font lewat CSS variables)

---

## 7. Tahapan Pengerjaan

| Tahap | Isi | Selesai jika |
|---|---|---|
| 0 | Setup folder, `docs/ui/`, `docs/PLAN.md`, README | Struktur folder lengkap |
| 1 | Layout dasar responsif + tab + tema terang/gelap + jam | Jam jalan di HP & desktop |
| 2 | Timer + preset + bunyi | Timer berbunyi saat habis, tahan refresh |
| 3 | Stopwatch + lap + target opsional | Lap tercatat, target berbunyi |
| 4 | Pomodoro | Fase berganti otomatis |
| 5 | Kotak "Dalam rangka apa?" + label tersimpan | Sesi tercatat dengan/tanpa label |
| 6 | Task list + hubungkan ke waktu | Waktu tercatat di task |
| 7 | Statistik 7 hari + riwayat + ubah label | Grafik & rincian tampil benar |
| 8 | Pengaturan, ekspor/impor, rapikan | Semua fitur jalan di HP & desktop |

Git, repo GitHub, dan deploy **tidak** dikerjakan Claude Code. Semua itu dilakukan sendiri oleh Saruu'.

---

## 8. Di Luar Cakupan Versi 1 (ide nanti)

- Tema/gaya tampilan lain
- Pilihan suara alarm
- Musik latar lo-fi
- Statistik lebih dari 7 hari
- Sinkronisasi antar perangkat (butuh akun/backend)
- Bisa di-install sebagai aplikasi (PWA)

---

## 9. Prompt untuk Claude Code

Salin teks di bawah ini ke Claude Code dari dalam folder proyek yang masih kosong. Taruh juga file ini di folder tersebut dengan nama `RENCANA-WEBSITE-WAKTU.md`.

```
Baca file RENCANA-WEBSITE-WAKTU.md di folder ini. Itu adalah rencana lengkap
website waktu & task yang mau saya buat. Ikuti rencana tersebut.

Aturan kerja:
- Gunakan HTML + CSS + JavaScript biasa, tanpa framework, tanpa build step,
  supaya bisa langsung di-hosting di GitHub Pages.
- Seluruh teks antarmuka dalam Bahasa Indonesia.
- Kerjakan per tahap sesuai bagian 7. Setelah tiap tahap selesai: jelaskan
  singkat apa yang dibuat dan cara saya mengeceknya. Tunggu saya bilang
  "lanjut" sebelum pindah tahap.
- Jangan menjalankan perintah git apa pun (init, commit, push), jangan membuat
  repo GitHub, dan jangan melakukan deploy. Semua itu akan saya kerjakan sendiri.

Mulai dengan Tahap 0:
1. Buat struktur folder sesuai bagian 5.
2. Pindahkan isi rencana ini ke docs/PLAN.md.
3. Buat folder docs/ui/ beserta docs/ui/README.md berisi petunjuk untuk saya
   menaruh contoh desain (terutama jam), sesuai bagian 6.
4. Sebelum membuat atau mengubah tampilan di tahap mana pun, selalu cek dulu
   isi docs/ui/. Jika ada gambar contoh, ikuti gayanya. Jika kosong, pakai gaya
   minimalis default dan buat tampilan jam mudah diganti lewat CSS variables.
5. Buat README.md (deskripsi singkat, fitur, cara buka lokal; sediakan tempat
   kosong untuk link situs yang nanti saya isi sendiri) dan .gitignore.
```
