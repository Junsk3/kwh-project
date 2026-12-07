-- ==============================================================================
-- PRE-MIGRATION 000: ARSIPKAN TABEL PROTOTIPE v2.x (NON-UUID) SEBELUM 001
-- Sistem Informasi Terpadu Biro Kewirausahaan Universitas Mercu Buana (UMB)
-- ==============================================================================
-- Tujuan:
-- Memindahkan tabel prototipe v2.x (yang masih memakai PRIMARY KEY text,
-- seperti public.app_users, public.events, public.intern_members, dkk.) dari
-- schema public ke schema privat legacy_v2_backup agar skrip 001_init_3nf_schema.sql
-- dapat membuat seluruh 13 tabel 3NF berbasis UUID tanpa kehilangan data lama.
-- ==============================================================================

CREATE SCHEMA IF NOT EXISTS legacy_v2_backup;
REVOKE ALL ON SCHEMA legacy_v2_backup FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
    tbl text;
    has_legacy_events boolean;
    is_legacy_table boolean;
    legacy_tables text[] := ARRAY[
        'event_registrations',
        'intern_logbooks',
        'intern_tasks',
        'app_users',
        'events',
        'intern_members'
    ];
BEGIN
    -- Lepaskan view katalog lama v2.x jika public.events masih bertipe text
    SELECT EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'events'
          AND column_name = 'id'
          AND data_type <> 'uuid'
    ) INTO has_legacy_events;

    IF has_legacy_events THEN
        DROP VIEW IF EXISTS public.events_public_catalog;
    END IF;

    -- Pindahkan tabel v2.x (id non-uuid atau tabel intern_members) ke legacy_v2_backup
    FOREACH tbl IN ARRAY legacy_tables LOOP
        SELECT EXISTS (
            SELECT 1
            FROM information_schema.tables t
            WHERE t.table_schema = 'public'
              AND t.table_name = tbl
              AND t.table_type = 'BASE TABLE'
              AND (
                  tbl = 'intern_members'
                  OR EXISTS (
                      SELECT 1
                      FROM information_schema.columns c
                      WHERE c.table_schema = 'public'
                        AND c.table_name = tbl
                        AND c.column_name = 'id'
                        AND c.data_type <> 'uuid'
                  )
              )
        ) INTO is_legacy_table;

        IF is_legacy_table THEN
            IF EXISTS (
                SELECT 1
                FROM pg_publication_tables
                WHERE pubname = 'supabase_realtime'
                  AND schemaname = 'public'
                  AND tablename = tbl
            ) THEN
                EXECUTE format(
                    'ALTER PUBLICATION supabase_realtime DROP TABLE public.%I;',
                    tbl
                );
            END IF;

            EXECUTE format(
                'DROP TABLE IF EXISTS legacy_v2_backup.%I CASCADE;',
                tbl
            );
            EXECUTE format(
                'ALTER TABLE public.%I SET SCHEMA legacy_v2_backup;',
                tbl
            );
        END IF;
    END LOOP;
END $$;

-- Opsional jika data lama v2.x tidak lagi dibutuhkan di masa depan:
-- DROP SCHEMA IF EXISTS legacy_v2_backup CASCADE;
