-- ==============================================================================
-- SKEMA BASIS DATA SUPABASE - BIRO KEWIRAUSAHAAN UNIVERSITAS MERCU BUANA (UMB)
-- Generated for Project KWH Portal
-- ==============================================================================

-- 1. TABEL EVENTS (ACARA & SEMINAR - V2)
-- Note on totp_secret: Dynamic QR verification (/api/presence/verify) validates totp_secret on the server.
-- A public-safe view (public.events_public_catalog) is also provided below without totp_secret.
CREATE TABLE IF NOT EXISTS public.events (
    id text PRIMARY KEY,
    slug text UNIQUE NOT NULL,
    title text NOT NULL,
    speaker_name text,
    speaker_role text,
    location_name text,
    event_date text,
    start_time text,
    end_time text,
    quota integer DEFAULT 250,
    checkin_mode text DEFAULT 'HYBRID',
    checkout_mode text DEFAULT 'PROJECTOR',
    is_checkin_open boolean DEFAULT true,
    is_checkout_open boolean DEFAULT true,
    class_fasttrack_code text,
    totp_secret text,
    cert_number_prefix text,
    description text,
    category text DEFAULT 'Seminar',
    format text DEFAULT 'Offline',
    price_type text DEFAULT 'GRATIS',
    price_amount integer DEFAULT 0,
    maps_url text,
    pic_name text,
    pic_phone text,
    banner_url text,
    organizer_name text,
    created_at timestamptz DEFAULT now()
);

-- Public-safe catalog view excluding totp_secret
CREATE OR REPLACE VIEW public.events_public_catalog AS
SELECT
    id, slug, title, speaker_name, speaker_role, location_name,
    event_date, start_time, end_time, quota, checkin_mode, checkout_mode,
    is_checkin_open, is_checkout_open, class_fasttrack_code, cert_number_prefix,
    description, category, format, price_type, price_amount, maps_url,
    pic_name, pic_phone, banner_url, organizer_name, created_at
FROM public.events;

-- 2. TABEL INTERN_MEMBERS (TIM MAHASISWA MAGANG BIRO KWU)
CREATE TABLE IF NOT EXISTS public.intern_members (
    id text PRIMARY KEY,
    nim text UNIQUE NOT NULL,
    full_name text NOT NULL,
    initials text,
    hue_bg text,
    hue_ink text,
    email text,
    phone_wa text,
    study_program text,
    faculty text,
    work_unit text,
    duty_role text,
    shift_note text,
    created_at timestamptz DEFAULT now()
);

-- 3. TABEL INTERN_TASKS (PAPAN TUGAS KANBAN MAGANG)
CREATE TABLE IF NOT EXISTS public.intern_tasks (
    id text PRIMARY KEY,
    assigned_to_id text REFERENCES public.intern_members(id) ON DELETE SET NULL,
    created_by text,
    title text NOT NULL,
    description text,
    category text,
    priority text DEFAULT 'MEDIUM',
    status text DEFAULT 'TODO',
    due_date text,
    attachment_url text,
    deliverable_url text,
    completed_at timestamptz,
    created_at timestamptz DEFAULT now()
);

-- 4. TABEL INTERN_LOGBOOKS (BUKU LOGBOOK HARIAN RESMI UMB)
CREATE TABLE IF NOT EXISTS public.intern_logbooks (
    id text PRIMARY KEY,
    intern_id text REFERENCES public.intern_members(id) ON DELETE CASCADE,
    log_date text NOT NULL,
    time_in text,
    time_out text,
    day_type text DEFAULT 'WORK',
    completed_activities text,
    blockers text,
    proof_url text,
    review_status text DEFAULT 'PENDING',
    paraf_by text,
    mentor_note text,
    submitted_at timestamptz DEFAULT now()
);

-- 5. TABEL EVENT_REGISTRATIONS (PESERTA, E-TIKET & PRESENSI AUDITORIUM)
CREATE TABLE IF NOT EXISTS public.event_registrations (
    id text PRIMARY KEY,
    event_id text REFERENCES public.events(id) ON DELETE CASCADE,
    participant_nim text NOT NULL,
    participant_name text NOT NULL,
    participant_email text NOT NULL,
    participant_phone text,
    participant_class text,
    reg_source text DEFAULT 'SELF_REG',
    ticket_qr_token text NOT NULL,
    check_in_at timestamptz,
    check_in_method text,
    checked_in_by_intern_id text,
    check_out_at timestamptz,
    check_out_method text,
    device_fingerprint text,
    feedback jsonb,
    certificate jsonb,
    created_at timestamptz DEFAULT now()
);

-- 6. TABEL APP_USERS (PENGGUNA & MANAJEMEN ROLE INTERNAL)
CREATE TABLE IF NOT EXISTS public.app_users (
    id text PRIMARY KEY,
    email text UNIQUE,
    username_or_nim text UNIQUE NOT NULL,
    password_hash text NOT NULL,
    password_salt text NOT NULL,
    full_name text NOT NULL,
    role text NOT NULL CHECK (role IN ('ADMIN', 'STAFF', 'INTERN')),
    title text,
    intern_id text REFERENCES public.intern_members(id) ON DELETE SET NULL,
    is_active boolean DEFAULT true,
    last_login_at timestamptz,
    created_at timestamptz DEFAULT now(),
    updated_at timestamptz DEFAULT now()
);

-- INDEXING UNTUK KECEPATAN SCANNER & PENCARIAN
CREATE INDEX IF NOT EXISTS idx_reg_ticket_token ON public.event_registrations(ticket_qr_token);
CREATE INDEX IF NOT EXISTS idx_reg_nim ON public.event_registrations(participant_nim);
CREATE INDEX IF NOT EXISTS idx_reg_event ON public.event_registrations(event_id);
CREATE INDEX IF NOT EXISTS idx_logbook_intern ON public.intern_logbooks(intern_id);
CREATE INDEX IF NOT EXISTS idx_logbook_date ON public.intern_logbooks(log_date);
CREATE INDEX IF NOT EXISTS idx_users_username ON public.app_users(username_or_nim);
CREATE INDEX IF NOT EXISTS idx_users_email ON public.app_users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON public.app_users(role);

