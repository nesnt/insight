# Lensa Fokus (Smart Context Focus Assistant, Tauri v2)

Aplikasi desktop pendamping fokus kerja kontekstual berbasis **Tauri v2 (Rust)** dan **React + TypeScript**. Menyaring perpindahan jendela secara bertahap lewat **3-Layer Funnel** (Aturan Lokal 0 ms, Evaluasi Teks AI / Heuristik Lokal, dan Visual Fallback JPEG di RAM) serta menampilkan pengingat bertahap pada **Floating Overlay** tembus klik.

## Struktur Proyek

- `DESIGN.md`: Sistem desain visual (*Warm Paper* & *Night Desk*), tata letak *cardless* dengan garis pemisah tipis (*hairline*), dan tipografi `Bricolage Grotesque`, `DM Sans`, serta `JetBrains Mono`.
- `src/windows/Dashboard.tsx`: Shell aplikasi utama dengan bilah navigasi ikon ramping (*Slim Icon Rail*) untuk 6 alur utama:
  - **Home** (`HomeView.tsx` & `HomeFullscreenMode.tsx`): Timer Pomodoro melingkar, penghitung sesi *live*, daftar tugas langkah prioritas, dan Mode Layar Penuh terbagi (*split workspace*).
  - **Sesi & Daftar Kerja** (`WorkSessionsView.tsx`): Pengelolaan banyak sesi kerja beserta modal detail dan filter daftar tugas masing-masing.
  - **Meja Fokus Kontekstual** (`FocusDeskView.tsx`): Pemantauan durasi sesi, monitor jendela aktif 3-Layer Funnel, panel uji simulasi sensor & eskalasi, serta tabel aliran jendela teragregasi.
  - **Aturan & Privasi** (`RulesPrivacyView.tsx`): Papan Kanban 3 kolom (*Whitelist Kerja*, *Blacklist Distraksi*, *Filter Privasi Sensitif*) dengan *drag-and-drop*.
  - **Ringkasan Harian** (`DailySummaryView.tsx`): Skor fokus harian, aplikasi pengganggu terbanyak, dan riwayat sesi tersimpan.
  - **Pengaturan** (`SettingsView.tsx`): Terbagi menjadi 3 sub-menu (*Pengaturan AI*, *Pengaturan Pomodoro*, *Pengaturan Izin* termasuk pencabutan izin sementara 15 menit & proteksi proses sistem).
- `src/windows/Overlay.tsx` & `src/components/FloatingOverlay.tsx`: Jendela asisten mengambang (`overlay`) tanpa dekorasi dengan mekanisme *click-through* otomatis yang baru menerima klik saat kartu intervensi Tahap 2/3 tampil, serta bingkai aksen terakota Tahap 3 opsional.
- `src/engine/` & `src/services/`: Mesin sesi & 3-Layer Funnel, integrasi JSON terstruktur untuk Google Gemini, OpenAI, dan Ollama lokal (`@tauri-apps/plugin-http`), serta penyimpanan SQLite (`@tauri-apps/plugin-sql`) + Tauri Store (`@tauri-apps/plugin-store`).
- `src-tauri/src/`: Sensor jendela aktif tiap 2 detik (`tracker.rs`), tangkapan layar monitor utama JPEG 1024px + *perceptual hash* 8×8 di RAM (`capture.rs`), dan *System Tray* (`lib.rs`).

## Cara Menjalankan Pratinjau UI (Web)

```powershell
npm run dev
```

1. Buka `http://localhost:1420/?window=main` untuk **Dashboard** (sudah dilengkapi pratinjau *Floating Overlay* langsung di kanan bawah).
2. Opsional: buka `http://localhost:1420/?window=overlay` di tab terpisah untuk menguji sinkronisasi jendela *Overlay* mandiri.

## Cara Menjalankan Aplikasi Desktop Native (Tauri v2)

```powershell
npm run tauri dev
```

Untuk membuat installer produksi (`.msi` / `.exe`):

```powershell
npm run tauri build
```
