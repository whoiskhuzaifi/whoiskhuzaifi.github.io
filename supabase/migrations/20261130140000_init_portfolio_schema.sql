-- ============================================================================
-- SUPABASE DATABASE SCHEMA & ROW LEVEL SECURITY (RLS)
-- Website Portofolio & 15-Platform Downloader — Utsman Khuzaifi Abdillah
-- ============================================================================
-- Cara menjalankan:
-- 1. Buka Dashboard Supabase: https://supabase.com/dashboard/project/wigkngmxnmqfkvaattff
-- 2. Masuk ke menu "SQL Editor" -> "New query"
-- 3. Tempel seluruh isi file ini, lalu klik "Run"
-- ============================================================================

-- Aktifkan ekstensi UUID jika belum aktif
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- 1. TABEL `projects` (Daftar Hasil Project Tugas Dinamis)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  course TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('YouTube', 'Instagram Reels', 'Web', 'GitHub', 'Lainnya')),
  category_slug TEXT NOT NULL DEFAULT 'umum',
  description TEXT NOT NULL,
  url TEXT NOT NULL,
  thumbnail_url TEXT,
  display_order INTEGER NOT NULL DEFAULT 0,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_projects_order ON public.projects (display_order ASC, created_at DESC);

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

-- Kebijakan RLS: Pengunjung anonim dapat membaca proyek yang dipublikasikan
DROP POLICY IF EXISTS "Public can read published projects" ON public.projects;
CREATE POLICY "Public can read published projects"
  ON public.projects
  FOR SELECT
  TO anon
  USING (is_published = true);

-- Kebijakan RLS: Hanya pengguna terautentikasi (admin) yang dapat mengubah data proyek
DROP POLICY IF EXISTS "Authenticated admin can manage projects" ON public.projects;
CREATE POLICY "Authenticated admin can manage projects"
  ON public.projects
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

-- Seed 5 Proyek Tugas Resmi dari Profile.md (idempotent menggunakan URL unik)
CREATE UNIQUE INDEX IF NOT EXISTS idx_projects_unique_url ON public.projects (url);

INSERT INTO public.projects (title, course, platform, category_slug, description, url, thumbnail_url, display_order)
VALUES
  (
    'Wawancara HCDT MK Pancasila',
    'Mata Kuliah Pancasila',
    'YouTube',
    'pancasila',
    'Dokumentasi video wawancara lapangan berbasis pendekatan Human-Centered Design Thinking (HCDT) pada Mata Kuliah Pancasila.',
    'https://youtu.be/UiROZQNfxYE?si=zS8EF-vAmVddYqjG',
    'https://i.ytimg.com/vi/UiROZQNfxYE/hqdefault.jpg',
    1
  ),
  (
    'Educational Animation HCDT MK Pancasila',
    'Mata Kuliah Pancasila',
    'Instagram Reels',
    'pancasila',
    'Video animasi edukasi singkat berbasis HCDT yang mengemas nilai-nilai Pancasila secara visual dan komunikatif.',
    'https://www.instagram.com/reel/DgUKVRUMnPa/?utm_source=ig_web_copy_link&hvrq=MzRlODBiNWFlZA==&avpt=MzRlODBiNWFlZA==',
    NULL,
    2
  ),
  (
    'Educational Animation HCDT MK Agama',
    'Mata Kuliah Pendidikan Agama',
    'Instagram Reels',
    'agama',
    'Animasi edukatif berbasis HCDT untuk Mata Kuliah Agama yang menyajikan pesan moral dan keagamaan secara ringkas.',
    'https://www.instagram.com/reel/DgUJMN1Mkoe/?utm_source=ig_web_copy_link&jplx=MzRlODBiNWFlZA==&avpt=MzRlODBiNWFlZA==',
    NULL,
    3
  ),
  (
    'Educational Animation HCDT MK Profesi Keguruan — Seri 1',
    'Mata Kuliah Profesi Keguruan',
    'Instagram Reels',
    'keguruan',
    'Karya animasi pembelajaran HCDT tentang etika, peran strategis, dan kompetensi pendidik pada Mata Kuliah Profesi Keguruan.',
    'https://www.instagram.com/reel/DgUHnu6MPxi/?utm_source=ig_web_copy_link&jplx=MzRlODBiNWFlZA==&avpt=MzRlODBiNWFlZA==',
    NULL,
    4
  ),
  (
    'Educational Animation HCDT MK Profesi Keguruan — Seri 2',
    'Mata Kuliah Profesi Keguruan',
    'Instagram Reels',
    'keguruan',
    'Seri lanjutan animasi edukasi HCDT yang mengulas inovasi pengajaran dan dedikasi profesi guru masa kini.',
    'https://www.instagram.com/reel/DgWbGWxhcdy/?utm_source=ig_web_copy_link&avpt=MzRlODBiNWFlZA==',
    NULL,
    5
  )