-- AKTIFKAN ROW LEVEL SECURITY (RLS)
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.intern_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.intern_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.intern_logbooks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;

-- LEAST-PRIVILEGE RLS POLICIES
-- 1) events: SELECT allowed for anon, authenticated; INSERT/UPDATE/DELETE restricted to authenticated, service_role
DROP POLICY IF EXISTS "Public full access events" ON public.events;
DROP POLICY IF EXISTS "Public read events" ON public.events;
DROP POLICY IF EXISTS "Staff manage events" ON public.events;
CREATE POLICY "Public read events"
    ON public.events
    FOR SELECT
    TO anon, authenticated
    USING (true);
CREATE POLICY "Staff manage events"
    ON public.events
    FOR ALL
    TO authenticated, service_role
    USING (true)
    WITH CHECK (true);

-- 2) intern_members: SELECT allowed for anon, authenticated; INSERT/UPDATE/DELETE restricted to authenticated, service_role
DROP POLICY IF EXISTS "Public full access intern_members" ON public.intern_members;
DROP POLICY IF EXISTS "Public read intern_members" ON public.intern_members;
DROP POLICY IF EXISTS "Staff manage intern_members" ON public.intern_members;
CREATE POLICY "Public read intern_members"
    ON public.intern_members
    FOR SELECT
    TO anon, authenticated
    USING (true);
CREATE POLICY "Staff manage intern_members"
    ON public.intern_members
    FOR ALL
    TO authenticated, service_role
    USING (true)
    WITH CHECK (true);

-- 3) intern_tasks: SELECT allowed for anon, authenticated; INSERT/UPDATE/DELETE restricted to authenticated, service_role
DROP POLICY IF EXISTS "Public full access intern_tasks" ON public.intern_tasks;
DROP POLICY IF EXISTS "Public read intern_tasks" ON public.intern_tasks;
DROP POLICY IF EXISTS "Staff and intern manage intern_tasks" ON public.intern_tasks;
CREATE POLICY "Public read intern_tasks"
    ON public.intern_tasks
    FOR SELECT
    TO anon, authenticated
    USING (true);
CREATE POLICY "Staff and intern manage intern_tasks"
    ON public.intern_tasks
    FOR ALL
    TO authenticated, service_role
    USING (true)
    WITH CHECK (true);

-- 4) intern_logbooks: SELECT allowed for anon, authenticated; INSERT/UPDATE/DELETE restricted to authenticated, service_role
DROP POLICY IF EXISTS "Public full access intern_logbooks" ON public.intern_logbooks;
DROP POLICY IF EXISTS "Public read intern_logbooks" ON public.intern_logbooks;
DROP POLICY IF EXISTS "Staff and intern manage intern_logbooks" ON public.intern_logbooks;
CREATE POLICY "Public read intern_logbooks"
    ON public.intern_logbooks
    FOR SELECT
    TO anon, authenticated
    USING (true);
CREATE POLICY "Staff and intern manage intern_logbooks"
    ON public.intern_logbooks
    FOR ALL
    TO authenticated, service_role
    USING (true)
    WITH CHECK (true);

-- 5) event_registrations: SELECT & constrained INSERT/UPDATE for self-registration/evaluation, DELETE restricted to authenticated, service_role
DROP POLICY IF EXISTS "Public full access event_registrations" ON public.event_registrations;
DROP POLICY IF EXISTS "Public read event_registrations" ON public.event_registrations;
DROP POLICY IF EXISTS "Public insert event_registrations" ON public.event_registrations;
DROP POLICY IF EXISTS "Public update attendance and feedback" ON public.event_registrations;
DROP POLICY IF EXISTS "Staff manage event_registrations" ON public.event_registrations;
CREATE POLICY "Public read event_registrations"
    ON public.event_registrations
    FOR SELECT
    TO anon, authenticated
    USING (true);
CREATE POLICY "Public insert event_registrations"
    ON public.event_registrations
    FOR INSERT
    TO anon, authenticated
    WITH CHECK (length(participant_nim) > 0 AND length(ticket_qr_token) > 0);
CREATE POLICY "Public update attendance and feedback"
    ON public.event_registrations
    FOR UPDATE
    TO anon, authenticated
    USING (true)
    WITH CHECK (length(participant_nim) > 0 AND length(ticket_qr_token) > 0);
CREATE POLICY "Staff manage event_registrations"
    ON public.event_registrations
    FOR DELETE
    TO authenticated, service_role
    USING (true);

-- 6) app_users: strictly locked to service_role (no anon SELECT)
DROP POLICY IF EXISTS "Public read user auth info" ON public.app_users;
DROP POLICY IF EXISTS "Allow full access users" ON public.app_users;
DROP POLICY IF EXISTS "Service role full access app_users" ON public.app_users;
CREATE POLICY "Service role full access app_users"
    ON public.app_users
    FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- 7. SETUP STORAGE UNTUK BUKTI DOKUMENTASI LOGBOOK MAGANG
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'logbook-proofs',
    'logbook-proofs',
    true,
    10485760,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE SET public = true;

DROP POLICY IF EXISTS "Public read logbook proofs" ON storage.objects;
CREATE POLICY "Public read logbook proofs" ON storage.objects
    FOR SELECT USING (bucket_id = 'logbook-proofs');

DROP POLICY IF EXISTS "Allow uploads to logbook proofs" ON storage.objects;
CREATE POLICY "Allow uploads to logbook proofs" ON storage.objects
    FOR INSERT WITH CHECK (bucket_id = 'logbook-proofs');

