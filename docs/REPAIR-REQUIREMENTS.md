# Dokumen Kebutuhan Perbaikan & Standarisasi Produksi (Repair Requirements v3.1)

**Sistem Informasi Terpadu Biro Kewirausahaan Universitas Mercu Buana (Project KWH)**
Status Dokumen: Final Baseline (Keputusan Fase 0 Terkunci)
Referensi Awal: `docs/PRD.md` (v2.5), `docs/PLAN.md` (v2.5), `docs/ARCHITECTURE.md` (v2.6), `DESIGN.md`

---

## 1. Ringkasan Eksekutif, Keputusan Terkunci & Audit Gap

Dokumen `PRD.md` v2.5 dan `PLAN.md` v2.5 sebelumnya menandai seluruh fase produksi sebagai selesai. Namun audit teknis terhadap skema basis data, rute API, lapisan layanan klien, dan antarmuka pengguna menunjukkan bahwa aplikasi saat ini masih berperilaku seperti prototipe demo lokal dan belum memisahkan antarmuka maupun hak aksi secara ketat per peran pengguna.

### 1.1 Keputusan Produk Terkunci (Hasil Fase 0)

Empat keputusan bisnis berikut telah ditetapkan langsung oleh Pemilik Produk (Juna) sebagai aturan dasar perancangan dan implementasi v3.0:

1. **Registrasi Mandiri Internal & Approval `SUPER_ADMIN` (`T-001` Terkunci)**:
   - Seluruh akun internal baru (Kepala Biro sebagai `ADMIN`, Staf Operasional/Mentor sebagai `STAFF`, maupun Mahasiswa Magang sebagai `INTERN`) mendaftar mandiri lewat halaman registrasi internal (`/daftar-internal`).
   - Akun pendaftar otomatis berstatus `PENDING` (`is_active = false`) sampai ditinjau, ditetapkan peran final serta data resminya (NIP, jabatan, kewenangan penandatangan sertifikat `can_sign_certificate`), dan disetujui langsung oleh `SUPER_ADMIN`.
   - Tidak ada lagi nama pejabat/penandatangan yang di-hardcode di kode aplikasi atau skrip ekspor.
2. **Skema Acara `GRATIS` pada Rilis v3.0 (`T-002` Terkunci)**:
   - Seluruh event pada versi produksi awal v3.0 bersifat `GRATIS` (`price_amount = 0`).
   - Alur pembayaran berbayar beserta tabel `payment_transactions` ditempatkan pada **Backlog v3.1** agar skema aktif v3.0 bersih tanpa tabel atau tombol kontrol mati.
3. **Asisten AI Terhubung ke Gemini API (`T-003` Terkunci)**:
   - Modul `AiEventAssistantModal.tsx` dihubungkan ke **Gemini API** sungguhan di sisi server (`POST /api/staf/ai-assist` memakai `GEMINI_API_KEY`), dibatasi khusus peran `SUPER_ADMIN`, `ADMIN`, dan `STAFF`, dilengkapi pembatas laju (*rate limit*) dan status jujur bila kunci API belum disetel.
4. **Isolasi Tampilan, Sidebar, Header & Tombol Ketat per Role**:
   - Antarmuka dipecah tegas menjadi 5 profil akses (`PUBLIC`, `INTERN`, `STAFF`, `ADMIN`, `SUPER_ADMIN`). Setiap peran hanya melihat rute, menu sidebar, header, dan tombol aksi yang memang menjadi kewenangannya, serta dijaga oleh validasi HTTP `403` di tingkat API server.

### 1.2 Audit Gap terhadap Kondisi Kode Sumber Saat Ini

| Aspek | Klaim pada Dokumen v2.5/v2.6 | Kondisi Nyata pada Kode Sumber | Dampak Operasional |
| :--- | :--- | :--- | :--- |
| **Ketahanan RLS & Auth** | Database terlindungi RLS dan mendukung mutasi Supabase Cloud. | `supabase/schema.sql` membatasi `INSERT/UPDATE/DELETE` pada `events`, `intern_tasks`, dan `intern_logbooks` ke `authenticated`, sedangkan `src/app/api/auth/login/route.ts` memakai cookie custom `kwu_auth_token` tanpa sesi Supabase Auth. Client `supabase` di `src/lib/db-service.ts` berjalan sebagai `anon`. | Mutasi dari browser (`dbInsertEvent`, `dbInsertLogbook`, `dbUpdateTaskStatus`) ditolak RLS secara diam-diam dan hanya tersimpan di `localStorage` perangkat masing-masing. |
| **Sinkronisasi Data** | Realtime sync antar perangkat berjalan efisien. | `fetchInitialDataFromDb()` menjalankan `SELECT *` ke 5 tabel penuh lalu menyimpannya ke `localStorage`. Setiap event `postgres_changes` memicu fetch ulang ke-5 tabel tersebut sekaligus. | Tidak skalabel saat acara dihadiri 250+ peserta; rawan split-brain antara `localStorage` dan PostgreSQL. |
| **Isolasi UI & Kontrol per Role** | Pemisahan akses `/staf`, `/magang`, dan `/scanner`. | `BiroKwuWorkspace.tsx` (2.666 baris) merender sidebar, header, dan modul yang hampir identik. Akun `INTERN` tetap melihat `Edit Acara`, `Buat Acara Baru`, `Asisten Publikasi`, `Manajemen Acara & Kuota`, `Sakelar Gerbang`, `Delegasikan Tugas Baru`, tombol `Paraf`, dan `Role Switcher` di sidebar. | Tampilan penuh tombol terlarang, menu sidebar tidak relevan dengan tugas magang/staf, dan membuka celah salah klik maupun penyalahgunaan otoritas. |
| **Privasi `events` & Data Peserta** | `totp_secret` terlindungi dan lookup tiket menyensor PII. | Policy RLS `events` dan `event_registrations` masih membuka `SELECT`/`UPDATE` untuk `anon`. `db-service.ts` memanggil `supabase.from("events").select("*")`. | `totp_secret`, `class_fasttrack_code`, seluruh PII peserta, hingga injeksi `certificate` palsu bisa diakses atau diubah lewat PostgREST `anon`. |
| **Kredensial & Endpoint Email** | Autentikasi aman dan pengiriman email tervalidasi. | `login/route.ts` menerima PIN deterministik (`123456`, 6 digit akhir NIM) serta akun hardcoded `admin1@gmail.com`. Endpoint `/api/send-ticket` dan `/api/send-certificate` dapat dipanggil tanpa login hanya dengan prefiks string token. | Siapa pun yang tahu NIM magang bisa masuk ke `/magang` dan `/scanner`; endpoint email berisiko menjadi relay spam Resend API. |
| **AI Suite (`AiEventAssistantModal.tsx`)** | AI Event Content Writer & Sentiment Analyzer. | Tombol generator hanya menjalankan `setTimeout(..., 280)` dengan template teks statis. | Memberikan kesan fitur palsu (gimmick) di dalam dashboard staf. |
| **Konsistensi Data Pejabat** | Penandatangan dan mentor konsisten di seluruh modul. | Nama Kabiro/Mentor berbeda di tiga tempat: `Dr. Daru Asih, SE., M.Si` (`schema.sql`), `Ibu Rina Kartika, S.E., M.M.` (`BiroKwuWorkspace.tsx`), dan `Dr. H. Hendra Prasetiya, S.E., M.M.` (`CertificateSheet.tsx`). | Dokumen sertifikat dan lembar logbook resmi universitas menjadi tidak sinkron. |
| **Antarmuka & Artefak Demo** | Desain Apple Liquid Glass siap pakai. | Seluruh kartu memakai glass + kilau specular + cekungan `.well` berlapis; tombol aksi banyak di bawah `44px`; fitur uji coba demo (pintasan login, contoh NIM klik cepat, reset device lock, simulasi scan) tampil langsung di UI produksi. | Melelahkan mata saat sesi kerja panjang dan terlihat jelas sebagai aplikasi demo. |

