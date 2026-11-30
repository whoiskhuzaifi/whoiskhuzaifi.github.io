# Portofolio Pribadi & 15-Platform Downloader — Utsman Khuzaifi Abdillah

Website portofolio pribadi responsif berbasis **Apple Human Interface Guidelines (`apple-design-skill`)** yang terintegrasi penuh dengan **Supabase (`@supabase/supabase-js`, PostgreSQL RLS, & Edge Functions)** serta **API `freeapi.pro/alldl`**, siap di-deploy langsung ke **GitHub Pages**.

---

## Fitur Utama

1. **Desain Apple HIG + Tema Kustom Hitam–Merah–Biru**:
   - Kanvas *Obsidian Black* (`#09090B`), aksi primer *Garuda Crimson* (`#E11D48` / `#DC2626`), dan aksen status aktif *Signal Blue* (`#2563EB` / `#3B82F6` / `#60A5FA`) yang lulus uji kontras WCAG AA/AAA.
   - Material **Liquid Glass** pada navbar melayang dan pop-up modal, dengan fallback otomatis untuk `prefers-reduced-transparency` dan `prefers-contrast: more`.
2. **Konten Lengkap `Profile.md`**:
   - Hero section + *Civic × Cyber Dual-Identity Dossier* (Mahasiswa PPKn Universitas Pamulang · Kelas `01PPKP001` · NIM `261011500076`).
   - Biodata lengkap & kisah perjalanan belajar IT sejak kelas 4 SD (2015) hingga bangku perkuliahan.
   - Showcase interaktif **5 Proyek Tugas HCDT** (1 YouTube Wawancara MK Pancasila & 4 Instagram Reels Educational Animation) dengan filter mata kuliah.
   - **15-Platform Media Downloader** (`1 platform = 1 kolom mandiri`: TikTok, Instagram, YouTube, Facebook, X/Twitter, Threads, Pinterest, Spotify, SoundCloud, Reddit, Douyin, CapCut, SnackVideo, Bilibili, MediaFire).
   - Bagian khusus **100% Buatan Agent AI Antigravity** (penjelasan bahasa pemrograman & alur rekayasa otomatis).
   - **Kontak, 8 Kartu Sosial Media & Buku Tamu Supabase** (`messages`).
   - **Ucapan Terima Kasih** utuh dan hangat di bagian paling bawah halaman.
3. **Animasi 60fps & Pop-Up Diagnostik Apple HIG**:
   - Entrance motion pembuka, scroll reveal berbasis `IntersectionObserver`, micro-interaction tekan + ripple, skeleton shimmer, indikator koneksi lambat (*lag state* > 2,4 detik) dengan tombol pembatalan (`AbortController`), serta modal error informatif.

---

## Struktur Direktori

```text
Websitedl/
├── .agents/skills/apple-design-skill/   # Skill resmi Apple HIG yang terpasang
├── .github/workflows/deploy-pages.yml   # GitHub Actions auto-deploy ke GitHub Pages
├── assets/
│   ├── css/styles.css                   # Sistem desain Apple HIG, Liquid Glass & animasi 60fps
│   └── js/
│       ├── config.js                    # Konfigurasi SUPABASE_URL & SUPABASE_ANON_KEY
│       ├── data.js                      # Data resmi Profile.md, seed 5 proyek & 15 platform
│       ├── supabase-service.js          # Integrasi @supabase/supabase-js & proxy downloader
│       └── app.js                       # Controller interaksi UI, downloader, guestbook & modal
├── supabase/
│   ├── config.toml                      # Konfigurasi Edge Function (verify_jwt = false)
│   └── functions/alldl-proxy/index.ts   # Supabase Edge Function bebas CORS ke freeapi.pro/api/alldl
├── .env.example                         # Contoh variabel environment & panduan pengisian
├── .nojekyll                            # Penanda statis murni untuk GitHub Pages
├── index.html                           # Halaman utama aplikasi
├── supabase_schema.sql                  # Skema SQL tabel projects, messages, download_logs + RLS
└── AUDIT_APPLE_HIG.md                   # Laporan lengkap audit UI/UX 5-Lensa Apple HIG
```

---

## Panduan Aktivasi Backend Supabase

Konfigurasi URL dan Publishable Key Supabase Anda sudah dipasang di `assets/js/config.js`:
- `SUPABASE_URL`: `https://wigkngmxnmqfkvaattff.supabase.co`
- `SUPABASE_ANON_KEY`: `sb_publishable_oYRIAKGBb7_CYn9Z8Q9aTQ_IctSQquD`

### Langkah 1 — Jalankan Skema SQL & RLS (`supabase_schema.sql`)
1. Buka [Dashboard Supabase Proyek Anda](https://supabase.com/dashboard/project/wigkngmxnmqfkvaattff).
2. Pilih menu **SQL Editor** → **New query**.
3. Salin seluruh isi file `supabase_schema.sql`, tempel ke editor, lalu klik **Run**.
   - Otomatis membuat tabel `projects` (lengkap dengan seed 5 proyek HCDT), `messages` (buku tamu pengunjung), `download_logs` + view `platform_download_stats`, beserta seluruh kebijakan **Row Level Security (RLS)**.

### Langkah 2 — Deploy Supabase Edge Function (`alldl-proxy`) agar Bebas CORS
Agar pemanggilan ke `https://freeapi.pro/api/alldl` dari browser GitHub Pages bebas sepenuhnya dari pemblokiran CORS:
```bash
npx supabase login
npx supabase link --project-ref wigkngmxnmqfkvaattff
npx supabase functions deploy alldl-proxy --no-verify-jwt
```
*(Catatan: bendera `--no-verify-jwt` sudah disiapkan pula di `supabase/config.toml` agar kompatibel penuh dengan kunci format terbaru `sb_publishable_...`).*

---

## Panduan Deploy ke GitHub Pages

Proyek ini dibuat tanpa ketergantungan *build step* wajib sehingga **siap langsung di-push ke GitHub Pages**:

1. Inisialisasi dan unggah ke repositori GitHub Anda (misal `whoiskhuzaifi.github.io` atau `portfolio`):
   ```bash
   git init
   git add .
   git commit -m "feat: portfolio pribadi & 15-platform downloader berbasis Apple HIG"
   git branch -M main
   git remote add origin https://github.com/whoiskhuzaifi/<nama-repo>.git
   git push -u origin main
   ```
2. Di GitHub, buka **Settings → Pages**:
   - Pilih **Source: GitHub Actions** (otomatis memakai `.github/workflows/deploy-pages.yml`), **ATAU**
   - Pilih **Deploy from a branch → `main` / `/ (root)`** (langsung aktif berkat `index.html` dan `.nojekyll`).
