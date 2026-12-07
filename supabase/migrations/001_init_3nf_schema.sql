-- ==============================================================================
-- MIGRATION 001: SKEMA BASIS DATA 3NF PRODUKSI v3.0 (13 TABEL AKTIF + RATE LIMIT)
-- Sistem Informasi Terpadu Biro Kewirausahaan Universitas Mercu Buana (UMB)
-- ==============================================================================
-- Catatan Migrasi dari v2.x (Prototipe):
-- Jika database Supabase masih memiliki tabel demo v2.x (events/app_users ber-PK text
-- atau tabel intern_members), jalankan terlebih dahulu 000_archive_legacy_v2.sql
-- untuk memindahkan tabel lama ke schema legacy_v2_backup sebelum menjalankan skrip ini.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Trigger helper untuk pembaruan otomatis kolom updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

-- 1. REFERENSI PROGRAM STUDI & FAKULTAS UMB
CREATE TABLE IF NOT EXISTS public.study_programs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    code text UNIQUE NOT NULL,
    name text NOT NULL,
    faculty_name text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. PENGGUNA INTERNAL, APPROVAL SUPER ADMIN & OTORITAS PENANDATANGAN
CREATE TABLE IF NOT EXISTS public.app_users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text UNIQUE,
    username_or_nim text UNIQUE NOT NULL,
    password_hash text NOT NULL,
    password_salt text NOT NULL,
    full_name text NOT NULL,
    nip_or_nim text,
    role text NOT NULL CHECK (role IN ('SUPER_ADMIN', 'ADMIN', 'STAFF', 'INTERN')),
    title text,
    signature_label text,
    can_sign_certificate boolean NOT NULL DEFAULT false,
    approval_status text NOT NULL DEFAULT 'PENDING'
        CHECK (approval_status IN ('PENDING', 'APPROVED', 'REJECTED')),
    approved_by uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    approved_at timestamptz,
    rejection_reason text,
    must_change_password boolean NOT NULL DEFAULT false,
    is_active boolean NOT NULL DEFAULT false,
    session_version integer NOT NULL DEFAULT 1 CHECK (session_version >= 1),
    last_login_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. PROFIL MAHASISWA MAGANG BIRO KWU