---

## 2. Spesifikasi Perbaikan RDBMS & Arsitektur Data (`REQ-DB`)

### `REQ-DB-01` [CRITICAL] Normalisasi Skema ke Bentuk 3NF (13 Tabel Aktif Produksi v3.0)
Mengganti 6 tabel datar saat ini di `supabase/schema.sql` menjadi **13 tabel relasional aktif** berstandar 3NF dengan Primary Key `uuid DEFAULT gen_random_uuid()`, Foreign Key eksplisit, tipe waktu asli PostgreSQL (`date`, `time`, `timestamptz`), serta constraint `CHECK` dan `UNIQUE` di tingkat database.

Daftar 13 tabel aktif v3.0:

1. **`study_programs`**
   - Kolom: `id uuid PK`, `code text UNIQUE NOT NULL`, `name text NOT NULL`, `faculty_name text NOT NULL`.
   - Tujuan: Referensi resmi program studi dan fakultas agar penulisan di portal pendaftaran, profil magang, dan sertifikat seragam.

2. **`app_users`**
   - Kolom: `id uuid PK`, `email text UNIQUE`, `username_or_nim text UNIQUE NOT NULL`, `password_hash text NOT NULL`, `password_salt text NOT NULL`, `full_name text NOT NULL`, `nip_or_nim text`, `role text NOT NULL CHECK (role IN ('SUPER_ADMIN', 'ADMIN', 'STAFF', 'INTERN'))`, `title text`, `signature_label text`, `can_sign_certificate boolean NOT NULL DEFAULT false`, `approval_status text NOT NULL DEFAULT 'PENDING' CHECK (approval_status IN ('PENDING', 'APPROVED', 'REJECTED'))`, `approved_by uuid REFERENCES public.app_users(id) ON DELETE SET NULL`, `approved_at timestamptz`, `rejection_reason text`, `must_change_password boolean NOT NULL DEFAULT false`, `is_active boolean NOT NULL DEFAULT false`, `session_version integer NOT NULL DEFAULT 1`, `last_login_at timestamptz`, `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()`.
   - Tujuan: Sumber tunggal akun internal, alur persetujuan pendaftaran oleh `SUPER_ADMIN`, otoritas penandatangan resmi sertifikat (`can_sign_certificate`), serta pencabutan sesi via `session_version`.

3. **`intern_profiles`**
   - Kolom: `id uuid PK`, `user_id uuid UNIQUE NOT NULL REFERENCES public.app_users(id) ON DELETE CASCADE`, `nim text UNIQUE NOT NULL`, `study_program_id uuid REFERENCES public.study_programs(id) ON DELETE RESTRICT`, `phone_wa text`, `work_unit text NOT NULL DEFAULT 'Biro Kewirausahaan UMB'`, `default_duty text CHECK (default_duty IN ('GATE_SCANNER', 'OTS_DESK', 'PROJECTOR_OP', 'LOGISTICS'))`, `cohort_period text`, `mentor_user_id uuid REFERENCES public.app_users(id) ON DELETE SET NULL`, `created_at timestamptz NOT NULL DEFAULT now()`.
   - Tujuan: Memisahkan identitas login (`app_users`) dari profil akademik mahasiswa magang dan mentor pembimbingnya.

4. **`participants`**
   - Kolom: `id uuid PK`, `nim text UNIQUE NOT NULL`, `full_name text NOT NULL`, `email text NOT NULL`, `phone_wa text`, `study_program_id uuid REFERENCES public.study_programs(id) ON DELETE SET NULL`, `class_label text`, `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()`.
   - Tujuan: Menghilangkan duplikasi biodata mahasiswa lintas acara serta menyediakan data master peserta yang konsisten.

5. **`events`**
   - Kolom: `id uuid PK`, `slug text UNIQUE NOT NULL`, `title text NOT NULL`, `category text NOT NULL CHECK (category IN ('Seminar', 'Workshop', 'Lomba', 'Meetup', 'Expo', 'Pelatihan'))`, `format text NOT NULL CHECK (format IN ('Offline', 'Online', 'Hybrid'))`, `description text NOT NULL DEFAULT ''`, `speaker_name text NOT NULL`, `speaker_role text NOT NULL DEFAULT ''`, `location_name text NOT NULL`, `maps_url text`, `banner_url text`, `event_date date NOT NULL`, `start_time time NOT NULL`, `end_time time NOT NULL`, `quota integer NOT NULL CHECK (quota > 0)`, `registered_count integer NOT NULL DEFAULT 0 CHECK (registered_count >= 0 AND registered_count <= quota)`, `price_type text NOT NULL DEFAULT 'GRATIS' CHECK (price_type IN ('GRATIS'))`, `price_amount integer NOT NULL DEFAULT 0 CHECK (price_amount = 0)`, `is_registration_open boolean NOT NULL DEFAULT true`, `checkin_mode text NOT NULL DEFAULT 'HYBRID' CHECK (checkin_mode IN ('GATEKEEPER', 'PROJECTOR', 'HYBRID'))`, `checkout_mode text NOT NULL DEFAULT 'PROJECTOR' CHECK (checkout_mode IN ('GATEKEEPER', 'PROJECTOR', 'HYBRID'))`, `is_checkin_open boolean NOT NULL DEFAULT false`, `is_checkout_open boolean NOT NULL DEFAULT false`, `class_fasttrack_code_hash text`, `totp_secret_encrypted text NOT NULL`, `cert_number_prefix text NOT NULL`, `cert_seq_counter integer NOT NULL DEFAULT 0 CHECK (cert_seq_counter >= 0)`, `signer_user_id uuid REFERENCES public.app_users(id) ON DELETE RESTRICT`, `pic_user_id uuid REFERENCES public.app_users(id) ON DELETE SET NULL`, `created_by uuid REFERENCES public.app_users(id) ON DELETE SET NULL`, `created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()`.
   - Constraint tambahan: `CHECK (end_time > start_time)`.