DROP POLICY IF EXISTS "Allow update to logbook proofs" ON storage.objects;
CREATE POLICY "Allow update to logbook proofs" ON storage.objects
    FOR UPDATE USING (bucket_id = 'logbook-proofs');

-- 8. SETUP REALTIME REPLICATION SUPABASE
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'events'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.events;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'intern_tasks'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.intern_tasks;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'intern_logbooks'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.intern_logbooks;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables 
        WHERE pubname = 'supabase_realtime' AND tablename = 'event_registrations'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.event_registrations;
    END IF;
END $$;

-- ==============================================================================
-- SEED DATA (DATA AWAL LENGKAP)
-- ==============================================================================

-- SEED EVENTS
INSERT INTO public.events (id, slug, title, speaker_name, speaker_role, location_name, event_date, start_time, end_time, quota, checkin_mode, checkout_mode, is_checkin_open, is_checkout_open, class_fasttrack_code, totp_secret, cert_number_prefix, description, category, format, price_type, price_amount, maps_url, pic_name, pic_phone, banner_url, organizer_name)
VALUES ('evt-umb-01', 'seminar-wirausaha-muda-umb-2026', 'Seminar Kewirausahaan: Validasi Ide Bisnis & Strategi Go-To-Market Mahasiswa', 'Dr. Hendra Wijaya, M.M. & Rian Pramudya (Founder Kopi Nusantara)', 'Dosen Kewirausahaan UMB & Praktisi Inkubator', 'Auditorium Gedung Rektorat Lt. 4, Kampus Meruya UMB', '2026-11-10', '08:30 WIB', '12:00 WIB', 250, 'HYBRID', 'PROJECTOR', true, true, 'KWU-UMB-A', 'MERCU-BUANA-KWU-SECRET-2026', 'SERT-SEM/BKWU-UMB/XI/2026', 'Seminar Nasional Kewirausahaan Mahasiswa Universitas Mercu Buana edisi November 2026. Membahas fundamental validasi ide bisnis digital, perancangan prototipe awal, model lean canvas, serta strategi penetrasi pasar (Go-To-Market) bagi wirausahawan pemula kampus.', 'Seminar', 'Offline', 'GRATIS', 0, 'https://maps.google.com/?q=Universitas+Mercu+Buana+Meruya+Jakarta+Barat', 'Harjuna Adi Putra (Staff KWU)', '081288901120', '', 'Biro Pengelolaan Kewirausahaan Universitas Mercu Buana')
ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, description = EXCLUDED.description, category = EXCLUDED.category, format = EXCLUDED.format;
INSERT INTO public.events (id, slug, title, speaker_name, speaker_role, location_name, event_date, start_time, end_time, quota, checkin_mode, checkout_mode, is_checkin_open, is_checkout_open, class_fasttrack_code, totp_secret, cert_number_prefix, description, category, format, price_type, price_amount, maps_url, pic_name, pic_phone, banner_url, organizer_name)
VALUES ('evt-umb-02', 'workshop-pitch-deck-inkubator-umb', 'Workshop Financial Modeling & Pitch Deck Tenant Mahasiswa UMB', 'Anita Sari, S.E., M.Ak.', 'Mentor Inkubator Bisnis Universitas Mercu Buana', 'Ruang Seminar Gedung D Lt. 2, Kampus Meruya UMB', '2026-11-18', '09:00 WIB', '13:00 WIB', 80, 'GATEKEEPER', 'HYBRID', true, false, 'PITCH-UMB-02', 'MERCU-PITCH-SECRET-2026', 'SERT-WKS/BKWU-UMB/XI/2026', 'Pelatihan intensif penyusunan proyeksi keuangan, unit economics, dan pembuatan slide presentasi pitch deck investor berstandar modal ventura untuk tenant mahasiswa binaan Biro Kewirausahaan UMB.', 'Workshop', 'Offline', 'GRATIS', 0, 'https://maps.google.com/?q=Gedung+D+Universitas+Mercu+Buana+Jakarta', 'Ainah Hasanah (Desk Registrasi)', '081399203314', '', 'Inkubator Bisnis & Kewirausahaan UMB')
ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, description = EXCLUDED.description, category = EXCLUDED.category, format = EXCLUDED.format;
INSERT INTO public.events (id, slug, title, speaker_name, speaker_role, location_name, event_date, start_time, end_time, quota, checkin_mode, checkout_mode, is_checkin_open, is_checkout_open, class_fasttrack_code, totp_secret, cert_number_prefix, description, category, format, price_type, price_amount, maps_url, pic_name, pic_phone, banner_url, organizer_name)
VALUES ('evt-umb-03', 'kompetisi-business-plan-mercubuana-2026', 'Mercu Buana Young Entrepreneur Business Plan Competition 2026', 'Dewan Juri Asosiasi Inkubator Bisnis Indonesia (AIBI)', 'Panelis Juri Eksternal & Kurator Pendanaan', 'Atrium Utama Kampus Meruya & Zoom Hybrid', '2026-11-25', '08:00 WIB', '16:00 WIB', 120, 'HYBRID', 'PROJECTOR', true, false, 'COMP-UMB-2026', 'MERCU-COMP-SECRET-2026', 'SERT-CMP/BKWU-UMB/XI/2026', 'Ajang kompetisi proposal bisnis tahunan antar mahasiswa aktif se-Jabodetabek dengan total hibah pendanaan modal usaha Rp 50.000.000 serta inkubasi langsung dari mitra industri.', 'Lomba', 'Hybrid', 'BERBAYAR', 35000, 'https://maps.google.com/?q=Universitas+Mercu+Buana+Meruya', 'Ravel Setyo Bintoro', '085711409982', '', 'Biro Pengelolaan Kewirausahaan Universitas Mercu Buana')
ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, description = EXCLUDED.description, category = EXCLUDED.category, format = EXCLUDED.format;