CREATE TABLE IF NOT EXISTS public.intern_profiles (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid UNIQUE NOT NULL REFERENCES public.app_users(id) ON DELETE CASCADE,
    nim text UNIQUE NOT NULL,
    study_program_id uuid REFERENCES public.study_programs(id) ON DELETE RESTRICT,
    phone_wa text,
    work_unit text NOT NULL DEFAULT 'Biro Kewirausahaan UMB',
    default_duty text NOT NULL DEFAULT 'GATE_SCANNER'
        CHECK (default_duty IN ('GATE_SCANNER', 'OTS_DESK', 'PROJECTOR_OP', 'LOGISTICS')),
    cohort_period text,
    mentor_user_id uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- 4. DATA MASTER PESERTA SEMINAR / ACARA
CREATE TABLE IF NOT EXISTS public.participants (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    nim text UNIQUE NOT NULL,
    full_name text NOT NULL,
    email text NOT NULL,
    phone_wa text,
    study_program_id uuid REFERENCES public.study_programs(id) ON DELETE SET NULL,
    class_label text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- 5. TABEL ACARA & SEMINAR (GRATIS PADA RILIS v3.0)
CREATE TABLE IF NOT EXISTS public.events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug text UNIQUE NOT NULL,
    title text NOT NULL,
    category text NOT NULL DEFAULT 'Seminar'
        CHECK (category IN ('Seminar', 'Workshop', 'Lomba', 'Meetup', 'Expo', 'Pelatihan')),
    format text NOT NULL DEFAULT 'Offline'
        CHECK (format IN ('Offline', 'Online', 'Hybrid')),
    description text NOT NULL DEFAULT '',
    speaker_name text NOT NULL,
    speaker_role text NOT NULL DEFAULT '',
    location_name text NOT NULL,
    maps_url text,
    banner_url text,
    organizer_name text NOT NULL DEFAULT 'Biro Pengelolaan Kewirausahaan Universitas Mercu Buana',
    event_date date NOT NULL,
    start_time time NOT NULL,
    end_time time NOT NULL,
    quota integer NOT NULL CHECK (quota > 0),
    registered_count integer NOT NULL DEFAULT 0,
    price_type text NOT NULL DEFAULT 'GRATIS' CHECK (price_type IN ('GRATIS')),
    price_amount integer NOT NULL DEFAULT 0 CHECK (price_amount = 0),
    is_registration_open boolean NOT NULL DEFAULT true,
    checkin_mode text NOT NULL DEFAULT 'HYBRID'
        CHECK (checkin_mode IN ('GATEKEEPER', 'PROJECTOR', 'HYBRID')),
    checkout_mode text NOT NULL DEFAULT 'PROJECTOR'
        CHECK (checkout_mode IN ('GATEKEEPER', 'PROJECTOR', 'HYBRID')),
    is_checkin_open boolean NOT NULL DEFAULT false,
    is_checkout_open boolean NOT NULL DEFAULT false,
    class_fasttrack_code_hash text,
    totp_secret_encrypted text NOT NULL,
    cert_number_prefix text NOT NULL,
    cert_seq_counter integer NOT NULL DEFAULT 0 CHECK (cert_seq_counter >= 0),
    signer_user_id uuid REFERENCES public.app_users(id) ON DELETE RESTRICT,
    pic_user_id uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    created_by uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT chk_events_registered_quota CHECK (registered_count >= 0 AND registered_count <= quota),
    CONSTRAINT chk_events_time_order CHECK (end_time > start_time)
);

-- 6. PENUGASAN PANITIA MAGANG PER ACARA
CREATE TABLE IF NOT EXISTS public.event_committees (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    intern_id uuid NOT NULL REFERENCES public.intern_profiles(id) ON DELETE CASCADE,
    duty_role text NOT NULL CHECK (duty_role IN ('GATE_SCANNER', 'OTS_DESK', 'PROJECTOR_OP', 'LOGISTICS')),
    shift_note text,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (event_id, intern_id)
);

-- 7. PENDAFTARAN PESERTA, E-TIKET & STATUS PRESENSI 2-TAHAP
CREATE TABLE IF NOT EXISTS public.event_registrations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    participant_id uuid NOT NULL REFERENCES public.participants(id) ON DELETE RESTRICT,
    reg_source text NOT NULL DEFAULT 'SELF_REG'
        CHECK (reg_source IN ('SELF_REG', 'BULK_IMPORT', 'OTS_WALKIN', 'CLASS_CODE')),
    registration_status text NOT NULL DEFAULT 'CONFIRMED'
        CHECK (registration_status IN ('CONFIRMED', 'CANCELLED')),
    ticket_token_hash text UNIQUE NOT NULL,
    ticket_public_code text UNIQUE NOT NULL,
    bound_device_hash text,
    check_in_at timestamptz,
    check_in_method text CHECK (check_in_method IN ('SCANNER', 'DYNAMIC_QR', 'DYNAMIC_PIN', 'OTS_MANUAL')),
    checked_in_by_user_id uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    check_out_at timestamptz,
    check_out_method text CHECK (check_out_method IN ('SCANNER', 'DYNAMIC_QR', 'DYNAMIC_PIN', 'OTS_MANUAL')),
    checked_out_by_user_id uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (event_id, participant_id),
    CONSTRAINT chk_reg_checkout_after_checkin CHECK (
        check_out_at IS NULL OR (check_in_at IS NOT NULL AND check_out_at >= check_in_at)
    )
);

-- 8. LOG AUDIT KEHADIRAN & PEMINDAIAN QR
CREATE TABLE IF NOT EXISTS public.attendance_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    registration_id uuid NOT NULL REFERENCES public.event_registrations(id) ON DELETE CASCADE,
    event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    phase text NOT NULL CHECK (phase IN ('IN', 'OUT')),
    method text NOT NULL CHECK (method IN ('SCANNER', 'DYNAMIC_QR', 'DYNAMIC_PIN', 'OTS_MANUAL')),
    actor_user_id uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    ip_hash text,
    user_agent text,
    scanned_at timestamptz NOT NULL DEFAULT now()
);