6. **`event_committees`**
   - Kolom: `id uuid PK`, `event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE`, `intern_id uuid NOT NULL REFERENCES public.intern_profiles(id) ON DELETE CASCADE`, `duty_role text NOT NULL CHECK (duty_role IN ('GATE_SCANNER', 'OTS_DESK', 'PROJECTOR_OP', 'LOGISTICS'))`, `shift_note text`, `UNIQUE(event_id, intern_id)`.
   - Tujuan: Mengatur penugasan kru magang per acara (misalnya siapa yang berhak membuka Layar Proyektor atau mengoperasikan Gate Scanner pada acara tertentu).

7. **`event_registrations`**
   - Kolom: `id uuid PK`, `event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE`, `participant_id uuid NOT NULL REFERENCES public.participants(id) ON DELETE RESTRICT`, `reg_source text NOT NULL CHECK (reg_source IN ('SELF_REG', 'BULK_IMPORT', 'OTS_WALKIN', 'CLASS_CODE'))`, `registration_status text NOT NULL DEFAULT 'CONFIRMED' CHECK (registration_status IN ('CONFIRMED', 'CANCELLED'))`, `ticket_token_hash text UNIQUE NOT NULL`, `ticket_public_code text UNIQUE NOT NULL`, `bound_device_hash text`, `check_in_at timestamptz`, `check_in_method text CHECK (check_in_method IN ('SCANNER', 'DYNAMIC_QR', 'DYNAMIC_PIN', 'OTS_MANUAL'))`, `checked_in_by_user_id uuid REFERENCES public.app_users(id) ON DELETE SET NULL`, `check_out_at timestamptz`, `check_out_method text CHECK (check_out_method IN ('SCANNER', 'DYNAMIC_QR', 'DYNAMIC_PIN', 'OTS_MANUAL'))`, `checked_out_by_user_id uuid REFERENCES public.app_users(id) ON DELETE SET NULL`, `created_at timestamptz NOT NULL DEFAULT now()`.
   - Constraints: `UNIQUE(event_id, participant_id)`, `CHECK (check_out_at IS NULL OR (check_in_at IS NOT NULL AND check_out_at >= check_in_at))`.

8. **`attendance_logs`**
   - Kolom: `id uuid PK`, `registration_id uuid NOT NULL REFERENCES public.event_registrations(id) ON DELETE CASCADE`, `event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE`, `phase text NOT NULL CHECK (phase IN ('IN', 'OUT'))`, `method text NOT NULL CHECK (method IN ('SCANNER', 'DYNAMIC_QR', 'DYNAMIC_PIN', 'OTS_MANUAL'))`, `actor_user_id uuid REFERENCES public.app_users(id) ON DELETE SET NULL`, `ip_hash text`, `user_agent text`, `scanned_at timestamptz NOT NULL DEFAULT now()`.
   - Tujuan: Jejak audit lengkap setiap percobaan dan pengesahan presensi.

9. **`event_feedbacks`**
   - Kolom: `id uuid PK`, `registration_id uuid UNIQUE NOT NULL REFERENCES public.event_registrations(id) ON DELETE CASCADE`, `rating_speaker smallint NOT NULL CHECK (rating_speaker BETWEEN 1 AND 5)`, `rating_material smallint NOT NULL CHECK (rating_material BETWEEN 1 AND 5)`, `rating_venue smallint NOT NULL CHECK (rating_venue BETWEEN 1 AND 5)`, `comment text NOT NULL`, `submitted_at timestamptz NOT NULL DEFAULT now()`.

10. **`certificates`**
    - Kolom: `id uuid PK`, `registration_id uuid UNIQUE NOT NULL REFERENCES public.event_registrations(id) ON DELETE CASCADE`, `event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE RESTRICT`, `serial_sequence integer NOT NULL`, `certificate_number text UNIQUE NOT NULL`, `verification_code text UNIQUE NOT NULL`, `signer_name_snapshot text NOT NULL`, `signer_nip_snapshot text`, `signer_title_snapshot text NOT NULL`, `skp_points numeric(4,2) NOT NULL DEFAULT 2.00`, `email_sent_at timestamptz`, `issued_at timestamptz NOT NULL DEFAULT now()`, `is_revoked boolean NOT NULL DEFAULT false`.
    - Constraint: `UNIQUE(event_id, serial_sequence)`.
    - Tujuan: Verifikasi sertifikat langsung melalui index unik `verification_code` atau `certificate_number` (O(1) lookup) dan menjaga snapshot nama/NIP penandatangan resmi saat sertifikat diterbitkan.

11. **`intern_tasks`**
    - Kolom: `id uuid PK`, `assigned_to_intern_id uuid REFERENCES public.intern_profiles(id) ON DELETE SET NULL`, `created_by_user_id uuid NOT NULL REFERENCES public.app_users(id) ON DELETE RESTRICT`, `title text NOT NULL`, `description text NOT NULL DEFAULT ''`, `category text NOT NULL CHECK (category IN ('Operasional', 'Event', 'Publikasi', 'Administrasi LPJ'))`, `priority text NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'URGENT'))`, `status text NOT NULL DEFAULT 'TODO' CHECK (status IN ('TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE'))`, `due_at timestamptz`, `attachment_url text`, `deliverable_url text`, `completed_at timestamptz`, `created_at timestamptz NOT NULL DEFAULT now()`.

12. **`intern_logbooks`**
    - Kolom: `id uuid PK`, `intern_id uuid NOT NULL REFERENCES public.intern_profiles(id) ON DELETE CASCADE`, `log_date date NOT NULL`, `time_in time`, `time_out time`, `day_type text NOT NULL DEFAULT 'WORK' CHECK (day_type IN ('WORK', 'OFF', 'LEAVE', 'WFH'))`, `completed_activities text NOT NULL`, `blockers text`, `proof_storage_path text`, `review_status text NOT NULL DEFAULT 'PENDING' CHECK (review_status IN ('PENDING', 'APPROVED', 'REVISION'))`, `reviewed_by_user_id uuid REFERENCES public.app_users(id) ON DELETE SET NULL`, `reviewed_at timestamptz`, `mentor_note text`, `submitted_at timestamptz NOT NULL DEFAULT now()`.
    - Constraints: `UNIQUE(intern_id, log_date)`, `CHECK (time_out IS NULL OR time_in IS NULL OR time_out >= time_in)`.