-- SEED INTERNS
INSERT INTO public.intern_members (id, nim, full_name, initials, hue_bg, hue_ink, email, phone_wa, study_program, faculty, work_unit, duty_role, shift_note)
VALUES ('int-harjuna', '41823010092', 'Harjuna Adi Putra Wicaksana', 'HA', '#E0F2FE', '#075985', '41823010092@student.mercubuana.ac.id', '081288901120', 'Sistem Informasi S-1', 'Ilmu Komputer', 'Biro Kewirausahaan UMB', 'GATE_SCANNER', 'Staff Biro Kewirausahaan & Meja Registrasi Pintu Utama A')
ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name;
INSERT INTO public.intern_members (id, nim, full_name, initials, hue_bg, hue_ink, email, phone_wa, study_program, faculty, work_unit, duty_role, shift_note)
VALUES ('int-ainah', '43123010416', 'Ainah Hasanah Nurbaiti', 'AH', '#FCE7F3', '#9D174D', '43123010416@student.mercubuana.ac.id', '081399203314', 'Manajemen S-1', 'Ekonomi Dan Bisnis', 'Biro Kewirausahaan UMB', 'OTS_DESK', 'Meja Helpdesk & Registrasi Acara')
ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name;
INSERT INTO public.intern_members (id, nim, full_name, initials, hue_bg, hue_ink, email, phone_wa, study_program, faculty, work_unit, duty_role, shift_note)
VALUES ('int-ravel', '43123010366', 'Ravel Setyo Bintoro', 'RS', '#DCFCE7', '#166534', '43123010366@student.mercubuana.ac.id', '085711409982', 'Manajemen S-1', 'Ekonomi Dan Bisnis', 'Biro Kewirausahaan UMB', 'GATE_SCANNER', 'Operator Pintu & Layar Panggung')
ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name;
INSERT INTO public.intern_members (id, nim, full_name, initials, hue_bg, hue_ink, email, phone_wa, study_program, faculty, work_unit, duty_role, shift_note)
VALUES ('int-indra', '42323010015', 'I Made Indra Lesmana', 'IL', '#E0E7FF', '#1E40AF', '42323010015@student.mercubuana.ac.id', '087882310045', 'Desain Komunikasi Visual S-1', 'Desain dan Seni Kreatif', 'UMB STORE', 'LOGISTICS', 'Merchandise & Publikasi Visual UMB Store')
ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name;

-- SEED TASKS
INSERT INTO public.intern_tasks (id, assigned_to_id, created_by, title, description, category, priority, status, due_date, attachment_url, deliverable_url, completed_at)
VALUES ('tsk-101', 'int-ainah', 'Koordinator Biro KWU', 'Impor daftar mahasiswa Kelas Kewirausahaan A yang dialihkan ke seminar', 'Masukkan daftar 35 mahasiswa dari Dosen Pengampu Pak Hendra ke sistem presensi sebelum pukul 08:30 WIB agar tidak menumpuk di meja OTS.', 'Event', 'URGENT', 'IN_PROGRESS', '2026-11-10T08:30:00', 'https://mercubuana.ac.id/berkas/presensi-kwu-a.xlsx', NULL, NULL)
ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, assigned_to_id = EXCLUDED.assigned_to_id;
INSERT INTO public.intern_tasks (id, assigned_to_id, created_by, title, description, category, priority, status, due_date, attachment_url, deliverable_url, completed_at)
VALUES ('tsk-102', 'int-harjuna', 'Staf Operasional KWU', 'Uji coba kamera scanner pintu masuk Auditorium Rektorat Lt. 4', 'Pastikan pemindaian QR E-Tiket peserta dari 3 HP petugas berjalan lancar dan menolak tiket yang di-scan dua kali.', 'Event', 'HIGH', 'DONE', '2026-11-09T15:00:00', NULL, 'https://drive.google.com/file/d/uji-scanner-umb', '2026-11-09T14:20:00')
ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, assigned_to_id = EXCLUDED.assigned_to_id;
INSERT INTO public.intern_tasks (id, assigned_to_id, created_by, title, description, category, priority, status, due_date, attachment_url, deliverable_url, completed_at)
VALUES ('tsk-103', 'int-indra', 'Staf Kreatif KWU', 'Finalisasi template E-Sertifikat Seminar Wirausaha Muda UMB', 'Sesuaikan posisi koordinat nama peserta dan tanda tangan Kepala Biro Kewirausahaan pada template PDF.', 'Publikasi', 'HIGH', 'IN_REVIEW', '2026-11-09T17:00:00', NULL, 'https://drive.google.com/file/d/template-sertifikat-kwu-2026', NULL)
ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, assigned_to_id = EXCLUDED.assigned_to_id;
INSERT INTO public.intern_tasks (id, assigned_to_id, created_by, title, description, category, priority, status, due_date, attachment_url, deliverable_url, completed_at)
VALUES ('tsk-104', 'int-ravel', 'Koordinator Biro KWU', 'Rekapitulasi data kepuasan peserta Workshop Pitch Deck bulan lalu', 'Unduh file CSV evaluasi dari portal untuk lampiran Laporan Pertanggungjawaban (LPJ) ke Wakil Rektor.', 'Administrasi LPJ', 'MEDIUM', 'TODO', '2026-11-10T16:00:00', NULL, NULL, NULL)
ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, assigned_to_id = EXCLUDED.assigned_to_id;
INSERT INTO public.intern_tasks (id, assigned_to_id, created_by, title, description, category, priority, status, due_date, attachment_url, deliverable_url, completed_at)
VALUES ('tsk-105', 'int-ravel', 'Staf Operasional KWU', 'Siapkan koneksi layar proyektor Dynamic QR 20 detik di panggung', 'Pastikan tampilan kode 6 digit terlihat jelas dari baris kursi paling belakang Auditorium.', 'Event', 'HIGH', 'IN_PROGRESS', '2026-11-10T08:00:00', NULL, NULL, NULL)
ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, assigned_to_id = EXCLUDED.assigned_to_id;
INSERT INTO public.intern_tasks (id, assigned_to_id, created_by, title, description, category, priority, status, due_date, attachment_url, deliverable_url, completed_at)
VALUES ('tsk-106', 'int-ainah', 'Staf Publikasi KWU', 'Broadcast pengingat jadwal check-in ke email pendaftar reguler', 'Ingatkan peserta untuk menyiapkan QR tiket sebelum tiba di meja registrasi lantai 4.', 'Publikasi', 'MEDIUM', 'DONE', '2026-11-09T13:00:00', NULL, 'https://drive.google.com/file/d/bukti-broadcast-email', '2026-11-09T12:35:00')
ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title, assigned_to_id = EXCLUDED.assigned_to_id;