-- 9. EVALUASI KEGIATAN PESERTA
CREATE TABLE IF NOT EXISTS public.event_feedbacks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    registration_id uuid UNIQUE NOT NULL REFERENCES public.event_registrations(id) ON DELETE CASCADE,
    rating_speaker smallint NOT NULL CHECK (rating_speaker BETWEEN 1 AND 5),
    rating_material smallint NOT NULL CHECK (rating_material BETWEEN 1 AND 5),
    rating_venue smallint NOT NULL CHECK (rating_venue BETWEEN 1 AND 5),
    comment text NOT NULL CHECK (length(trim(comment)) > 0),
    submitted_at timestamptz NOT NULL DEFAULT now()
);

-- 10. E-SERTIFIKAT RESMI & SNAPSHOT PENANDATANGAN
CREATE TABLE IF NOT EXISTS public.certificates (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    registration_id uuid UNIQUE NOT NULL REFERENCES public.event_registrations(id) ON DELETE CASCADE,
    event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE RESTRICT,
    serial_sequence integer NOT NULL CHECK (serial_sequence > 0),
    certificate_number text UNIQUE NOT NULL,
    verification_code text UNIQUE NOT NULL,
    signer_name_snapshot text NOT NULL,
    signer_nip_snapshot text,
    signer_title_snapshot text NOT NULL,
    skp_points numeric(4,2) NOT NULL DEFAULT 2.00 CHECK (skp_points >= 0),
    email_sent_at timestamptz,
    issued_at timestamptz NOT NULL DEFAULT now(),
    is_revoked boolean NOT NULL DEFAULT false,
    UNIQUE (event_id, serial_sequence)
);

-- 11. PAPAN TUGAS KANBAN MAGANG
CREATE TABLE IF NOT EXISTS public.intern_tasks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    assigned_to_intern_id uuid REFERENCES public.intern_profiles(id) ON DELETE SET NULL,
    created_by_user_id uuid NOT NULL REFERENCES public.app_users(id) ON DELETE RESTRICT,
    title text NOT NULL,
    description text NOT NULL DEFAULT '',
    category text NOT NULL DEFAULT 'Operasional'
        CHECK (category IN ('Operasional', 'Event', 'Publikasi', 'Administrasi LPJ')),
    priority text NOT NULL DEFAULT 'MEDIUM'
        CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT')),
    status text NOT NULL DEFAULT 'TODO'
        CHECK (status IN ('TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE')),
    due_at timestamptz,
    attachment_url text,
    deliverable_url text,
    completed_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- 12. BUKU LOGBOOK HARIAN RESMI MAHASISWA MAGANG
CREATE TABLE IF NOT EXISTS public.intern_logbooks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    intern_id uuid NOT NULL REFERENCES public.intern_profiles(id) ON DELETE CASCADE,
    log_date date NOT NULL,
    time_in time,
    time_out time,
    day_type text NOT NULL DEFAULT 'WORK'
        CHECK (day_type IN ('WORK', 'OFF', 'LEAVE', 'WFH')),
    completed_activities text NOT NULL,
    blockers text,
    proof_storage_path text,
    review_status text NOT NULL DEFAULT 'PENDING'
        CHECK (review_status IN ('PENDING', 'APPROVED', 'REVISION')),
    reviewed_by_user_id uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    reviewed_at timestamptz,
    mentor_note text,
    submitted_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (intern_id, log_date),
    CONSTRAINT chk_logbook_time_order CHECK (
        time_out IS NULL OR time_in IS NULL OR time_out >= time_in
    )
);