13. **`audit_logs`**
    - Kolom: `id uuid PK`, `actor_user_id uuid REFERENCES public.app_users(id) ON DELETE SET NULL`, `action text NOT NULL`, `entity_type text NOT NULL`, `entity_id text`, `metadata jsonb`, `ip_hash text`, `created_at timestamptz NOT NULL DEFAULT now()`.
    - Tujuan: Mencatat aktivitas sensitif tingkat sistem seperti approval akun baru oleh `SUPER_ADMIN`, perubahan role, penolakan akun, reset device lock peserta, pencabutan sertifikat, dan perubahan sakelar gerbang.

**Catatan Backlog Skema v3.1 (Acara Berbayar):**
Apabila di masa mendatang Biro KWU mengaktifkan acara berbayar, ekspansi skema cukup dilakukan secara terpisah dengan membuka constraint `price_type IN ('GRATIS', 'BERBAYAR')`, menambah status `PENDING_PAYMENT` pada `event_registrations`, dan menambahkan tabel `payment_transactions` (`id`, `registration_id`, `amount`, `payment_method`, `proof_storage_path`, `status`, `reviewed_by`, `reviewed_at`, `rejection_reason`).

#### Diagram Relasi Entitas Target (Production ERD v3.0)

```mermaid
erDiagram
    study_programs ||--o{ participants : "menaungi"
    study_programs ||--o{ intern_profiles : "menaungi"
    app_users ||--o| intern_profiles : "memiliki_profil"
    app_users ||--o{ app_users : "menyetujui_akun"
    app_users ||--o{ events : "mengelola"
    app_users ||--o{ audit_logs : "mencatat_audit"
    events ||--o{ event_committees : "menugaskan"
    intern_profiles ||--o{ event_committees : "bertugas_di"
    events ||--o{ event_registrations : "membuka"
    participants ||--o{ event_registrations : "terdaftar_pada"
    event_registrations ||--o{ attendance_logs : "mencatat"
    event_registrations ||--o| event_feedbacks : "menilai"
    event_registrations ||--o| certificates : "menerbitkan"
    intern_profiles ||--o{ intern_tasks : "mengerjakan"
    app_users ||--o{ intern_tasks : "mendelegasikan"
    intern_profiles ||--o{ intern_logbooks : "mengisi"
    app_users ||--o{ intern_logbooks : "memaraf"
```

### `REQ-DB-02` [CRITICAL] Transaksi Atomik & Anti-Race-Condition via PostgreSQL RPC
- `rpc_register_participant(...)`: Mengunci baris acara dengan `SELECT ... FOR UPDATE`, memverifikasi `is_registration_open = true`, mengecek `registered_count < quota`, mencegah pendaftaran ganda pada `(event_id, participant_id)`, menaikkan `registered_count` secara atomik, dan menerbitkan `registration_status = 'CONFIRMED'`.
- `rpc_record_attendance(...)`: Memvalidasi status gerbang (`is_checkin_open` / `is_checkout_open`), status registrasi (`CONFIRMED`), urutan tahap (`OUT` hanya sah jika `check_in_at IS NOT NULL`), serta mencatat ke `event_registrations` dan `attendance_logs` dalam satu transaksi.
- `rpc_submit_feedback_and_issue_certificate(...)`: Menyimpan `event_feedbacks`, menaikkan `events.cert_seq_counter` secara atomik (`UPDATE events SET cert_seq_counter = cert_seq_counter + 1 RETURNING cert_seq_counter`), mengambil snapshot nama/NIP/jabatan dari `app_users` yang memiliki `can_sign_certificate = true`, dan memasukkan baris baru ke `certificates` tanpa pernah menghitung nomor seri di browser.

### `REQ-DB-03` [CRITICAL] Penghapusan Pola Full-Table `localStorage` Dump & Realtime Storm
- Menghentikan pemanggilan `fetchInitialDataFromDb()` yang memuat seluruh tabel ke `localStorage` di `src/lib/db-service.ts`.
- Memindahkan seluruh pembacaan dan penulisan data ke API Route Handlers Next.js dengan parameter filter, pencarian, dan pagination (`page`, `limit`, default `25` baris per halaman).
- Membatasi langganan Supabase Realtime (jika dipakai di layar proyektor/dashboard) hanya pada kanal agregat per `event_id` tertentu dengan throttling (`debounce >= 1500ms`), tidak lagi memicu `SELECT *` lintas tabel.

### `REQ-DB-04` [HIGH] Sumber Kebenaran Tunggal (No Split-Brain Fallback)
- Menghapus pencampuran diam-diam antara data `INITIAL_*` (`src/lib/initial-data.ts`) dengan database live. Jika database tidak terjangkau atau gagal menulis, API mengembalikan status error HTTP `5xx`/`4xx` yang jujur ke UI, bukan seolah-olah sukses tersimpan di `localStorage`.

### `REQ-DB-05` [HIGH] Migrasi Data Terversioning & Konsisten
- Menyatukan seluruh DDL dan migrasi ke folder terurut `supabase/migrations/001_init_3nf_schema.sql`, `002_atomic_rpcs.sql`, `003_strict_rls_and_storage.sql`, dan `004_seed_clean_dev.sql`.
- Menyeragamkan tipe `price_amount` menjadi `integer` di seluruh migrasi tanpa perbedaan antara fresh install dan upgrade.

---

## 3. Spesifikasi Keamanan & Trust Boundary (`REQ-SEC`)

### `REQ-SEC-01` [CRITICAL] Penutupan Total Celah RLS & PostgREST `anon`
- Menghapus seluruh policy `SELECT`, `INSERT`, `UPDATE`, `DELETE` untuk role `anon` pada 13 tabel operasional.
- Seluruh akses database dilakukan melalui Next.js Route Handlers di sisi server menggunakan `supabaseAdmin` (`service_role`) setelah melewati validasi otentikasi dan otorisasi peran di server.
- Katalog publik hanya membaca view/proyeksi aman `events_public_catalog` tanpa `totp_secret_encrypted` dan tanpa `class_fasttrack_code_hash`.

