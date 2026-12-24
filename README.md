# Virtuoso Piano Studio

Aplikasi belajar piano interaktif bergaya *Simply Piano* — dirancang lebih fleksibel dengan **deteksi nada & akor live langsung dari piano asli melalui mikrofon HP/tablet**, tampilan **Hybrid (Not Balok + Falling Notes)**, **kurikulum 6 level (21 materi & lagu terpandu)**, **Login Gmail (Firebase Auth + Cloud Firestore)**, serta **PWA** yang dapat di-install langsung ke HP Android, iPhone/iPad, dan web desktop.

---

## Fitur Utama

- **Deteksi Nada & Akor Live via Mikrofon Piano Asli (`src/audio/pitchEngine.ts`)**
  - Cukup letakkan HP/tablet terbuka di atas sandaran partitur piano akustik atau digital.
  - Menggunakan kombinasi algoritma **YIN Pitch Estimation** (presisi hingga `±2 cents`) + **8192-point FFT Harmonic Template Polyphonic Chord Detector** untuk mengenali nada tunggal, interval, akor 3–4 nada, hingga permainan dua tangan.
  - Dilengkapi **Kalibrasi Kebisingan Ruangan 2 Detik** untuk menyaring suara latar (AC/kipas) dan pengatur sensitivitas mikrofon.
  - Mendukung juga **USB/Bluetooth MIDI** (`Web MIDI API`) serta **Piano Layar / Keyboard QWERTY** lengkap dengan *Grand Piano Web Audio Synthesizer*.

- **Pemutar Latihan Interaktif Seperti Video (`src/components/PianoStage.tsx`)**
  - **3 Mode Visual**: **Hybrid** (Not Balok Grand Staff + Falling Notes serempak), **Not Balok Klasik**, atau **Falling Notes**.
  - **Mode Tunggu (Wait Mode)**: Lagu berhenti otomatis menunggu jari Anda menekan nada/akor yang tepat di piano live.
  - **Mode Irama (Rhythm Mode)**: Hitung mundur + metronom + iringan musik + penilaian timing real-time (*PERFECT / GOOD / TERLEWAT*).
  - **Kontrol Tempo (60%–115%)**, **Loop Bagian Sulit (A–B)**, **Isolasi Tangan (Kanan / Kiri / 2 Tangan)**, dan **Mode Demo Video** untuk melihat & mendengar permainan terlebih dahulu.

- **Kurikulum 6 Level & 21 Materi / Lagu Terpandu (`src/data/curriculum.ts`)**
  - **Level 1**: Middle C, Posisi 5 Jari (C–G), *Mary Had a Little Lamb*, *Twinkle Twinkle Little Star*
  - **Level 2**: *Ode to Joy*, Tangga Nada C Mayor (Thumb-Under), *Jingle Bells*, *Ibu Kita Kartini*
  - **Level 3**: Tangan Kiri (Bass Clef), Tiga Akor Dasar (C–F–G), Progresi Pop 4 Akor (C–G–Am–F), *Happy Birthday*
  - **Level 4**: Dialog Dua Tangan, *Ode to Joy (Dua Tangan)*, *Minuet in G (Bach)*
  - **Level 5**: *Canon in D (Pachelbel)*, *Für Elise (Beethoven)*, *Moonlight Sonata (Intro)*
  - **Level 6**: *Prelude in C Major BWV 846 (Bach)*, *River Serenade*, *Autumn Lounge (Jazz 7th Voicings)*

- **Studio Piano Live (`src/components/FreePlayStudio.tsx`)**
  - Chromatic tuner real-time (Hz & cents), pengenal akor otomatis saat Anda bermain bebas di piano asli, serta panduan visual akor interaktif.

- **Login Gmail & Database Progres Cloud (`src/firebase/`)**
  - Setiap pengguna masuk dengan akun Google/Gmail masing-masing; total XP, streak harian, bintang lagu, level terbuka, dan riwayat latihan tersimpan otomatis dan terisolasi aman dengan `firestore.rules`.

- **Installable PWA (HP, Tablet, & Web)**
  - Dilengkapi `manifest.webmanifest`, service worker (`public/sw.js`), dan ikon penuh untuk Android, iOS/iPadOS (*Add to Home Screen*), dan Chrome/Edge Desktop.

---

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

Buka `http://localhost:5173` di browser Anda.

---

## Mengaktifkan Login Gmail & Database Progres (Menggunakan Akun Google Anda)

1. Buka [Firebase Console](https://console.firebase.google.com/?utm_source=antigravity) dengan akun Google Anda (misalnya `reimundoraynaldo@gmail.com`) dan buat project baru.
2. Aktifkan **Authentication → Sign-in method → Google**.
3. Aktifkan **Cloud Firestore** (buat database baru).
4. Tambahkan **Web App**, lalu salin konfigurasi SDK ke `firebase-applet-config.json` (atau salin `.env.example` menjadi `.env.local` dan isi `VITE_FIREBASE_*`).
5. Terapkan blok aturan keamanan dari file `firestore.rules` (koleksi `pianoUsers`, `pianoLessonProgress`, dan `pianoPracticeSessions` otomatis terisolasi per `request.auth.uid` dan aman digabung di project Firebase bersama).
6. Tambahkan domain deployment Anda ke **Firebase Auth → Settings → Authorized domains**.

---

## Deploy Live (Wajib HTTPS untuk Mikrofon & Install PWA di HP)

Aplikasi ini sudah dilengkapi `server.js` (Express, listen pada `PORT || 8080`) dan `.gcloudignore`, siap di-deploy ke:

- **Google Cloud Run** (dari akun Google pilihan Anda):
  ```bash
  npm install && npm run build
  gcloud alpha run deploy virtuoso-piano-studio --source . --no-build --base-image=nodejs22 --run-upload --region=us-east1 --allow-unauthenticated
  ```
- **Vercel / Netlify / Render / Firebase Hosting**: hubungkan langsung repositori GitHub `raynaldofr/virtuoso-piano-studio`, jalankan build `npm run build` dengan output directory `dist`.

---

## Aplikasi Android & Langganan PRO

Lihat [docs/aplikasi-android.md](docs/aplikasi-android.md) untuk build APK, login Google di aplikasi, dan pembayaran QRIS.
