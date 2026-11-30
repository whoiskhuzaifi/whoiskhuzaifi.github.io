# Design Review: Portofolio Pribadi & 15-Platform Downloader — Utsman Khuzaifi Abdillah

> Diaudit menggunakan `apple-design-skill` (`SKILL.md`, `accessibility.md`, `color.md`, `typography.md`, `layout.md`, `dark-mode.md`, `liquid-glass.md`, `motion.md`, `buttons.md`, `alerts.md`, `loading.md`, `feedback.md`, `entering-data.md`, `writing.md`, dan `code-audit.md`).

### Summary

Website portofolio dan utilitas 15-Platform Downloader milik Utsman Khuzaifi Abdillah dirancang di atas sistem warna gelap berlapis (*Obsidian Black* `#09090B`, *Garuda Crimson* `#E11D48`, dan *Signal Blue* `#2563EB` / `#60A5FA`) yang memenuhi seluruh ambang batas kontras WCAG AA/AAA dan ukuran kontrol sentuh minimum 44×44 px pada perangkat seluler. **Overall rating: Excellent.** Tesis desainnya menyatukan identitas ganda *Mahasiswa PPKn Universitas Pamulang × IT & Bug Hunter* melalui elemen khas **Civic × Cyber Dual-Identity Dossier** di bagian pembuka tanpa mengorbankan keterbacaan maupun kelancaran 60fps.

### Resolved Findings (Ditemukan Saat Audit Kode & Telah Diperbaiki)

1. **[Resolved · High] Ukuran Teks Mikro di Bawah Ambang Minimum 12px (`0.75rem`)**
   - **What**: Lima elemen label sekunder (`index.html:108`, `index.html:314`, `index.html:960`, `assets/js/app.js:1097`, dan `assets/js/app.js:1101`) semula menggunakan ukuran `0.72rem` (`11.5px`) hingga `0.74rem` (`11.8px`).
   - **Why**: `typography.md › Ensuring legibility`: *"Follow the recommended default and minimum text sizes for each platform — iOS, iPadOS default 17 pt, minimum 11 pt."* Pada kepadatan CSS standar web mobile, batas aman setara `Caption 1` adalah `12px` (`0.75rem`).
   - **Fix**: Seluruh teks mikro telah dinaikkan menjadi minimal `0.75rem` (`12px`) dengan bobot `font-medium` / `font-semibold` (tanpa bobot tipis).

2. **[Resolved · High] Penggunaan `backdrop-blur-md` di Dalam Kartu Konten Proyek**
   - **What**: Lencana platform di atas thumbnail YouTube (`assets/js/app.js:458`) sebelumnya menggunakan kelas `backdrop-blur-md` dengan latar tipis di dalam kartu konten.
   - **Why**: `liquid-glass.md › Review checklist`: *"Layer discipline. Glass appears only on floating controls and navigation. Glass on app backgrounds, cards, list rows, or content containers is a defect."* Selain itu, blur di atas foto terang berisiko menurunkan kontras saat pengguna mengaktifkan *Reduce Transparency*.
   - **Fix**: Dihapus dari kartu konten dan diganti dengan pil gelap kontras tinggi `bg-[#09090B]/90 text-[#FB7185] border-[#FB7185]/45` (rasio kontras **> 6.9:1**).

3. **[Resolved · Medium] Penguncian Fokus Papan Ketik (*Focus Trap*) & Safe Area Inset**
   - **What**: Modal diagnostik `#hig-error-modal` sebelumnya mendukung tombol `Esc`, tetapi penekanan `Tab` berulang masih dapat keluar ke elemen di belakang layar modal; posisi toast bawah juga belum memperhitungkan *Home Indicator* layar penuh.
   - **Why**: `accessibility.md › Speech`: *"Let people use the keyboard alone to navigate and interact with your app"*, serta `layout.md › Guides and safe areas`: *"Respecting the safe area is essential to make sure system UI and hardware features like the Dynamic Island don’t obstruct content and controls."*
   - **Fix**: Ditambahkan siklus fokus `Tab` / `Shift+Tab` di `assets/js/app.js` ketika modal terbuka dan `bottom: calc(24px + env(safe-area-inset-bottom, 0px))` pada `.hig-toast` di `assets/css/styles.css`.

### Verified Contrast Matrix (Lens 1: Accessibility)

Seluruh pasangan warna dihitung langsung dari nilai heksadesimal pada kode sumber (`accessibility.md › Vision` & `dark-mode.md › Dark Mode colors`):

