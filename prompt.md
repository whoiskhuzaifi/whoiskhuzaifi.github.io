Gunakan skill `apple-design-skill` (berbasis Apple Human Interface Guidelines) untuk merancang, membangun, dan mengaudit website portofolio pribadi yang responsif dan siap deploy ke GitHub Pages.

Baca seluruh data konten dari file `Profile.md` di direktori ini dan terapkan spesifikasi berikut:

1. DESAIN, WARNA & UI/UX (APPLE HIG + TEMA KUSTOM)
- Palet Warna: Dark mode dominan Hitam (#09090B / #000000) dan Merah (#E11D48 / #DC2626) dengan aksen Biru (#2563EB / #3B82F6) untuk highlight, link, atau status aktif.
- Terapkan prinsip Apple HIG dari `apple-design-skill`: kontras teks yang terukur dan mudah dibaca (aksesibilitas WCAG), tipografi yang tajam dan hierarkis, efek glassmorphism/Liquid Glass pada card dan navbar, serta layout yang bersih di desktop (laptop) maupun mobile (HP).
- Pastikan seluruh komponen interaktif memiliki feedback yang jelas dan tidak terasa seperti template generik.

2. STRUKTUR HALAMAN & KONTEN (AMBIL DARI `Profile.md`)
- Hero Section: Nama (Utsman Khuzaifi Abdillah), status (Mahasiswa PPKn Universitas Pamulang | IT & Bug Hunter), ringkasan singkat, dan tombol navigasi cepat.
- Tentang Saya & Latar Belakang: Biodata lengkap (Tanggal lahir, alamat, universitas, fakultas, prodi, kelas, NIM) dan cerita latar belakang perjalanan belajar IT sejak SD hingga kuliah saat ini.
- Showcase Hasil Project Tugas: Tampilkan 5 proyek (1 YouTube Wawancara HCDT MK Pancasila & 4 Instagram Reels Educational Animation) dalam bentuk card interaktif yang rapi dengan tombol buka langsung.
- Fitur Downloader 15 Platforms:
  - Integrasikan dengan API `freeapi.pro/alldl`.
  - Buat layout khusus dengan aturan: 1 platform = 1 kolom downloader (total 15 kolom/card untuk 15 platform populer seperti TikTok, Instagram, YouTube, Facebook, X/Twitter, Threads, Pinterest, Spotify, SoundCloud, Reddit, Douyin, CapCut, SnackVideo, Bilibili, MediaFire).
  - Setiap kolom memiliki input URL, tombol download, dan indikator status.
- Tentang Website Ini: Tambahkan section khusus yang menjelaskan bahwa website ini 100% dibuat oleh Agent AI Antigravity, lengkap dengan penjelasan bahasa pemrograman/tech stack yang dipakai serta ringkasan proses pembuatannya secara otomatis.
- Kontak & Sosial Media: Tampilkan seluruh link (Instagram, Facebook, Twitter/X, Threads, GitHub, WhatsApp, dan Gmail) dengan ikon yang rapi.
- Ucapan Terima Kasih (Footer / Section Paling Bawah): Tampilkan seluruh teks ucapan terima kasih yang ada di `Profile.md` secara utuh, hangat, dan elegan.

3. ANIMASI & INTERAKSI MENYELURUH
- Entrance Motion: Animasi pembuka yang halus saat pertama kali memasuki website.
- Scroll Animation: Animasi reveal/parallax yang ringan dan mulus saat pengguna men-scroll halaman.
- Feature Click Animation: Micro-interaction (scale, ripple, atau glow) setiap kali tombol, tab, atau card ditekan.
- Loading / Lag State Animation: Buat animasi loading/skeleton/spinner khusus yang halus saat fitur sedang memproses data atau saat koneksi lambat agar pengguna tahu sistem sedang bekerja.
- Error Pop-up Modal: Jika ada fitur yang error (misalnya gagal fetch API downloader, URL tidak valid, atau kendala CORS/jaringan), tampilkan pop-up modal bergaya Apple HIG yang bagus, jelas, dan informatif dengan tombol tutup/coba lagi.

4. TEKNIS & DEPLOYMENT GITHUB PAGES
- Bangun menggunakan HTML, CSS (Tailwind CSS), dan JavaScript modern (atau Vite) yang ringan dan dioptimalkan agar lancar 60fps di HP maupun laptop.
- Pastikan struktur file siap langsung di-push ke GitHub Pages (sertakan konfigurasi yang diperlukan jika menggunakan build tool).
- Setelah selesai membuat kode, lakukan audit UI/UX menggunakan `apple-design-skill` untuk memastikan kontras warna (hitam-merah-biru), ukuran tombol di HP, dan kualitas interaksi sudah optimal, lalu perbaiki jika ada temuan.

5. INTEGRASI BACKEND SUPABASE
- Gunakan `@supabase/supabase-js` untuk menghubungkan frontend GitHub Pages dengan Supabase.
- Simpan konfigurasi `SUPABASE_URL` dan `SUPABASE_ANON_KEY` secara rapi (siapkan file `.env.example` dan panduan pengisiannya).
- Buat **Supabase Edge Function** (misalnya `alldl-proxy`) sebagai perantara untuk memanggil API `freeapi.pro/alldl` agar bebas dari error CORS di browser, lengkap dengan penanganan error yang diteruskan ke pop-up modal.
- Buat file skema SQL (`supabase_schema.sql`) beserta konfigurasi Row Level Security (RLS) untuk fitur:
  1. Tabel `projects` (menyimpan daftar project tugas agar dinamis).
  2. Tabel `messages` (form kontak / guestbook pengunjung agar bisa mengirim pesan langsung dari website).
  3. Tabel `download_logs` (opsional, untuk mencatat jumlah penggunaan tiap platform).

gunakan ini untuk supabase url dan apikey
SUPABASE_URL  https://wigkngmxnmqfkvaattff.supabase.co
SUPABASE_ANON_KEY  sb_publishable_oYRIAKGBb7_CYn9Z8Q9aTQ_IctSQquD