# Lensa Fokus

Asisten fokus kerja kontekstual berbasis desktop (**Tauri v2 + Rust**) dan **React + TypeScript**. Memantau perpindahan jendela aktif melalui **3-Layer Funnel** (aturan lokal 0 ms, evaluasi teks AI / heuristik lokal, dan fallback visual JPEG di RAM) lalu menampilkan **Floating Overlay** maskot yang ringkas dan tembus klik.

Aplikasi mulai dalam kondisi bersih (tanpa data demo) dan tidak menjalankan deteksi atau log aktivitas sebelum sesi fokus dimulai secara manual.

## Fitur Utama

- **Home & Pomodoro**: Timer Pomodoro dengan ring progres pixel, pengaturan cepat lewat modal, mode layar penuh, dan daftar tugas aktif.
- **Sesi & Daftar Kerja**: Kelola beberapa sesi kerja beserta daftar tugas; tugas aktif & daftar belum selesai ikut dikirim sebagai konteks evaluasi AI.
- **Meja Fokus & Log Aktivitas**: Pemantauan jendela aktif, simulasi sensor/eskalasi, dan log teragregasi. Hanya mencatat setelah tombol **Mulai** ditekan.
- **Aturan & Privasi**: Papan Kanban 3 kolom (*Whitelist Kerja*, *Blacklist Distraksi*, *Filter Privasi Sensitif*) dengan drag-and-drop.
- **Floating Overlay Maskot**: Kapsul ringkas (maskot + waktu) dengan ekspresi sesuai status, pop-up pesan saat distraksi, dan ikut tersembunyi saat jendela utama ditutup ke system tray.
- **Tutup Tab / Jendela Browser**: Untuk browser (Chrome, Edge, Brave, Firefox, Opera, Vivaldi, Arc, Zen), pengguna dapat memilih **Tab saja** (`Ctrl+W`) atau **Jendela saja** (`WM_CLOSE`) di **Settings → Izin** agar tidak menutup seluruh browser. Timer distraksi tetap lanjut saat scroll ke video/tab distraksi lain (mis. YouTube Shorts).
- **Ringkasan Harian**: Skor fokus harian, daftar pengganggu teratas, dan riwayat sesi tersimpan.

## Tech Stack

| Lapisan | Teknologi |
| --- | --- |
| Desktop & Backend | Tauri v2, Rust, `active-win-pos-rs`, `xcap`, `image`, Win32 API (via PowerShell untuk tutup tab/jendela browser) |
| Frontend | React 18, TypeScript, Vite 6, Tailwind CSS 3, Zustand, Lucide React, Framer Motion |
| Penyimpanan | SQLite (`@tauri-apps/plugin-sql`), Tauri Store (`@tauri-apps/plugin-store`), `localStorage` (mode web) |
| Integrasi AI | Google Gemini, OpenAI, Ollama Lokal (`@tauri-apps/plugin-http`), fallback heuristik lokal |
| Tipografi & Tema | `Pixelify Sans`, `Silkscreen`, `DM Sans`, `JetBrains Mono` (mode *Warm Stone* terang & *Charcoal* gelap) |

## Petunjuk Instalasi

### Prasyarat

- **Node.js** 18+ dan `npm`
- **Rust** (`rustup`)
- **Compiler Windows** (pilih salah satu):
  - **Rust GNU + WinLibs MinGW-w64**:
    ```powershell
    winget install BrechtSanders.WinLibs.POSIX.UCRT
    ```
  - **Rust MSVC + Visual Studio Build Tools** (*Desktop development with C++*):
    ```powershell
    rustup toolchain install stable-x86_64-pc-windows-msvc
    rustup default stable-x86_64-pc-windows-msvc
    ```

### Clone & Install Dependency

```powershell
git clone https://github.com/nesnt/insight.git
cd insight
npm install
```

## Cara Menjalankan & Penggunaan

### 1. Mode Pratinjau Web

```powershell
npm run dev
```

Buka `http://localhost:1420/?window=main` (pratinjau *Floating Overlay* tampil di kanan bawah). Untuk menguji jendela overlay terpisah, buka `http://localhost:1420/?window=overlay`.

> Catatan: Sensor OS, tangkapan layar RAM, SQLite native, system tray, dan aksi tutup tab/aplikasi hanya aktif pada mode desktop Tauri.

### 2. Mode Desktop Native (Tauri v2)

```powershell
npm run tauri dev
```

### 3. Build Produksi (`.exe` & Installer NSIS)

```powershell
npm run tauri build
```

Hasil build berada di:
- Executable langsung: `src-tauri/target/release/focus-assistant.exe`
- Installer Windows: `src-tauri/target/release/bundle/nsis/Lensa Fokus_0.1.0_x64-setup.exe`

### Alur Penggunaan Singkat

1. Buka **Sesi & Daftar Kerja** untuk membuat target kerja dan daftar tugas.
2. Buka **Aturan & Privasi** untuk menambah whitelist, blacklist (mis. `YouTube Shorts`), dan pola privasi.
3. Buka **Pengaturan → AI** jika ingin memakai Gemini, OpenAI, atau Ollama lokal (atau biarkan mode heuristik lokal aktif tanpa API key).
4. Buka **Pengaturan → Izin** untuk mengatur masa toleransi, batas auto-close, dan **Mode Tutup Browser** (`Tab saja` atau `Jendela saja`).
5. Kembali ke **Home** lalu tekan tombol **Play** untuk mulai sesi fokus dan mengaktifkan deteksi aktivitas.
6. Menutup jendela utama (`X`) menyembunyikan dashboard dan overlay ke **system tray**; klik ikon tray untuk membuka kembali atau keluar dari aplikasi.

## Struktur Proyek

```text
src/
  windows/      # Shell Dashboard dan jendela Overlay mandiri
  components/   # Home, Sesi Kerja, Meja Fokus, Aturan, Ringkasan, Pengaturan, Maskot & Loader
  store/        # State global Zustand & sinkronisasi antar jendela
  engine/       # Mesin sesi dan 3-Layer Funnel
  services/     # SQLite/Store persistence, klien AI, dan bridge Tauri
  types/        # Definisi tipe TypeScript
src-tauri/
  src/          # Tracker OS (tracker.rs), tangkapan layar RAM (capture.rs), tray & window (lib.rs)
  icons/        # Ikon aplikasi desktop
public/assets/  # Aset pixel sidebar dan sprite maskot
```