-- 13. JEJAK AUDIT SISTEM & KEAMANAN (KHUSUS SUPER ADMIN)
CREATE TABLE IF NOT EXISTS public.audit_logs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_user_id uuid REFERENCES public.app_users(id) ON DELETE SET NULL,
    action text NOT NULL,
    entity_type text NOT NULL,
    entity_id text,
    metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
    ip_hash text,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- TABEL INFRASTRUKTUR PEMBATAS LAJU (SERVERLESS-SAFE RATE LIMITING)
CREATE TABLE IF NOT EXISTS public.rate_limit_buckets (
    bucket_key text PRIMARY KEY,
    hit_count integer NOT NULL DEFAULT 1 CHECK (hit_count >= 0),
    window_started_at timestamptz NOT NULL DEFAULT now()
);

-- ==============================================================================
-- TRIGGERS UPDATED_AT
-- ==============================================================================
DROP TRIGGER IF EXISTS trg_app_users_updated_at ON public.app_users;
CREATE TRIGGER trg_app_users_updated_at
    BEFORE UPDATE ON public.app_users
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_intern_profiles_updated_at ON public.intern_profiles;
CREATE TRIGGER trg_intern_profiles_updated_at
    BEFORE UPDATE ON public.intern_profiles
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_participants_updated_at ON public.participants;
CREATE TRIGGER trg_participants_updated_at
    BEFORE UPDATE ON public.participants
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_events_updated_at ON public.events;
CREATE TRIGGER trg_events_updated_at
    BEFORE UPDATE ON public.events
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_intern_tasks_updated_at ON public.intern_tasks;
CREATE TRIGGER trg_intern_tasks_updated_at
    BEFORE UPDATE ON public.intern_tasks
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_intern_logbooks_updated_at ON public.intern_logbooks;
CREATE TRIGGER trg_intern_logbooks_updated_at
    BEFORE UPDATE ON public.intern_logbooks
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ==============================================================================
-- INDEXING PRODUKSI
-- ==============================================================================
CREATE UNIQUE INDEX IF NOT EXISTS idx_app_users_email_lower
    ON public.app_users (lower(email)) WHERE email IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_app_users_username_lower
    ON public.app_users (lower(username_or_nim));
CREATE INDEX IF NOT EXISTS idx_app_users_approval_role
    ON public.app_users (approval_status, role, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_intern_profiles_nim
    ON public.intern_profiles (nim);
CREATE INDEX IF NOT EXISTS idx_participants_nim
    ON public.participants (nim);

CREATE INDEX IF NOT EXISTS idx_events_date_category
    ON public.events (event_date DESC, category);

CREATE INDEX IF NOT EXISTS idx_registrations_event_created
    ON public.event_registrations (event_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_registrations_participant
    ON public.event_registrations (participant_id);
CREATE INDEX IF NOT EXISTS idx_registrations_public_code
    ON public.event_registrations (ticket_public_code);
CREATE INDEX IF NOT EXISTS idx_registrations_token_hash
    ON public.event_registrations (ticket_token_hash);

CREATE INDEX IF NOT EXISTS idx_attendance_logs_reg_scanned
    ON public.attendance_logs (registration_id, scanned_at DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_logs_event
    ON public.attendance_logs (event_id, scanned_at DESC);

CREATE INDEX IF NOT EXISTS idx_certificates_verification_code
    ON public.certificates (lower(verification_code));
CREATE INDEX IF NOT EXISTS idx_certificates_number
    ON public.certificates (lower(certificate_number));
CREATE INDEX IF NOT EXISTS idx_certificates_event_issued
    ON public.certificates (event_id, issued_at DESC);

CREATE INDEX IF NOT EXISTS idx_intern_tasks_assignee_status
    ON public.intern_tasks (assigned_to_intern_id, status);
CREATE INDEX IF NOT EXISTS idx_intern_logbooks_intern_date
    ON public.intern_logbooks (intern_id, log_date DESC);
CREATE INDEX IF NOT EXISTS idx_intern_logbooks_review_status
    ON public.intern_logbooks (review_status, log_date DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created
    ON public.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_actor
    ON public.audit_logs (actor_user_id, created_at DESC);
