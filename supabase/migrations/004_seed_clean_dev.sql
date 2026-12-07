-- ==============================================================================
-- MIGRATION 004: SEED DATA REFERENSI AWAL BERSIH (TANPA KREDENSIAL LEMAH)
-- Catatan: Akun SUPER_ADMIN diinisialisasi lewat skrip CLI scripts/bootstrap-super-admin.ts,
-- sedangkan akun ADMIN/STAFF/INTERN mendaftar via /daftar-internal dan di-approve SUPER_ADMIN.
-- ==============================================================================

INSERT INTO public.study_programs (code, name, faculty_name)
VALUES
    ('SI-S1', 'Sistem Informasi S-1', 'Ilmu Komputer'),
    ('TI-S1', 'Teknik Informatika S-1', 'Ilmu Komputer'),
    ('MNJ-S1', 'Manajemen S-1', 'Ekonomi dan Bisnis'),
    ('AKT-S1', 'Akuntansi S-1', 'Ekonomi dan Bisnis'),
    ('DKV-S1', 'Desain Komunikasi Visual S-1', 'Desain dan Seni Kreatif'),
    ('ILKOM-S1', 'Ilmu Komunikasi S-1', 'Ilmu Komunikasi'),
    ('PSI-S1', 'Psikologi S-1', 'Psikologi')
ON CONFLICT (code) DO UPDATE SET
    name = EXCLUDED.name,
    faculty_name = EXCLUDED.faculty_name;