-- SEED LOGBOOKS
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-01', 'int-harjuna', '2026-09-01', '08.00', '16.00', 'WORK', '- Membuat TOR Workshop Kewirausahaan "Peluang Usaha MUA dan Peluang Bisnis Bagi Mahasiswa".
- Membuat Form Pendaftaran Workshop.
- Membuat Rundown Workshop KWH 2026', 'Tidak ada kendala', 'https://drive.google.com/file/d/tor-workshop-mua-umb', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-01T16:05:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-02', 'int-harjuna', '2026-09-02', '08.00', '16.00', 'WORK', '- Prepare JEC
- Splitting dan Pembagian Tiket JEC
- Menjaga UMB Store', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-02T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-03', 'int-harjuna', '2026-09-03', '08.00', '16.00', 'WORK', 'Event Jakarta Enterpreneur Conference (JEC) 2026', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-03T16:10:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-04', 'int-harjuna', '2026-09-04', '08.00', '16.00', 'WFH', 'WFH , Memperbaiki PPT Tugas Akhir Aplikatif Proyek Bisnis (TAA-PB)', 'Tidak ada kendala', 'https://drive.google.com/file/d/ppt-taa-pb-umb', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-04T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-05', 'int-harjuna', '2026-09-05', '08.00', '12.00', 'WORK', 'Melanjutkan PPT Tugas Akhir Aplikatif Proyek Bisnis (TAA-PB)', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-05T12:05:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-06', 'int-harjuna', '2026-09-06', '', '', 'OFF', 'Hari Minggu / Libur', '-', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-06T00:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-07', 'int-harjuna', '2026-09-07', '08.00', '16.00', 'WORK', '- Menyelesaikan dan Mengirimkan PPT TAA-PB,
- Membuat Sertifikat Workshop MUA 2026
- Perbaikan Rundown dan TOR Workshop', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-07T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-08', 'int-harjuna', '2026-09-08', '08.00', '16.00', 'WORK', '- Revisi Tor dan Rundown Workshop
- Take Konten UMB Store
- Rekap Database mahsiswa wirausaha', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-08T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-09', 'int-harjuna', '2026-09-09', '08.00', '16.00', 'WORK', '- Membuat Brodcast untuk kegiatan Workshop
- Belanja dan Restock UMB Stoore', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-09T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-10', 'int-harjuna', '2026-09-10', '08.00', '16.00', 'WORK', '- Membuat intinerary KMI Expo', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-10T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-11', 'int-harjuna', '2026-09-11', '08.00', '16.00', 'WFH', 'Work From Home (wfh)', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-11T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-12', 'int-harjuna', '2026-09-12', '08.00', '12.00', 'WORK', 'Menjaga dan Melayani pembeli UMB Store', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-12T12:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-13', 'int-harjuna', '2026-09-13', '', '', 'OFF', 'Hari Minggu / Libur', '-', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-13T00:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-14', 'int-harjuna', '2026-09-14', '08.00', '16.00', 'WORK', 'Menjaga booth KWH Corner dan melayani tenant', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-14T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-15', 'int-harjuna', '2026-09-15', '13.00', '16.00', 'WORK', '- Membuat Rundown Kegiatan Kuliah Tamu Kewirausahaan FDSK
- Membuat konten story instagram live report day 2 Gelar karya ORMAWA', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-15T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-16', 'int-harjuna', '2026-09-16', '08.00', '16.00', 'WORK', '- Membuat intinerary untuk destinasi tempat makan dan perjalan pada Event KMI EXPO 2026
- Mengajukan permohonan pemintaan ATK di BSP
- Memperbaiki Presentasi CRM & Loyalitas Pelanggan', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-16T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-17', 'int-harjuna', '2026-09-17', '08.00', '16.00', 'WORK', '- Memebuat Sertifikat Coaching Clinic : Inkubator Bisnis
- Membeli goody bag untuk UMB Store
- Melayani dan juga Dokumentasi keramaian UMB Store
-Dokumentasi Coaching Clinic dan Membuat Recap Activity Content', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-17T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-18', 'int-harjuna', '2026-09-18', '08.00', '16.00', 'WFH', 'Work From Home (wfh)', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-18T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-19', 'int-harjuna', '2026-09-19', '08.00', '12.00', 'WORK', 'Hari Sabtu , Bimbingan Capstone project', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-19T12:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-20', 'int-harjuna', '2026-09-20', '', '', 'OFF', 'Hari Minggu / Libur', '-', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-20T00:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-21', 'int-harjuna', '2026-09-21', '08.00', '16.00', 'WORK', 'Mendesign X Banner acara : Workshop Kewirausahaan MUA', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-21T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-22', 'int-harjuna', '2026-09-22', '13.00', '16.00', 'WORK', 'Membuat Daftar Hadir untuk kegiatan Kuliah Tamu Kewirausahaan FDSK', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-22T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-23', 'int-harjuna', '2026-09-23', '08.00', '16.00', 'WORK', '- Membuat notulensi dan juga dokumentasi rapat persiapan KMI Expo 2026
- take video konten untuk promosi Workshop Kewirausahaan (MUA)
- Editing dan posting konten ke sosmed Biro Kewirausahaan', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-23T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-24', 'int-harjuna', '2026-09-24', '08.00', '16.00', 'WORK', '- Membuat broadcast pesan di WAG terkait Seminar : UMKM Naik Kelas
- Kuliah Tamu Kewirausahaan : Fakultas Design Seni Kreatif
- Prepare Acara dan Dokumentasi Acara', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-24T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-25', 'int-harjuna', '2026-09-25', '08.00', '16.00', 'WORK', '- Mencetak X banner
- Editing video kegiatan Kuliah tamu', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-25T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-26', 'int-harjuna', '2026-09-26', '08.00', '12.00', 'WORK', '- Melanjutkan editing kegiatan kuliah tamu
- Membuat caption dan posting ke sosmed Biro Kewirausahaan', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-26T12:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-27', 'int-harjuna', '2026-09-27', '', '', 'OFF', 'Hari Minggu / Libur', '-', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-27T00:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-28', 'int-harjuna', '2026-09-28', '08.00', '16.00', 'WORK', '- Design X Banner Seminar 29 Oktober
- Membuat Rundown Seminar', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-28T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-29', 'int-harjuna', '2026-09-29', '08.00', '16.00', 'WORK', 'Mengikuti Workshop Oracle Academy : Learn AI-Powered Oracle APEX Application Development', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-29T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-30', 'int-harjuna', '2026-09-30', '08.00', '16.00', 'WORK', '- Editing konten untuk promosi Workshop MUA
- Posting konten si IG Biro Kewirausahaan', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-09-30T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-31', 'int-harjuna', '2026-10-01', '08.00', '16.00', 'WORK', 'Membuat design Sertifikat untuk kegiatan Seminar 29 Oktober', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-10-01T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-32', 'int-harjuna', '2026-10-02', '08.00', '16.00', 'WFH', 'Work From Home', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-10-02T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-33', 'int-harjuna', '2026-10-03', '08.00', '12.00', 'WORK', '- Revisi Rundown Workshop
- Merapihkan barang UMB Store dari KWH Corner', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-10-03T12:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-34', 'int-harjuna', '2026-10-04', '', '', 'OFF', 'Hari Minggu / Libur', '-', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-10-04T00:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-35', 'int-harjuna', '2026-10-05', '08.00', '16.00', 'WORK', '- Pengajuan Surat Permohonan Kegiatan
- Scan dan FC Surat"
- Mengambil Stiker untuk UMB Store', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-10-05T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-36', 'int-harjuna', '2026-10-06', '08.00', '16.00', 'WORK', '- Membuat laporan kegiatan Kuliah tamu kewirausahaan X FDSK', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-10-06T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-37', 'int-harjuna', '2026-10-07', '08.00', '16.00', 'WORK', '- Membuat daftar hadir Workshop MUA
- Membuat draft informasi Coursera bagi dosen', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-10-07T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-38', 'int-harjuna', '2026-10-08', '08.00', '16.00', 'LEAVE', 'Izin Acara Keluarga', '-', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-10-08T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-39', 'int-harjuna', '2026-10-09', '08.00', '16.00', 'WFH', 'Work From Home', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-10-09T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-40', 'int-harjuna', '2026-10-10', '08.00', '12.00', 'LEAVE', 'Izin Acara Keluarga', '-', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-10-10T12:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-41', 'int-harjuna', '2026-10-11', '', '', 'OFF', 'Hari Minggu / Libur', '-', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-10-11T00:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-42', 'int-harjuna', '2026-10-12', '08.00', '16.00', 'WORK', 'Surat informasi pendaftaran couresera ke grup dosen KWH', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-10-12T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-43', 'int-harjuna', '2026-10-13', '13.00', '16.00', 'WORK', 'Revisi TOR Seminar Kewirausahaan 29 Oktober 2026
Membuat caption untuk seminar 29 oktober 2026', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-10-13T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-h-44', 'int-harjuna', '2026-10-14', '08.00', '16.00', 'WORK', 'Upload pendaftaran Seminar di Instagram biro', 'Tidak ada kendala', '', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', NULL, '2026-10-14T16:00:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-201', 'int-harjuna', '2026-11-09', '08.00', '16.00', 'WORK', 'Menyelesaikan uji coba pemindaian E-Tiket QR untuk 15 sampel tiket mahasiswa dan menyiapkan meja registrasi pintu A.', 'Pencahayaan di koridor kiri agak redup, disarankan kecerahan layar HP peserta dinaikkan saat antre.', 'https://drive.google.com/file/d/log-raka-09nov', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', 'Bagus, tambahkan petunjuk naikkan kontras layar di banner pintu masuk.', '2026-11-09T16:15:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-202', 'int-indra', '2026-11-09', '08.00', '16.00', 'WORK', 'Merapikan layout sertifikat beresolusi tinggi dan mengecek ketepatan nomor seri otomatis.', 'Menunggu konfirmasi gelar terbaru narasumber tamu kedua.', 'https://drive.google.com/file/d/log-fajar-09nov', 'APPROVED', 'Dr. Daru Asih, SE., M.Si', 'Gelar narasumber sudah dikirim via grup staf, silakan langsung pasang.', '2026-11-09T16:30:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-203', 'int-ainah', '2026-11-09', '08.00', '16.00', 'WORK', 'Mengirimkan email pengingat E-Tiket ke seluruh peserta terdaftar dan memverifikasi 3 alamat email yang sempat salah ketik.', 'Tidak ada kendala.', 'https://drive.google.com/file/d/log-aulia-09nov', 'PENDING', NULL, NULL, '2026-11-09T16:42:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;
INSERT INTO public.intern_logbooks (id, intern_id, log_date, time_in, time_out, day_type, completed_activities, blockers, proof_url, review_status, paraf_by, mentor_note, submitted_at)
VALUES ('log-204', 'int-ravel', '2026-11-09', '08.00', '16.00', 'WORK', 'Menguji sinkronisasi timer 20 detik Dynamic QR antara laptop operator panggung dengan HP peserta.', 'Kabel HDMI cadangan di ruang operator perlu diganti.', 'https://drive.google.com/file/d/log-siti-09nov', 'PENDING', NULL, NULL, '2026-11-09T16:50:00')
ON CONFLICT (id) DO UPDATE SET completed_activities = EXCLUDED.completed_activities;

