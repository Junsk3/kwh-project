-- ==============================================================================
-- MIGRATION: TABEL PENGGUNA & MANAJEMEN ROLE (APP_USERS)
-- Sistem Biro Kewirausahaan Universitas Mercu Buana
-- ==============================================================================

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

-- INDEXING
CREATE INDEX IF NOT EXISTS idx_users_username ON public.app_users(username_or_nim);
CREATE INDEX IF NOT EXISTS idx_users_email ON public.app_users(email);
CREATE INDEX IF NOT EXISTS idx_users_role ON public.app_users(role);

-- ROW LEVEL SECURITY (RLS)
-- Security policy: restrict public.app_users so anonymous browser clients (anon) cannot dump password_hash or password_salt.
-- Server-side authentication (/api/auth/login) uses supabaseAdmin (service_role key) which bypasses RLS,
-- or falls back to server-only PBKDF2 verification when service_role is not configured.
ALTER TABLE public.app_users ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read user auth info" ON public.app_users;
DROP POLICY IF EXISTS "Allow full access users" ON public.app_users;
DROP POLICY IF EXISTS "Service role full access app_users" ON public.app_users;

CREATE POLICY "Service role full access app_users"
    ON public.app_users
    FOR ALL
    TO service_role
    USING (true)
    WITH CHECK (true);

-- 1. SEED AKUN ADMIN (KEPALA BIRO KWU)
-- Password: admin123 (PBKDF2 SHA512)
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

-- 2. SEED AKUN STAF (KOORDINATOR OPERASIONAL & MENTOR)
-- Password: staf123 (PBKDF2 SHA512)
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

-- 3. SEED AKUN MAHASISWA MAGANG (ROLE: INTERN)
-- Default PIN: 123456 (PBKDF2 SHA512)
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