### `REQ-SEC-02` [CRITICAL] Engine TOTP Kriptografis Server-Only
- Mengganti fungsi hash non-kriptografis `hashString()` di `src/lib/anti-fraud.ts` dengan implementasi server-only `crypto.createHmac("sha256", ...)` pada `src/lib/totp-server.ts` (menggunakan secret acak `>= 32 byte` per event yang dienkripsi di database dengan `TOTP_MASTER_SECRET`).
- Memisahkan utilitas client (`formatTimeWib`, `validateParticipantEmail`) dari engine kriptografi server agar rumus TOTP tidak ikut terkirim ke bundle browser publik.
- Endpoint pembangkit token proyektor (`GET /api/projector/token`) hanya dapat diakses oleh sesi valid dengan role `SUPER_ADMIN`, `ADMIN`, `STAFF`, atau `INTERN` yang bertugas sebagai `PROJECTOR_OP` pada event terkait.
- Endpoint `/api/presence/verify` langsung mengeksekusi `rpc_record_attendance` di server, tidak lagi mengandalkan mutasi susulan dari client.

### `REQ-SEC-03` [CRITICAL] Penghapusan Backdoor Login, PIN Default & Password Lemah
- Menghapus blok fallback deterministik `validPins = [\`umb-${intern.nim.slice(-4)}\`, intern.nim.slice(-6), "123456"]` dan fallback lookup dari `INITIAL_INTERNS` di `src/app/api/auth/login/route.ts`.
- Menghapus `SERVER_FALLBACK_STAFF_CREDENTIALS` dan akun `admin1@gmail.com` beserta hash/salt statis dari kode sumber (`login/route.ts` dan `src/lib/auth.ts`).
- Meningkatkan iterasi PBKDF2 di `src/lib/password.ts` dari `10.000` menjadi `210.000` iterasi (`sha512`, 16-byte random salt per pengguna).

### `REQ-SEC-04` [HIGH] Penyatuan Server Auth Guard & Validasi Kedaluwarsa Sesi
- Membuat utilitas tunggal `requireAuth(req, allowedRoles)` di `src/lib/server-auth.ts` yang memverifikasi:
  1. Tanda tangan HMAC-SHA256 cookie `kwu_auth_token` dengan `crypto.timingSafeEqual`.
  2. Masa berlaku `exp` belum lewat.
  3. Status `approval_status = 'APPROVED'`, `is_active = true`, dan kecocokan `session_version` di tabel `app_users`.
- Menghilangkan `localStorage` (`kwu_umb_auth_session_v1`) sebagai penentu izin akses; identitas sesi dibaca dari `GET /api/auth/me` yang bersumber dari cookie `HttpOnly`.
- Mengubah `AUTH_COOKIE_SECRET` agar wajib ada di environment variabel produksi tanpa fallback string hardcoded.

### `REQ-SEC-05` [HIGH] Penutupan Penyalahgunaan Relay Email (`/api/send-ticket` & `/api/send-certificate`)
- Menghapus pengecualian otorisasi berbasis prefiks string (`/^UMB-VER-/i` dan `cleanQrToken.startsWith("UMB-TKT|")`).
- Mengubah kontrak API pengiriman email agar hanya menerima `registrationId` (dan token pass kepemilikan yang sah atau sesi internal `STAFF`/`ADMIN`/`SUPER_ADMIN`), lalu mengambil alamat email tujuan, nama peserta, judul acara, nomor seri, dan kode verifikasi langsung dari PostgreSQL di sisi server.
- Menolak input bebas `to`, `name`, atau `eventTitle` dari body request publik agar server tidak dapat disalahgunakan sebagai mesin spam Resend API.

### `REQ-SEC-06` [HIGH] Rate Limiter Konsisten & Proteksi Brute-Force
- Memasang pembatas laju request pada:
  1. `POST /api/auth/login` dan `POST /api/auth/register` (maksimal 5 percobaan per 15 menit per kombinasi IP dan identifier).
  2. `POST /api/presence/verify` (maksimal 5 percobaan salah per menit per `registration_id` + IP, disimpan di store persisten/Redis/DB agar efektif di serverless).
  3. `POST /api/public/tickets/lookup`, `GET /api/certificates/verify`, dan `POST /api/staf/ai-assist`.

### `REQ-SEC-07` [MEDIUM] Pengamanan Upload Storage (`logbook-proofs`)
- Mengubah bucket `logbook-proofs` menjadi **private** (bukan `public = true`).
- Upload hanya dilakukan menggunakan *signed upload URL* yang diterbitkan endpoint `/api/storage/upload-url` setelah validasi sesi, ukuran file (`<= 5MB`), dan tipe MIME aman (`image/jpeg`, `image/png`, `image/webp`, `application/pdf`).
- Akses baca file bukti hanya melalui *signed read URL* berdurasi singkat bagi pihak berwenang (pemilik logbook, staf/mentor, admin, atau super admin).

### `REQ-SEC-08` [MEDIUM] Sanitasi Dependensi, CSP & Kunci API Gemini
- Mengganti paket `xlsx` (`0.18.5`) yang memiliki kerentanan lama di `package.json` dengan `exceljs` sambil mempertahankan sanitasi formula cell (`=`, `+`, `-`, `@`).
- Menghapus `'unsafe-eval'` dari directive `script-src` pada `Content-Security-Policy` di `next.config.ts` untuk build produksi.
- Menyimpan `GEMINI_API_KEY` murni di sisi server (tanpa prefiks `NEXT_PUBLIC_`) sehingga tidak pernah bocor ke browser.

### `REQ-SEC-09` [CRITICAL] Registrasi Mandiri Internal & Approval `SUPER_ADMIN`
- **Registrasi Publik Terbatas (`POST /api/auth/register`)**:
  - Pengguna hanya boleh mengajukan role `ADMIN`, `STAFF`, atau `INTERN`. Permintaan dengan role `SUPER_ADMIN` atau nilai tidak dikenal wajib ditolak dengan HTTP `400`/`403`.
  - Input wajib mencakup nama lengkap, email aktif, username/NIM, kata sandi minimal 8 karakter (dengan aturan kompleksitas dasar), jabatan/prodi yang diajukan, dan nomor WhatsApp.
  - Akun baru selalu disimpan dengan `approval_status = 'PENDING'` dan `is_active = false`.
- **Pemblokiran Login Sebelum Disetujui**:
  - `POST /api/auth/login` menolak akun berstatus `PENDING` (`403`: "Akun Anda sedang menunggu persetujuan Super Admin") maupun `REJECTED` (`403`: menampilkan alasan penolakan dari `rejection_reason`).
- **Bootstrap `SUPER_ADMIN` Terkendali**:
  - Akun `SUPER_ADMIN` pertama tidak dibuat lewat form pendaftaran publik dan tidak memakai kredensial hardcoded di source code, melainkan diinisialisasi lewat skrip CLI server (`scripts/bootstrap-super-admin.ts`) yang membaca `SUPER_ADMIN_EMAIL` dan `SUPER_ADMIN_PASSWORD` dari environment/input aman.
