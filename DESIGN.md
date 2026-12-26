# DESIGN.md: Lensa Fokus (Smart Context Focus Assistant)

## Design Read & Dials

Reading this as: aplikasi desktop pendamping fokus kontekstual & Pomodoro dengan tema **Refined Pixel Editorial** (terinspirasi `cofounder.co`: dasar *warm stone*, minimal teks, dan aksen *pixel-dither* tajam), dial `ENERGY 1 / RHYTHM 2 / MOTION 1`.

- **ENERGY 1 (Tenang):** Warna netral batu hangat / arang lembut sehingga nyaman dipakai bekerja seharian.
- **RHYTHM 2 (Konsisten dengan variasi fungsional):** *Slim Icon Rail* 64px dengan pemisah *pixel-dither*, halaman `Home` asimetris (timer melingkar vs daftar tugas), papan Kanban 3 kolom, dan tabel log teragregasi.
- **MOTION 1 (Minimal & Fungsional):** Efek tekan mikro pada `.pixel-btn` dan transisi state; berhenti saat `prefers-reduced-motion: reduce`.

## Alasan Keputusan Visual (R-31)

- **Palet Warna (`cofounder.co` inspired):** Terang (`#F5F5F4` / `#FFFFFF`, tinta `#1C1C1C`, muted `#5F5F5A`, aksen hijau `#1F6F4E`); gelap (`#121211` / `#1A1A18`, tinta `#F5F5F4`, muted `#989890`, aksen `#4ADE80`).
- **Tipografi Pixel Terukur:** `Pixelify Sans` untuk judul & angka timer utama, `Silkscreen` untuk aksen mikro/badge/tombol, `DM Sans` agar daftar tugas tetap mudah dipindai, dan `JetBrains Mono` untuk data teknis/log.
- **Motif Pixel Khas:** Garis pemisah *stepped pixel-dither* (`.pixel-dither-edge`), logo geometris 8×8 (`PixelLensMark`), indikator aktif persegi, tombol `.pixel-btn` berbayangan *hard-offset* tipis, dan bar progres bersegmen (`.pixel-bar-fill`).
- **Minim Teks / Icon-First:** Label panjang diganti ikon dengan `aria-label` dan `title` agar antarmuka tetap ringan dan fokus.
