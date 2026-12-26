# DESIGN.md: Lensa Fokus (Smart Context Focus Assistant)

## Design Read & Dials

Reading this as: aplikasi desktop pendamping fokus kontekstual untuk pekerja independen, dengan bahasa visual Calm Tactile Studio (kertas arsip hangat & tinta pekat), dial `ENERGY 1 / RHYTHM 2 / MOTION 2`.

- **ENERGY 1 (Tenang):** Aplikasi berjalan seharian menemani kerja tanpa terasa mengawasi atau menghakimi.
- **RHYTHM 2 (Konsisten dengan variasi fungsional):** Area utama sesi menggunakan komposisi asimetris (deklarasi target kerja + lensa status aktif), dipisahkan dari daftar riwayat log dan panel aturan privasi yang berstruktur tabel/daftar padat.
- **MOTION 2 (Transisi status terarah):** Transisi pegas pendek hanya muncul saat eskalasi asisten berubah tahap (Tahap 1 balon pesan ke Tahap 2 kartu intervensi), tanpa animasi berulang tanpa henti, dan berhenti penuh saat `prefers-reduced-motion: reduce` aktif.

## Alasan Keputusan Visual (Satu Baris per Keputusan, R-31)

- **Palet Warna:** Dasar kertas hangat (`#F6F3EC` terang / `#151412` gelap) dipilih agar layar dashboard terasa seperti buku catatan meja kerja, bukan panel pengawasan korporat.
- **Aksen Tunggal:** Terakota bakar (`#9E3B1B` terang / `#E58560` gelap) dipakai khusus untuk tombol aksi utama sesi dan kartu intervensi Tahap 2 agar perhatian langsung tertuju pada satu titik keputusan.
- **Warna Status Kontekstual:** Hijau lumut (`#1B5E3A` / `#74C696`) dan oker hangat (`#6E3E00` / `#F5C478`) selalu dipasangkan dengan label teks eksplisit dan perubahan bukaan simbol lensa agar tidak bergantung pada warna semata.
- **Tipografi:** Serif editorial (`Georgia`, `Cambria`) untuk judul sesi memberi kesan tenang dan manusiawi, sans-serif (`Segoe UI`, `system-ui` dengan `tabular-nums`) menjaga keterbacaan angka durasi, serta monospace (`Cascadia Mono`, `Consolas`) khusus untuk nama proses aplikasi dan pola aturan filter.
- **Tata Letak:** Hierarki layar dibangun mengelilingi satu keputusan utama pengguna (menetapkan target kerja dan mengoreksi klasifikasi jendela aktif), tanpa deretan kartu statistik generik.
- **Radius Sudut:** Variasi radius terukur (`6px` pada input dan tombol, `10px` pada panel utama, `14px` pada balon mengambang overlay) membedakan kontrol input dari kontainer permukaan.
- **Bayangan (Elevation):** Seluruh panel di dalam Dashboard duduk rata dengan garis batas kontras `>= 3:1`, sedangkan bayangan hanya diberikan pada kartu `Floating Overlay` karena jendela tersebut benar-benar melayang di atas aplikasi OS lain.
- **Motif Identitas & Ikon:** Simbol geometris "Lensa Fokus" (dua cincin konsentris dengan titik poros yang bergeser saat terdistraksi dan menutup saat privasi aktif) menjadi penanda status konsisten di Dashboard dan Overlay tanpa ikon dekoratif generik.

## Verifikasi Kontras WCAG AA (R-25 & Non-Text 3:1)

### Tema Terang (Warm Paper)
- Teks utama `#1C1A17` di atas latar `#F6F3EC`: **15.67:1** (Lulus AA teks normal)
- Teks sekunder `#4F4A42` di atas kartu `#FDFBF7`: **8.50:1** (Lulus AA teks normal)
- Garis batas kontrol `#787166` di atas `#F6F3EC` / `#FDFBF7`: **4.35:1 / 4.67:1** (Lulus 3.0:1 batas komponen)
- Tombol aksen `#9E3B1B` dengan teks `#FFFFFF`: **6.78:1** (Lulus AA teks normal)
- Label fokus `#164A2E` di atas `#E4F0E8`: **8.73:1** (Lulus AA teks normal)
- Label toleransi/intervensi `#6E3E00` di atas `#F7EAD7`: **7.53:1** (Lulus AA teks normal)

### Tema Gelap (Night Desk)
- Teks utama `#F3EFE6` di atas latar `#151412`: **16.04:1** (Lulus AA teks normal)
- Teks sekunder `#BEB7AA` di atas kartu `#1F1D1A`: **8.44:1** (Lulus AA teks normal)
- Garis batas kontrol `#8C8579` di atas `#151412` / `#1F1D1A`: **5.04:1 / 4.60:1** (Lulus 3.0:1 batas komponen)
- Tombol aksen `#E58560` dengan teks `#151412`: **6.89:1** (Lulus AA teks normal)
- Label fokus `#9CE0B8` di atas `#173223`: **9.08:1** (Lulus AA teks normal)
- Label toleransi/intervensi `#F5C478` di atas `#33230E`: **9.41:1** (Lulus AA teks normal)