-- SEED REGISTRATIONS
INSERT INTO public.event_registrations (id, event_id, participant_nim, participant_name, participant_email, participant_phone, participant_class, reg_source, ticket_qr_token, check_in_at, check_in_method, checked_in_by_intern_id, check_out_at, check_out_method, device_fingerprint, feedback, certificate, created_at)
VALUES ('reg-01', 'evt-umb-01', '41523010011', 'Bagas Setiawan', '41523010011@student.mercubuana.ac.id', '081210012001', 'Teknik Informatika - Reguler A', 'SELF_REG', 'UMB-TKT|seminar-wirausaha-muda-umb-2026|41523010011|1YES6F', '2026-11-10T08:18:12', 'SCANNER', 'int-harjuna', '2026-11-10T11:52:04', 'DYNAMIC_QR', 'DEV-UMB-901A', '{"ratingSpeaker":5,"ratingMaterial":5,"ratingVenue":4,"comment":"Studi kasus validasi pasar sangat aplikatif untuk tugas kuliah Kewirausahaan 1.","submittedAt":"2026-11-10T11:53:10"}'::jsonb, '{"certificateNumber":"001/SERT-SEM/BKWU-UMB/XI/2026","verificationCode":"UMB-VER-8821A","emailSent":true,"issuedAt":"2026-11-10T11:53:11"}'::jsonb, '2026-11-08T10:15:00')
ON CONFLICT (id) DO UPDATE SET ticket_qr_token = EXCLUDED.ticket_qr_token;
INSERT INTO public.event_registrations (id, event_id, participant_nim, participant_name, participant_email, participant_phone, participant_class, reg_source, ticket_qr_token, check_in_at, check_in_method, checked_in_by_intern_id, check_out_at, check_out_method, device_fingerprint, feedback, certificate, created_at)
VALUES ('reg-02', 'evt-umb-01', '43123010082', 'Putri Wulandari', '43123010082@student.mercubuana.ac.id', '081320023002', 'Manajemen - KWU Kelas A (Alih Kelas)', 'BULK_IMPORT', 'UMB-TKT|seminar-wirausaha-muda-umb-2026|43123010082|SGQP1D', '2026-11-10T08:22:40', 'SCANNER', 'int-ravel', '2026-11-10T11:54:19', 'DYNAMIC_QR', 'DEV-UMB-902B', '{"ratingSpeaker":5,"ratingMaterial":4,"ratingVenue":5,"comment":"Proses absensi QR sangat cepat, kelas kami yang dialihkan mendadak tidak perlu antre kertas.","submittedAt":"2026-11-10T11:55:00"}'::jsonb, '{"certificateNumber":"002/SERT-SEM/BKWU-UMB/XI/2026","verificationCode":"UMB-VER-8822B","emailSent":true,"issuedAt":"2026-11-10T11:55:01"}'::jsonb, '2026-11-10T07:55:00')
ON CONFLICT (id) DO UPDATE SET ticket_qr_token = EXCLUDED.ticket_qr_token;
INSERT INTO public.event_registrations (id, event_id, participant_nim, participant_name, participant_email, participant_phone, participant_class, reg_source, ticket_qr_token, check_in_at, check_in_method, checked_in_by_intern_id, check_out_at, check_out_method, device_fingerprint, feedback, certificate, created_at)
VALUES ('reg-03', 'evt-umb-01', '43123010095', 'Kevin Saputra', '43123010095@student.mercubuana.ac.id', '081530034003', 'Manajemen - KWU Kelas A (Alih Kelas)', 'BULK_IMPORT', 'UMB-TKT|seminar-wirausaha-muda-umb-2026|43123010095|2F1NH9', '2026-11-10T08:25:10', 'OTS_MANUAL', 'int-ainah', NULL, NULL, NULL, NULL, NULL, '2026-11-10T07:55:00')
ON CONFLICT (id) DO UPDATE SET ticket_qr_token = EXCLUDED.ticket_qr_token;
INSERT INTO public.event_registrations (id, event_id, participant_nim, participant_name, participant_email, participant_phone, participant_class, reg_source, ticket_qr_token, check_in_at, check_in_method, checked_in_by_intern_id, check_out_at, check_out_method, device_fingerprint, feedback, certificate, created_at)
VALUES ('reg-04', 'evt-umb-01', '41823010047', 'Zahra Amalia', '41823010047@student.mercubuana.ac.id', '081740045004', 'Sistem Informasi - Reguler B', 'SELF_REG', 'UMB-TKT|seminar-wirausaha-muda-umb-2026|41823010047|295KI0', '2026-11-10T08:27:05', 'SCANNER', 'int-ainah', NULL, NULL, 'DEV-UMB-904D', NULL, NULL, '2026-11-08T14:20:00')
ON CONFLICT (id) DO UPDATE SET ticket_qr_token = EXCLUDED.ticket_qr_token;
INSERT INTO public.event_registrations (id, event_id, participant_nim, participant_name, participant_email, participant_phone, participant_class, reg_source, ticket_qr_token, check_in_at, check_in_method, checked_in_by_intern_id, check_out_at, check_out_method, device_fingerprint, feedback, certificate, created_at)
VALUES ('reg-05', 'evt-umb-01', '43223010104', 'Rizky Ramadhan', '43223010104@student.mercubuana.ac.id', '081850056005', 'Akuntansi - KWU Kelas A (Alih Kelas)', 'CLASS_CODE', 'UMB-TKT|seminar-wirausaha-muda-umb-2026|43223010104|LOCBNO', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, '2026-11-10T08:10:00')
ON CONFLICT (id) DO UPDATE SET ticket_qr_token = EXCLUDED.ticket_qr_token;
INSERT INTO public.event_registrations (id, event_id, participant_nim, participant_name, participant_email, participant_phone, participant_class, reg_source, ticket_qr_token, check_in_at, check_in_method, checked_in_by_intern_id, check_out_at, check_out_method, device_fingerprint, feedback, certificate, created_at)
VALUES ('reg-06', 'evt-umb-01', '44223010063', 'Dinda Permata', '44223010063@student.mercubuana.ac.id', '081960067006', 'Ilmu Komunikasi - Reguler A', 'SELF_REG', 'UMB-TKT|seminar-wirausaha-muda-umb-2026|44223010063|1LWNNE', '2026-11-10T08:19:44', 'SCANNER', 'int-harjuna', '2026-11-10T11:56:30', 'DYNAMIC_QR', 'DEV-UMB-906F', '{"ratingSpeaker":5,"ratingMaterial":5,"ratingVenue":5,"comment":"Sertifikat langsung terbit dan masuk email begitu selesai isi evaluasi.","submittedAt":"2026-11-10T11:57:05"}'::jsonb, '{"certificateNumber":"003/SERT-SEM/BKWU-UMB/XI/2026","verificationCode":"UMB-VER-8823C","emailSent":true,"issuedAt":"2026-11-10T11:57:06"}'::jsonb, '2026-11-07T19:00:00')
ON CONFLICT (id) DO UPDATE SET ticket_qr_token = EXCLUDED.ticket_qr_token;