- **Alur Approval & Audit (`POST /api/admin/users/[id]/approve` & `/reject`)**:
  - Hanya dapat dipanggil oleh sesi `SUPER_ADMIN`.
  - Saat menyetujui, `SUPER_ADMIN` dapat memvalidasi atau menyesuaikan role final (`ADMIN`, `STAFF`, `INTERN`), `nip_or_nim`, `title`, serta bendera `can_sign_certificate`.
  - Setiap keputusan approval, reject, perubahan role, atau penonaktifan user wajib dicatat di `audit_logs`.

---

## 4. Spesifikasi Desain Visual, IA, & Ergonomi User-Friendly (`REQ-UX`)

### `REQ-UX-01` [HIGH] Pengendalian Hierarki Permukaan (*Restrained Liquid Glass*)
Menghormati arah estetika `DESIGN.md` (Apple Liquid Glass dengan palet UMB Navy `#003366`, Royal `#0056A3`, Sky `#9CC3E6`), namun menertibkan penggunaannya agar nyaman dipakai berjam-jam:
- **Layer Navigasi & Floating Chrome**: Efek `backdrop-filter` Liquid Glass hanya diterapkan pada sidebar, bilah navigasi bawah mobile, top bar mengambang, `SegmentedControl`, dan modal overlay.
- **Layer Konten Kerja Utama**: Kartu detail acara, formulir input, papan Kanban, dan tabel data menggunakan permukaan solid/tenang (`#FFFFFF` atau `#F8FAFC`) dengan border halus (`rgba(0, 51, 102, 0.12)`) dan menghilangkan kilau diagonal `::before` serta cekungan `.well` yang menumpuk di setiap blok.
- **Tipografi & Kepadatan Informasi**: Menaikkan teks isi default ke `14px`-`15px` dengan label metadata minimal `12px` (menghapus label `10px` dan `11px` berlebihan serta pill/badge eyebrow berulang di atas setiap judul seksi).

### `REQ-UX-02` [HIGH] Pemisahan Rute & Dekomposisi Komponen Monolitik
Memecah `src/components/workspace/BiroKwuWorkspace.tsx` (2.666 baris) menjadi layout dan rute terpisah sesuai 5 peran pengguna:

| Rute | Peran Diizinkan | Fungsi Utama |
| :--- | :--- | :--- |
| `/` | `PUBLIC` | Ringkasan agenda mendatang Biro KWU UMB + tautan langsung ke Katalog Acara & Cek Sertifikat. |
| `/acara` | `PUBLIC` | Katalog acara `GRATIS` dengan filter kategori, format, dan sisa kuota tanpa banner acara tertentu di atasnya. |
| `/acara/[slug]` | `PUBLIC` | Halaman detail 1 acara (deskripsi, pembicara, peta lokasi, sisa kuota) dan formulir registrasi. |
| `/tiket` & `/tiket/[code]` | `PUBLIC` | Pencarian tiket (NIM + Email) dan **Personal Ticket Pass** 4-tahap (Terdaftar, Check-In, Check-Out, Evaluasi & Sertifikat). |
| `/verify` & `/verify/[code]` | `PUBLIC` | Pangkalan validasi keaslian E-Sertifikat & cetak A4. |
| `/login` & `/daftar-internal` | Publik (Guest) | Gerbang login internal yang bersih serta form registrasi akun baru untuk menunggu approval `SUPER_ADMIN`. |
| `/ganti-sandi` | Semua Peran Internal | Halaman ubah kata sandi/PIN mandiri atau wajib saat `must_change_password = true`. |
| `/staf` & `/staf/acara`, `/staf/acara/[id]`, `/staf/tugas`, `/staf/logbook` | `STAFF`, `ADMIN`, `SUPER_ADMIN` | Workspace operasional desktop-first: ringkasan eksekutif, manajemen acara & gerbang, daftar peserta terpaginasi, asisten publikasi Gemini, delegasi Kanban, dan paraf logbook. |
| `/magang` | `INTERN` | Workspace terisolasi khusus mahasiswa magang: tugas Kanban milik sendiri dan buku logbook harian pribadi. |
| `/scanner` | `INTERN`, `STAFF`, `ADMIN`, `SUPER_ADMIN` | Aplikasi lapangan mobile-first dengan *Bottom Tab Bar* (*Scan Kamera | Meja OTS | Layar Proyektor*). |
| `/admin/approvals`, `/admin/users`, `/admin/audit` | `SUPER_ADMIN` | Panel kendali utama Super Admin: antrean approval pendaftar internal baru, pengaturan peran, otoritas penandatangan sertifikat, dan log audit keamanan. |

### `REQ-UX-03` [CRITICAL] Pembersihan Total Artefak Demo & Simulasi
Menghapus seluruh elemen penguji/demo dari UI produksi:
1. Menghapus blok *"Pintasan Identitas Akun Resmi"* beserta tombol quick-fill di `src/app/login/page.tsx`.
2. Menghapus tombol *"NIM Terikat"* yang bisa mereset kunci perangkat sendiri (`onResetDeviceLock`) di `ParticipantPortalView.tsx` (reset device hanya boleh dilakukan petugas di Meja Bantuan OTS dan tercatat di `audit_logs`).
3. Menghapus 3 tombol contoh NIM peserta yang dapat diklik publik di tab pencarian E-Tiket (`ParticipantPortalView.tsx`).
4. Menghapus deretan tombol *"Klik Cepat Peserta Terdaftar (Uji Validasi Gate)"* dan *"Simulasi Cepat Tiket Peserta Terdaftar"* di `ScannerAndProjectorView.tsx` serta `CameraQrScannerModal.tsx`.
5. Menghapus placeholder yang membocorkan kode rahasia (`Contoh: ${event.classFasttrackCode}`), nilai default kelas otomatis, dan teks pujian yang sudah terisi otomatis pada textarea evaluasi.
6. Menghapus istilah teknis yang membingungkan pengguna awam (seperti "Public Ledger", "Token TOTP", "Hash", "Sinkronisasi Lokal") dari antarmuka peserta.

### `REQ-UX-04` [HIGH] Alur Peserta Terpadu (*Personal Ticket Pass* & Pencarian Aman)
- Setelah mahasiswa mendaftar di `/acara/[slug]`, sistem langsung mengarahkan ke halaman pass unik (`/tiket/[code]`) dan menyimpan referensi pass lokal yang terikat ke token unik (bukan daftar seluruh peserta).
- Untuk mencari tiket yang hilang di perangkat lain, peserta memasukkan kombinasi **NIM + Email pendaftaran** (atau kode tiket) di `/tiket`, tanpa pernah menampilkan daftar NIM peserta lain.
- Di dalam `/tiket/[code]`, seluruh proses ditampilkan dalam satu alur berurutan 4-tahap: E-Tiket QR untuk masuk pintu, form Presensi Proyektor saat acara berlangsung, form evaluasi setelah Check-Out sah, dan tombol Cetak E-Sertifikat A4.

