-- ==============================================================================
-- MIGRATION 003: ROW LEVEL SECURITY (RLS) KETAT, VIEW PUBLIK & PRIVATE STORAGE
-- Prinsip: Nol akses tulis/baca anonim ke tabel operasional; semua mutasi &
-- pembacaan data sensitif wajib melalui Next.js Route Handlers (service_role).
-- ==============================================================================

-- 1. AKTIFKAN RLS PADA SELURUH TABEL
ALTER TABLE public.study_programs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.intern_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_committees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_feedbacks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.intern_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.intern_logbooks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limit_buckets ENABLE ROW LEVEL SECURITY;

-- 2. HAPUS POLICY LAMA YANG TERLALU PERMISIF
DROP POLICY IF EXISTS "Public full access events" ON public.events;
DROP POLICY IF EXISTS "Public read events" ON public.events;
DROP POLICY IF EXISTS "Staff manage events" ON public.events;

DROP POLICY IF EXISTS "Public full access intern_tasks" ON public.intern_tasks;
DROP POLICY IF EXISTS "Public read intern_tasks" ON public.intern_tasks;
DROP POLICY IF EXISTS "Staff and intern manage intern_tasks" ON public.intern_tasks;

DROP POLICY IF EXISTS "Public full access intern_logbooks" ON public.intern_logbooks;
DROP POLICY IF EXISTS "Public read intern_logbooks" ON public.intern_logbooks;
DROP POLICY IF EXISTS "Staff and intern manage intern_logbooks" ON public.intern_logbooks;

DROP POLICY IF EXISTS "Public full access event_registrations" ON public.event_registrations;
DROP POLICY IF EXISTS "Public read event_registrations" ON public.event_registrations;
DROP POLICY IF EXISTS "Public insert event_registrations" ON public.event_registrations;
DROP POLICY IF EXISTS "Public update attendance and feedback" ON public.event_registrations;
DROP POLICY IF EXISTS "Staff manage event_registrations" ON public.event_registrations;

DROP POLICY IF EXISTS "Public read user auth info" ON public.app_users;
DROP POLICY IF EXISTS "Allow full access users" ON public.app_users;
DROP POLICY IF EXISTS "Service role full access app_users" ON public.app_users;

-- 3. KUNCI SELURUH TABEL KE SERVICE_ROLE SAJA (ZERO DIRECT ANON ACCESS)
DO $$
DECLARE
    tbl text;
    tables text[] := ARRAY[
        'study_programs',
        'app_users',
        'intern_profiles',
        'participants',
        'events',
        'event_committees',
        'event_registrations',
        'attendance_logs',
        'event_feedbacks',
        'certificates',
        'intern_tasks',
        'intern_logbooks',
        'audit_logs',
        'rate_limit_buckets'
    ];
BEGIN
    FOREACH tbl IN ARRAY tables LOOP
        EXECUTE format('DROP POLICY IF EXISTS "Service role only %I" ON public.%I;', tbl, tbl);
        EXECUTE format(
            'CREATE POLICY "Service role only %I" ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true);',
            tbl,
            tbl
        );
    END LOOP;
END $$;

-- 4. VIEW PUBLIK AMAN (TANPA TOTP_SECRET_ENCRYPTED & TANPA CLASS_FASTTRACK_CODE_HASH)
DROP VIEW IF EXISTS public.events_public_catalog;
CREATE VIEW public.events_public_catalog
WITH (security_invoker = true) AS
SELECT
    e.id,
    e.slug,
    e.title,
    e.category,
    e.format,
    e.description,
    e.speaker_name,
    e.speaker_role,
    e.location_name,
    e.maps_url,
    e.banner_url,
    e.organizer_name,
    e.event_date,
    e.start_time,
    e.end_time,
    e.quota,
    e.registered_count,
    GREATEST(0, e.quota - e.registered_count) AS remaining_quota,
    e.price_type,
    e.price_amount,
    e.is_registration_open,
    e.checkin_mode,
    e.checkout_mode,
    e.is_checkin_open,
    e.is_checkout_open,
    e.cert_number_prefix,
    e.created_at
FROM public.events e;

REVOKE ALL ON public.events_public_catalog FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.events_public_catalog TO service_role;

-- 5. STORAGE BUCKET PRIVATE UNTUK BUKTI LOGBOOK MAGANG (SIGNED URL ONLY)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'logbook-proofs',
    'logbook-proofs',
    false,
    5242880,
    ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
ON CONFLICT (id) DO UPDATE SET
    public = false,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

DROP POLICY IF EXISTS "Public read logbook proofs" ON storage.objects;
DROP POLICY IF EXISTS "Allow uploads to logbook proofs" ON storage.objects;
DROP POLICY IF EXISTS "Allow update to logbook proofs" ON storage.objects;
DROP POLICY IF EXISTS "Service role only logbook proofs" ON storage.objects;

CREATE POLICY "Service role only logbook proofs"
    ON storage.objects
    FOR ALL
    TO service_role
    USING (bucket_id = 'logbook-proofs')
    WITH CHECK (bucket_id = 'logbook-proofs');