-- SEED APP_USERS (PBKDF2-SHA512)
INSERT INTO public.app_users (id, email, username_or_nim, password_hash, password_salt, full_name, role, title, is_active)
VALUES (
    'usr-admin-01',
    'daru.asih@kwu-umb.id',
    'daru.asih@kwu-umb.id',
    '01c642e56a8cfd545d36f1879f561b630126ccb31265d960a3b518f550c14c89571088094de96636bd43ab8afa43c3476719f39e0bc0c24dceb5772ffc19fa2f',
    'seed_salt_admin_kwu_2026',
    'Dr. Daru Asih, SE., M.Si',
    'ADMIN',
    'Kepala Biro Kewirausahaan UMB',
    true
)
ON CONFLICT (id) DO UPDATE SET 
    full_name = EXCLUDED.full_name,
    password_hash = EXCLUDED.password_hash,
    password_salt = EXCLUDED.password_salt,
    role = EXCLUDED.role;

INSERT INTO public.app_users (id, email, username_or_nim, password_hash, password_salt, full_name, role, title, is_active)
VALUES (
    'usr-staff-01',
    'staf@kwu-umb.id',
    'staf@kwu-umb.id',
    '0255348291f0864353f2b0113f923f16c8eb6b45bc310736a2e530ff1b0553ab4de5ddb55cabfbe993f902b8401857d3c45392f0e97453c8fe252acfb2e8bdf8',
    'seed_salt_staff_kwu_2026',
    'Hendra Wijaya, S.E., M.M.',
    'STAFF',
    'Koordinator Operasional & Mentor Magang',
    true
)
ON CONFLICT (id) DO UPDATE SET 
    full_name = EXCLUDED.full_name,
    password_hash = EXCLUDED.password_hash,
    password_salt = EXCLUDED.password_salt,
    role = EXCLUDED.role;

