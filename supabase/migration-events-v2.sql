-- ==============================================================================
-- MIGRATION: ENHANCE EVENTS TABLE COLUMNS (PINTUACARA INTEGRATION)
-- Sistem Manajemen Acara Biro Kewirausahaan Universitas Mercu Buana
-- ==============================================================================

-- 1. Tambah Kolom Kategori, Format, dan Skema Biaya
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS category text DEFAULT 'Seminar';
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS format text DEFAULT 'Offline';
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS price_type text DEFAULT 'GRATIS';
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS price_amount numeric DEFAULT 0;

-- 2. Tambah Kolom Deskripsi, Poster, dan Narahubung (PIC)
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS description text;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS banner_url text;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS maps_url text;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS pic_name text;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS pic_phone text;
ALTER TABLE public.events ADD COLUMN IF NOT EXISTS organizer_name text DEFAULT 'Biro Kewirausahaan UMB';

-- 3. Update Nilai Default untuk Event yang Sudah Ada
UPDATE public.events 
SET 
  category = 'Seminar',
  format = 'Offline',
  price_type = 'GRATIS',
  price_amount = 0,
  organizer_name = 'Biro Kewirausahaan UMB',
  description = 'Seminar kewirausahaan resmi Universitas Mercu Buana membekali mahasiswa dengan metode validasi ide bisnis, riset pasar target, dan kesiapan go-to-market.'
WHERE slug = 'seminar-wirausaha-muda-umb-2026';

UPDATE public.events 
SET 
  category = 'Workshop',
  format = 'Offline',
  price_type = 'GRATIS',
  price_amount = 0,
  organizer_name = 'Inkubator Bisnis UMB',
  description = 'Pelatihan penyusunan financial modeling, proyeksi arus kas, dan pembuatan pitch deck investor untuk tenant mahasiswa binaan Biro Kewirausahaan UMB.'
WHERE slug = 'workshop-pitch-deck-inkubator-umb';

