# DESIGN.md: Lensa Fokus (Smart Context Focus Assistant)

## Design Read & Dials

Reading this as: aplikasi desktop pendamping fokus kontekstual & Pomodoro untuk pekerja independen, dengan gaya visual **Warm Paper & Night Desk** yang minim teks dan mengutamakan ikon/penanda, dial `ENERGY 1 / RHYTHM 2 / MOTION 1`.

- **ENERGY 1 (Tenang):** Antarmuka berjalan seharian tanpa bising visual atau paragraf penjelas yang menumpuk.
- **RHYTHM 2 (Konsisten dengan variasi fungsional):** Halaman `Home` memisahkan jam Pomodoro melingkar di kiri dari daftar tugas di kanan, sementara `Aturan & Privasi` memakai papan Kanban 3 kolom dan `Meja Fokus` memakai tabel log teragregasi.
- **MOTION 1 (Minimal & Fungsional):** Transisi pendek hanya untuk perubahan state aktif (hover, focus ring, progres bar, dan ring Pomodoro); berhenti penuh saat `prefers-reduced-motion: reduce`.

## Alasan Keputusan Visual (R-31)

- **Palet Warna:** Tema terang *Warm Paper* (`#F7F4EF`, permukaan `#FFFFFF`, aksen `#2D5A43`) dan gelap *Night Desk* (`#141210`, permukaan `#1C1916`, aksen `#63B98A` / tombol `#2E6F4E`) menjaga kenyamanan mata jangka panjang dengan 1 warna aksen utama per mode.
- **Teks Muted Dipertegas:** `#635E58` pada tema terang dipakai agar rasio kontras tetap lulus WCAG AA (>= 4.5:1) di atas `#F7F4EF` dan `#FFFFFF` (sebelumnya `#78716C` di `#F7F4EF` = 4.37:1).
- **Minim Teks / Icon-First:** Label panjang, subjudul berulang, dan paragraf pengantar dipangkas menjadi ikon relevan, penanda status, dan tooltip/`aria-label` agar mata langsung menangkap state penting.
- **Tipografi:** `Bricolage Grotesque` untuk judul pendek yang berkarakter, `DM Sans` untuk antarmuka, dan `JetBrains Mono` (`tabular-nums`) khusus untuk timer, metrik durasi, token, dan nama proses.
- **Navigasi:** *Slim Icon Rail* 64px di desktop menjaga ruang kerja tetap lega dengan indikator garis vertikal aktif, tooltip saat hover/focus, dan laci seluler responsif.
- **Bayangan & Radius:** Elemen utama duduk rata dengan pembatas `--border-hairline`; bayangan dipakai khusus pada elemen yang melayang (*Floating Overlay*, modal, *flyout* menu).