INSERT INTO public.app_users (id, email, username_or_nim, password_hash, password_salt, full_name, role, title, intern_id, is_active)
VALUES 
    ('usr-41823010092', '41823010092@student.mercubuana.ac.id', '41823010092', 'd2ec6228756b7aae9c920f344c04ada574f4b0cb7d7f7a4e2235e57619b85085166c0452048be22512b8f38de7dfab51a26868c518578ff1b4185b91fccb2293', 'seed_salt_intern_kwu_2026', 'Harjuna Adi Putra Wicaksana', 'INTERN', 'Staff Magang Operasional', 'int-harjuna', true),
    ('usr-43123010416', '43123010416@student.mercubuana.ac.id', '43123010416', 'd2ec6228756b7aae9c920f344c04ada574f4b0cb7d7f7a4e2235e57619b85085166c0452048be22512b8f38de7dfab51a26868c518578ff1b4185b91fccb2293', 'seed_salt_intern_kwu_2026', 'Ainah Hasanah Nurbaiti', 'INTERN', 'Staff Magang Helpdesk & OTS', 'int-ainah', true),
    ('usr-43123010366', '43123010366@student.mercubuana.ac.id', '43123010366', 'd2ec6228756b7aae9c920f344c04ada574f4b0cb7d7f7a4e2235e57619b85085166c0452048be22512b8f38de7dfab51a26868c518578ff1b4185b91fccb2293', 'seed_salt_intern_kwu_2026', 'Ravel Setyo Bintoro', 'INTERN', 'Staff Magang Operator Panggung', 'int-ravel', true),
    ('usr-42323010015', '42323010015@student.mercubuana.ac.id', '42323010015', 'd2ec6228756b7aae9c920f344c04ada574f4b0cb7d7f7a4e2235e57619b85085166c0452048be22512b8f38de7dfab51a26868c518578ff1b4185b91fccb2293', 'seed_salt_intern_kwu_2026', 'I Made Indra Lesmana', 'INTERN', 'Staff Magang Merchandise UMB Store', 'int-indra', true)
ON CONFLICT (id) DO UPDATE SET 
    full_name = EXCLUDED.full_name,
    password_hash = EXCLUDED.password_hash,
    password_salt = EXCLUDED.password_salt,
    role = EXCLUDED.role;