| Peran Elemen | Foreground | Surface / Background | Rasio Kontras | Standar HIG / WCAG | Status |
| --- | --- | --- | --- | --- | --- |
| Teks Utama pada Kanvas | `#F4F4F6` | `#09090B` | **18.11 : 1** | ≥ 4.5 : 1 | Lulus (AAA) |
| Teks Utama pada Kartu | `#F4F4F6` | `#121216` | **17.01 : 1** | ≥ 4.5 : 1 | Lulus (AAA) |
| Teks Sekunder pada Kartu | `#B8B8C3` | `#121216` | **9.51 : 1** | ≥ 7.0 : 1 (Target Dark Mode) | Lulus (AAA) |
| Teks Tersier / Placeholder | `#90909E` | `#191920` | **5.55 : 1** | ≥ 4.5 : 1 | Lulus (AA) |
| Label Putih Tombol Utama Merah | `#FFFFFF` | `#E11D48` | **4.70 : 1** | ≥ 4.5 : 1 | Lulus (AA) |
| Label Putih Merah Tua | `#FFFFFF` | `#DC2626` | **4.83 : 1** | ≥ 4.5 : 1 | Lulus (AA) |
| Label Putih Tombol Aksen Biru | `#FFFFFF` | `#2563EB` | **5.17 : 1** | ≥ 4.5 : 1 | Lulus (AA) |
| Teks Aksen Merah pada Kartu | `#FB7185` | `#121216` | **6.94 : 1** | ≥ 4.5 : 1 | Lulus (AA) |
| Teks Link / Aktif Biru pada Kartu | `#60A5FA` | `#121216` | **7.35 : 1** | ≥ 4.5 : 1 | Lulus (AAA) |
| Indikator Sukses Hijau | `#34D399` | `#121216` | **9.72 : 1** | ≥ 4.5 : 1 | Lulus (AAA) |
| Banner Koneksi Lambat (Lag) | `#FDE68A` | `#191920` | **14.04 : 1** | ≥ 4.5 : 1 | Lulus (AAA) |

### Craft Notes & Trade-off Documentation

- **Trade-off Liquid Glass vs Performa 60fps di 15 Kartu Downloader**: Spesifikasi meminta nuansa glassmorphism/Liquid Glass sekaligus kelancaran 60fps di HP dan laptop. Mengacu pada `liquid-glass.md › Where the material belongs` dan `liquid-glass.md:118` (*"`backdrop-filter` over animating content is expensive. Keep glass regions few and small, which is also Apple's rule"*), efek `backdrop-filter: blur(28px–32px) saturate(145%–150%)` diterapkan secara disiplin pada lapisan fungsional melayang (`#main-navbar`, `#hig-error-modal`, dan `#hig-toast`), sementara ke-15 kartu downloader dan 5 kartu proyek menggunakan *Apple Dark Elevated Material* dengan kilau *specular hairline* `1px rgba(255,255,255,0.08)` agar pengguliran di layar ponsel tetap terkunci mulus pada 60fps.
- **Satu Warna Satu Makna (`color.md › Best practices`)**: Merah (`#E11D48` / `#FB7185`) dikhususkan untuk identitas utama dan tombol aksi primer (*Unduh*, *Kirim Pesan*), sedangkan Biru (`#2563EB` / `#60A5FA`) dikhususkan untuk status navigasi aktif, tautan referensi, dan indikator sinkronisasi sistem.

### What Works

- **Ukuran Sentuh Mobile Konsisten (`buttons.md › Best practices`)**: Seluruh tombol `.hig-btn` dan `.hig-input` memiliki `min-height: 46px; min-width: 46px` (melampaui standar minimum 44×44 pt Apple HIG) beserta state tekan taktil `transform: scale(0.965)`.
- **Penanganan Loading, Lag & Pembatalan (`loading.md` & `motion.md`)**: Setiap kolom downloader langsung merender *skeleton shimmer*, beralih otomatis ke status *Koneksi Lambat* setelah 2,4 detik, dan menyediakan tombol **Batal** berbasis `AbortController` agar pengguna memegang kendali penuh (*Agency*).
- **Alert Dialog Informatif Tanpa Menyalahkan Pengguna (`alerts.md` & `writing.md`)**: Pop-up error menghindari kata klise seperti *"Oops!"*, menjelaskan penyebab masalah secara lugas, menyertakan langkah perbaikan, menempatkan tombol *Tutup* di sisi kiri (*leading*) dan aksi utama *Coba Lagi* di sisi kanan (*trailing*), serta mendeteksi otomatis apabila tautan platform tertukar (misalnya tautan YouTube ditempel pada kolom TikTok).
- **Dukungan Aksesibilitas Sistem Penuh (`accessibility.md`)**: Menghormati `prefers-reduced-motion: reduce`, `prefers-reduced-transparency: reduce`, dan `prefers-contrast: more`.