### `REQ-UX-05` [HIGH] Ergonomi Mobile Gate Scanner & Layar Proyektor
- Pada `/scanner`, navigasi utama di HP menggunakan **Bottom Navigation Bar** tetap di bagian bawah dengan tinggi tombol minimal `48px` agar mudah dijangkau satu ibu jari petugas saat antrean pintu masuk ramai.
- Identitas petugas pemindai otomatis diambil dari sesi login yang sedang aktif (`session.userId`), tidak bisa diganti-ganti lewat dropdown oleh akun magang.
- Tab **Layar Proyektor** hanya tampil untuk peran `SUPER_ADMIN`, `ADMIN`, `STAFF`, atau `INTERN` yang ditugaskan sebagai `PROJECTOR_OP` pada event aktif.
- Setelah QR E-Tiket berhasil dipindai di kamera, modal menampilkan hasil status peserta (*Nama, NIM, Kelas, Status Hijau "Berhasil Check-In" atau Merah "Tiket Sudah Dipakai"*) selama 1.5 detik lalu otomatis siap memindai peserta berikutnya (*Continuous Scan*).

### `REQ-UX-06` [HIGH] Header Kontekstual & Konsistensi Nama Pejabat
- Dropdown *"Kegiatan Aktif"* hanya ditampilkan pada modul acara (`/staf/acara`, `/scanner`), dan disembunyikan saat pengguna membuka **Kanban Tugas**, **Logbook Harian Magang**, maupun **Panel Super Admin**.
- Nama pejabat penandatangan sertifikat dan mentor pembimbing di `CertificateSheet.tsx`, paraf logbook, dan ekspor Excel `.xlsx` diambil langsung dari data `app_users` di database.

### `REQ-UX-07` [MEDIUM] Standarisasi Input Form, Paginasi Tabel & Responsivitas
- Seluruh kontrol interaktif (termasuk tombol aksi tabel dan tombol tutup notifikasi) memiliki area sentuh minimal `44 x 44 px` sesuai aturan `antislop` R-03.
- Input tanggal dan waktu di modal acara dan logbook menggunakan `type="date"` dan `type="time"` (format 24 jam standar).
- Tabel peserta acara, daftar pengguna, dan tabel logbook mendukung pagination server-side dan berubah menjadi tampilan daftar kartu (*card list*) di layar mobile (`< 768px`) tanpa horizontal overflow.

### `REQ-UX-08` [MEDIUM] Integrasi Asisten Publikasi & Analitik Berbasis Gemini API (`AiEventAssistantModal.tsx`)
- Mengganti mekanisme `setTimeout(..., 280)` statis dengan pemanggilan nyata ke endpoint server `POST /api/staf/ai-assist` yang menggunakan **Gemini API** (`GEMINI_API_KEY`).
- Fitur yang disediakan untuk peran `SUPER_ADMIN`, `ADMIN`, dan `STAFF`:
  1. Menyusun draf deskripsi acara, poin materi, pesan WhatsApp, dan takarir Instagram berdasarkan judul, narasumber, tanggal, dan sasaran peserta.
  2. Merangkum komentar evaluasi nyata peserta (`event_feedbacks`) menjadi butir kekuatan dan saran perbaikan untuk Lampiran LPJ.
- Bila `GEMINI_API_KEY` belum terkonfigurasi atau kuota API gagal, UI menampilkan pesan status yang jujur dan tetap menyediakan rekap statistik rating murni dari database tanpa mengarang jawaban AI palsu.

### `REQ-UX-09` [CRITICAL] Matriks Isolasi Sidebar, Header, Rute & Tombol Aksi per Role
Setiap role wajib mendapatkan layout, sidebar, dan kontrol UI yang terisolasi penuh. Tidak ada lagi `Role Switcher` di sidebar dan tidak ada komponen terlarang yang hanya disembunyikan di CSS.

| Role | Rute Diizinkan | Menu Navigasi / Sidebar Khusus | Aksi yang Diizinkan | Elemen & Tombol yang WAJIB HILANG & DIBLOKIR |
| :--- | :--- | :--- | :--- | :--- |
| **`PUBLIC`** (Peserta / Tamu) | `/`, `/acara`, `/acara/[slug]`, `/tiket`, `/tiket/[code]`, `/verify`, `/verify/[code]`, `/login`, `/daftar-internal` | Top Navbar Publik saja (`Katalog Acara`, `Tiket Saya`, `Cek Sertifikat`, `Masuk Internal`). Tidak ada sidebar internal. | Jelajah acara gratis, daftar event, lihat E-Tiket pribadi, presensi proyektor di `/tiket/[code]`, isi evaluasi, cetak sertifikat, daftar akun internal (`PENDING`). | Seluruh menu & workspace internal, daftar peserta lain, contoh NIM cepat, tombol reset device lock, kode fast-track, pintasan login demo. |
| **`INTERN`** (Mahasiswa Magang) | `/magang`, `/scanner`, `/ganti-sandi` | Sidebar Magang ringkas 3 menu: `Tugas Saya`, `Logbook Harian`, `Posko Scanner` (plus info profil pribadi, ganti sandi, dan keluar). Di `/scanner` mobile memakai *Bottom Tab Bar*. | Update status tugas miliknya sendiri (`TODO` s/d `DONE`), tambah/edit/hapus logbook miliknya selama masih `PENDING`/`REVISION`, upload bukti foto, ekspor logbook pribadi, scan QR & bantu OTS di `/scanner` (atas nama dirinya sendiri). | **WAJIB HILANG:** `Role Switcher` Staf/Magang, menu `Ringkasan Eksekutif`, menu `Manajemen Acara & Kuota`, tombol `Edit Acara` & `Buat Acara Baru`, tombol `Asisten Publikasi AI`, tombol `Delegasikan Tugas Baru`, dropdown ganti nama intern di Logbook/Scanner, tombol `Paraf` / `Paraf Semua`, sakelar gerbang Check-In/Out, impor/ekspor CSV peserta, panel `/admin/*`. Tab `Proyektor` di `/scanner` juga disembunyikan kecuali ditugaskan sebagai `PROJECTOR_OP`. |
| **`STAFF`** (Staf Operasional & Mentor) | `/staf`, `/staf/acara`, `/staf/acara/[id]`, `/staf/tugas`, `/staf/logbook`, `/scanner`, `/ganti-sandi` | Sidebar Staf Operasional: `Ringkasan`, `Manajemen Acara`, `Tugas Tim Magang`, `Review Logbook`, `Posko Lapangan & Proyektor`. | Buat & edit acara, buka/tutup sakelar gerbang, impor CSV & ekspor rekap peserta, buka Asisten Gemini AI, delegasikan tugas Kanban, review & paraf logbook magang, buka Layar Proyektor & Scanner. | **WAJIB HILANG:** `Role Switcher`, menu & tombol `/admin/*` (Approval Pendaftar Baru, Manajemen Role User, Pengaturan Penandatangan Sistem, Audit Log Keamanan), serta otorisasi legalitas tingkat Kepala Biro bila bukan `can_sign_certificate`. |
| **`ADMIN`** (Kepala Biro / Pimpinan Biro) | Semua rute `/staf/*`, `/scanner`, `/ganti-sandi` | Sidebar Pimpinan Biro: seluruh menu `STAFF` + ringkasan LPJ & otoritas penandatangan sertifikat resmi. | Seluruh aksi `STAFF` ditambah memilih/menjadi penandatangan resmi pada penerbitan sertifikat dan memantau rekap evaluasi lintas acara untuk LPJ. | **WAJIB HILANG:** Panel sistem `SUPER_ADMIN` (`/admin/approvals`, `/admin/users`, `/admin/audit`), kemampuan mengangkat role menjadi `SUPER_ADMIN` atau menyetujui pendaftar akun baru tanpa persetujuan `SUPER_ADMIN`. |
| **`SUPER_ADMIN`** (Pemilik Sistem) | Semua rute `/admin/*`, `/staf/*`, `/scanner`, `/ganti-sandi` | Sidebar Terpadu dengan seksi khusus **Administrasi Sistem** (`Persetujuan Akun`, `Manajemen Pengguna & Peran`, `Audit Log`) di atas menu operasional Biro. | Menyetujui/menolak pendaftar internal dari `/daftar-internal`, menetapkan role (`ADMIN`, `STAFF`, `INTERN`), menetapkan NIP/jabatan/hak `can_sign_certificate`, menonaktifkan user & memutus sesi aktif, melihat `audit_logs`, plus seluruh kontrol operasional. | Tidak ada pembatasan fitur operasional; tetap dilarang menampilkan artefak/pintasan login demo di UI. |

