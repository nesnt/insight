# Lensa Fokus (Smart Context Focus Assistant, Tauri v2)

Aplikasi desktop pendamping fokus kerja kontekstual berbasis **Tauri v2 (Rust)** dan **React + TypeScript**. Menyaring perpindahan jendela secara bertahap lewat **3-Layer Funnel** (Aturan Lokal 0 ms, Evaluasi Teks AI, dan Visual Fallback JPEG di RAM) serta menampilkan pengingat bertahap pada **Floating Overlay** tembus klik.

## Struktur Proyek

- `DESIGN.md`: Arah desain visual (*Calm Tactile Studio*), dial `ENERGY 1 / RHYTHM 2 / MOTION 2`, alasan keputusan satu baris, dan hasil uji rasio kontras WCAG AA.
- `src/windows/Dashboard.tsx`: Jendela utama (`main`) untuk deklarasi target sesi, aliran log jendela teragregasi, pengelolaan aturan & privasi, laporan fokus harian, serta pengaturan AI.
- `src/windows/Overlay.tsx`: Jendela asisten mengambang (`overlay`) tanpa dekorasi dengan mekanisme *click-through* otomatis yang baru menerima klik saat kartu intervensi Tahap 2/3 tampil.
- `src/services/funnel.ts`: Logika 3-Layer Funnel, *Privacy Bypass*, cache lokal 20 menit, dan *8x8 perceptual image diff*.
- `src/services/aiClient.ts`: Integrasi JSON terstruktur untuk Google Gemini, OpenAI, dan Ollama lokal melalui jalur HTTP bebas CORS (`@tauri-apps/plugin-http`).
- `src/services/db.ts`: Penyimpanan SQLite (`@tauri-apps/plugin-sql`) dengan penulisan durasi teragregasi dan Tauri Store untuk API Key.
- `src-tauri/src/tracker.rs`: Sensor jendela aktif tiap 2 detik (`active-win-pos-rs`) lengkap dengan filter *self-tracking*.
- `src-tauri/src/capture.rs`: Tangkapan layar monitor utama (`xcap`), *downscale* 1024px, kompresi JPEG kualitas 55, dan *perceptual hash* murni di buffer RAM.
- `src-tauri/src/lib.rs`: Registrasi plugin, *System Tray* (tetap berjalan saat dashboard ditutup), dan kontrol kursor overlay.

## Cara Menjalankan Pratinjau UI Sekarang (Tanpa Menunggu C++ Build Tools)

```powershell
cd C:\Users\THINKPAD\.gemini\antigravity\scratch\focus-assistant
npm run dev
```

1. Buka `http://localhost:1420/?window=main` untuk jendela **Dashboard**.
2. Buka `http://localhost:1420/?window=overlay` di tab kedua untuk jendela **Floating Overlay** (tersinkronisasi langsung antar jendela).
3. Buka panel **Panel Uji Simulasi Sensor & Eskalasi** di Dashboard untuk menguji perpindahan jendela dan intervensi Tahap 1, 2, serta 3.

## Syarat Terakhir Menjalankan Aplikasi Desktop Native (`npm run tauri dev`)

Rust (`rustc` & `cargo`) sudah terpasang di mesin ini. Sebelum menjalankan kompilasi Rust di Windows, aktifkan komponen C++ pada **Visual Studio Community 2026** Anda:

1. Buka **Visual Studio Installer** -> klik **Modify** pada *Visual Studio Community 2026*.
2. Centang workload **Desktop development with C++** (pastikan *MSVC v143/v145 x64/x86 build tools* dan *Windows 10/11 SDK* ikut terpilih).
3. Setelah instalasi selesai, buka terminal baru di folder proyek ini lalu jalankan:

```powershell
npm run tauri dev
```

Untuk membuat installer produksi (`.msi` / `.exe`):

```powershell
npm run tauri build
```