ON CONFLICT (url) DO NOTHING;

-- ============================================================================
-- 2. TABEL `messages` (Form Kontak / Guestbook Pengunjung)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_name TEXT NOT NULL CHECK (char_length(trim(sender_name)) BETWEEN 2 AND 80),
  sender_contact TEXT CHECK (sender_contact IS NULL OR char_length(sender_contact) <= 120),
  topic TEXT NOT NULL DEFAULT 'Dukungan' CHECK (topic IN ('Dukungan', 'Kolaborasi IT', 'Diskusi Kampus', 'Laporan Bug', 'Lainnya')),
  message TEXT NOT NULL CHECK (char_length(trim(message)) BETWEEN 3 AND 600),
  is_public BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_messages_created_at ON public.messages (created_at DESC);

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- Kebijakan RLS: Pengunjung dapat membaca pesan guestbook yang bersifat publik
DROP POLICY IF EXISTS "Public can read public guestbook messages" ON public.messages;
CREATE POLICY "Public can read public guestbook messages"
  ON public.messages
  FOR SELECT
  TO anon, authenticated
  USING (is_public = true);

-- Kebijakan RLS: Pengunjung dapat mengirim pesan baru dengan validasi panjang karakter
DROP POLICY IF EXISTS "Public can insert guestbook messages" ON public.messages;
CREATE POLICY "Public can insert guestbook messages"
  ON public.messages
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    char_length(trim(sender_name)) BETWEEN 2 AND 80
    AND char_length(trim(message)) BETWEEN 3 AND 600
  );

-- ============================================================================
-- 3. TABEL `download_logs` (Pencatatan Statistik Penggunaan 15 Platform)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.download_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  platform_id TEXT NOT NULL CHECK (char_length(platform_id) BETWEEN 2 AND 40),
  platform_name TEXT NOT NULL CHECK (char_length(platform_name) BETWEEN 2 AND 60),
  status TEXT NOT NULL CHECK (status IN ('success', 'error')),
  source_domain TEXT,
  latency_ms INTEGER CHECK (latency_ms IS NULL OR (latency_ms >= 0 AND latency_ms <= 120000)),
  error_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_download_logs_platform ON public.download_logs (platform_id, created_at DESC);

ALTER TABLE public.download_logs ENABLE ROW LEVEL SECURITY;

-- Kebijakan RLS: Pengunjung dapat mencatat log penggunaan downloader (tanpa menyimpan data sensitif)
DROP POLICY IF EXISTS "Public can insert download logs" ON public.download_logs;
CREATE POLICY "Public can insert download logs"
  ON public.download_logs
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    status IN ('success', 'error')
    AND char_length(platform_id) BETWEEN 2 AND 40
  );

-- Kebijakan RLS: Pengunjung dapat membaca agregasi log penggunaan platform
DROP POLICY IF EXISTS "Public can read download logs" ON public.download_logs;
CREATE POLICY "Public can read download logs"
  ON public.download_logs
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- View ringkasan jumlah unduhan per platform untuk badge statistik real-time
CREATE OR REPLACE VIEW public.platform_download_stats
WITH (security_invoker = true) AS
SELECT
  platform_id,
  COUNT(*) FILTER (WHERE status = 'success') AS success_count,
  COUNT(*) AS total_requests,
  MAX(created_at) AS last_used_at
FROM public.download_logs
GROUP BY platform_id;

GRANT SELECT ON public.platform_download_stats TO anon, authenticated;

-- ============================================================================
-- 4. TABLE PRIVILEGES (Memastikan PostgREST `anon` & `authenticated` memiliki izin akses)
-- ============================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT ON public.projects TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.projects TO authenticated;

GRANT SELECT, INSERT ON public.messages TO anon, authenticated;
GRANT UPDATE, DELETE ON public.messages TO authenticated;

GRANT SELECT, INSERT ON public.download_logs TO anon, authenticated;
GRANT UPDATE, DELETE ON public.download_logs TO authenticated;