---

## 5. Kriteria Penerimaan (Acceptance Criteria: Given / When / Then)

### AC-01: Pendaftaran Acara & Proteksi Kuota Konkuren
- **Given** sebuah acara `GRATIS` memiliki sisa kuota 1 kursi (`quota = 100`, `registered_count = 99`),
- **When** dua mahasiswa mengirimkan request pendaftaran secara bersamaan ke `POST /api/public/register`,
- **Then** hanya satu mahasiswa yang berhasil terdaftar (`201 Created`) dengan `registration_status = 'CONFIRMED'` dan `registered_count` menjadi `100`, sedangkan permintaan kedua ditolak dengan status `409 Conflict` ("Kuota acara telah penuh") tanpa melebihi batas kuota di database.

### AC-02: Isolasi Data Publik & Anti-Pemalsuan Presensi
- **Given** pengguna anonim mengakses browser DevTools atau mencoba memanggil Supabase PostgREST memakai `NEXT_PUBLIC_SUPABASE_ANON_KEY`,
- **When** pengguna mencoba membaca tabel `events`, `event_registrations`, `participants`, `app_users`, atau melakukan `PATCH` pada kolom `check_in_at` / `certificates`,
- **Then** PostgreSQL RLS menolak seluruh operasi tersebut dan tidak ada `totp_secret` maupun daftar email/telepon peserta lain yang bocor ke jaringan publik.

### AC-03: Verifikasi Presensi Proyektor 2-Tahap & Perangkat Terikat
- **Given** seorang peserta berstatus `CONFIRMED` pada acara yang pintu `is_checkin_open`-nya aktif,
- **When** peserta memasukkan PIN 6-digit dari layar proyektor ke `/tiket/[code]`,
- **Then** server memverifikasi HMAC-SHA256 TOTP pada jendela waktu 20 detik saat ini (dan 1 jendela sebelumnya sebagai toleransi), mencatat `check_in_at` secara atomik di database, dan menolak percobaan Check-Out jika `check_in_at` belum terisi.

### AC-04: Penerbitan & Verifikasi Sertifikat Unik
- **Given** peserta telah menyelesaikan `check_in_at`, `check_out_at`, dan mengisi evaluasi kegiatan,
- **When** peserta menekan tombol terbitkan sertifikat,
- **Then** PostgreSQL menaikkan `cert_seq_counter` secara atomik dan membuat baris pada tabel `certificates` dengan nomor seri unik serta `signer_name_snapshot` dari data `app_users` yang memiliki `can_sign_certificate = true`, dan halaman `/verify/[code]` memverifikasi sertifikat tersebut langsung dari index unik tanpa memuat seluruh tabel registrasi.

### AC-05: Logbook Magang & Ekspor Tanpa Ketergantungan `localStorage`
- **Given** mahasiswa magang login menggunakan akun sah dan menambah entri logbook pada tanggal tertentu serta mengunggah foto bukti,
- **When** mentor/staf login di perangkat berbeda dan memaraf logbook tersebut,
- **Then** data tersimpan permanen di PostgreSQL (`intern_logbooks`), file bukti tersimpan aman di bucket private dengan signed URL, dan ekspor `.xlsx` menampilkan nama pejabat serta tanggal/jam yang seragam dengan database.

### AC-06: Registrasi Mandiri Internal & Persetujuan `SUPER_ADMIN`
- **Given** seorang staf atau mahasiswa magang mendaftar akun baru melalui `/daftar-internal`,
- **When** pengguna mencoba mengajukan role `SUPER_ADMIN` atau mencoba login sebelum disetujui,
- **Then** pengajuan role `SUPER_ADMIN` ditolak (`400`/`403`), akun baru tersimpan berstatus `PENDING` (`is_active = false`), percobaan login ke `/api/auth/login` ditolak (`403`), dan akun baru hanya bisa login setelah `SUPER_ADMIN` menyetujuinya lewat `/admin/approvals` (yang sekaligus tercatat di `audit_logs`).

### AC-07: Isolasi Tampilan, Sidebar & Tombol Berbasis Role
- **Given** pengguna login sebagai `INTERN` atau `STAFF`,
- **When** pengguna membuka aplikasi atau mencoba menembak API di luar otoritasnya (`/api/staf/events`, `/api/staf/logbooks/paraf`, atau `/api/admin/approvals`),
- **Then** sidebar dan layar UI hanya menampilkan menu serta tombol milik role tersebut (tanpa `Buat Acara`, `Edit Acara`, `Asisten AI`, `Role Switcher`, atau menu `/admin/*` di akun `INTERN`), dan seluruh endpoint di luar wewenang mengembalikan status HTTP `403 Forbidden`.
