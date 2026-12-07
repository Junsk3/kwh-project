# Master Task Breakdown & Sprint Execution Tracker (TASKS.md)

**Proyek:** Sistem Informasi Terpadu Biro Kewirausahaan Universitas Mercu Buana (Project KWH)
**Acuan Teknis:** [REPAIR-REQUIREMENTS.md](file:///c:/Users/Juna/Documents/4.%20Magang/0%20Project%20KWH/docs/REPAIR-REQUIREMENTS.md)
**Aturan Eksekusi:** Setiap fase diselesaikan berurutan dan terverifikasi. Fase 3 (`figcraft`) wajib berhenti untuk mendapatkan persetujuan (ACC) desain dari pemilik produk sebelum kode UI baru ditulis pada Fase 4.

---

## 1. Peta Ketergantungan Antar-Fase

```mermaid
flowchart TD
    F0["Fase 0: Keputusan Terkunci dan Env (T-001..T-004)"] --> F1["Fase 1: RDBMS 3NF dan RPC Atomik (T-101..T-107)"]
    F1 --> F2["Fase 2: Keamanan Auth, RBAC, Gemini API (T-201..T-209)"]
    F0 --> F3["Fase 3: Desain Ulang UI/UX per Role di FigCraft (T-301..T-306)"]
    F3 --> GATE{"Gerbang Persetujuan Desain User (ACC)"}
    F2 --> F4["Fase 4: Implementasi Frontend Terisolasi per Role (T-401..T-409)"]
    GATE -->|ACC Diberikan| F4
    F4 --> F5["Fase 5: QA, Pen-Test RBAC dan Anti-Slop Gate (T-501..T-505)"]
```

---

## 2. Fase 0: Keputusan Produk Terkunci & Konfigurasi Awal (`T-001` s/d `T-004`)

Status: Fase 0 (`T-001` s/d `T-004`), Fase 1 (`T-101` s/d `T-107`), dan Fase 2 (`T-201` s/d `T-209`) selesai 100%. Desain UI/UX Fase 3 (`T-301` s/d `T-305`) telah dibuat di FigCraft dan menunggu ACC Juna (`T-306`) sebelum masuk Fase 4 (`frontend-dev`).

- [x] **`T-001` `[MUST]` Mekanisme Akun Pejabat, Staf & Magang via Registrasi + Approval `SUPER_ADMIN`**
  - **Keputusan Terkunci:** Akun baru (`ADMIN`, `STAFF`, `INTERN`) mendaftar mandiri melalui `/daftar-internal` (`approval_status = 'PENDING'`, `is_active = false`), lalu diverifikasi, ditetapkan role/NIP/jabatan/hak `can_sign_certificate`, dan disetujui oleh `SUPER_ADMIN` (Juna). Nol nama pejabat hardcoded di kode sumber.
- [x] **`T-002` `[MUST]` Skema Biaya Acara pada Rilis v3.0**
  - **Keputusan Terkunci:** Seluruh acara pada rilis produksi v3.0 diset `GRATIS` (`price_amount = 0`). Alur berbayar dan tabel `payment_transactions` masuk ke backlog v3.1.
- [x] **`T-003` `[SHOULD]` Integrasi Asisten Publikasi & Analitik Berbasis Gemini API**
  - **Keputusan Terkunci:** `AiEventAssistantModal.tsx` disambungkan ke **Gemini API** sungguhan di sisi server (`POST /api/staf/ai-assist`), khusus peran `SUPER_ADMIN`, `ADMIN`, dan `STAFF`, dengan rate limit dan status jujur bila kunci belum dikonfigurasi.
- [x] **`T-004` `[MUST]` Lengkapi Template `.env.example`**
  - **Owner:** `backend-dev`
  - **Target:** `.env.example`
  - **Rincian:** Tambahkan definisi variabel wajib `AUTH_COOKIE_SECRET`, `TOTP_MASTER_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `SUPER_ADMIN_EMAIL`, dan `SUPER_ADMIN_PASSWORD` beserta keterangan agar tidak pernah mem-commit nilai rahasia ke repositori.

---

## 3. Fase 1: Rombak RDBMS 3NF, Migrasi SQL & Fungsi Atomik RPC (`T-101` s/d `T-107`)

Tujuan: Mengubah skema basis data menjadi 13 tabel relasional aktif (3NF), mengeliminasi `localStorage` dump dan split-brain data, serta mengamankan integritas transaksi di PostgreSQL.
Referensi Kebutuhan: `REQ-DB-01` s/d `REQ-DB-05`.

- [x] **`T-101` `[MUST]` Tulis Skema Bersih 3NF 13 Tabel Aktif (`001_init_3nf_schema.sql`)**
  - **Owner:** `architect` -> `backend-dev`
  - **Target:** `supabase/migrations/001_init_3nf_schema.sql`
  - **Rincian:** Buat 13 tabel aktif (`study_programs`, `app_users`, `intern_profiles`, `participants`, `events`, `event_committees`, `event_registrations`, `attendance_logs`, `event_feedbacks`, `certificates`, `intern_tasks`, `intern_logbooks`, `audit_logs`). Sertakan `role IN ('SUPER_ADMIN', 'ADMIN', 'STAFF', 'INTERN')`, `approval_status IN ('PENDING', 'APPROVED', 'REJECTED')`, `can_sign_certificate`, Primary Key `uuid DEFAULT gen_random_uuid()`, tipe `date`/`time`/`timestamptz`, constraint `CHECK` (`price_type = 'GRATIS'`, `price_amount = 0`, `end_time > start_time`), serta `UNIQUE(event_id, participant_id)` dan `UNIQUE(intern_id, log_date)`.

- [x] **`T-102` `[MUST]` Buat PostgreSQL RPC Transaksional (`002_atomic_rpcs.sql`)**
  - **Owner:** `backend-dev`
  - **Target:** `supabase/migrations/002_atomic_rpcs.sql`
  - **Rincian:** Implementasikan 3 fungsi database atomik:
    1. `rpc_register_participant`: Kunci baris event dengan `SELECT ... FOR UPDATE`, cegah kuota jebol (`registered_count < quota`), tangani idempotensi pendaftaran ulang NIM yang sama.
    2. `rpc_record_attendance`: Validasi status gerbang dan urutan `IN` sebelum `OUT`, perbarui `event_registrations`, dan tulis jejak audit ke `attendance_logs`.
    3. `rpc_submit_feedback_and_issue_certificate`: Simpan evaluasi ke `event_feedbacks`, naikkan `events.cert_seq_counter` secara atomik, ambil snapshot nama/NIP/jabatan dari `app_users` yang memiliki `can_sign_certificate = true`, dan sisipkan baris baru ke `certificates`.

- [x] **`T-103` `[MUST]` Terapkan Kebijakan RLS Ketat & Private Storage (`003_strict_rls_and_storage.sql`)**
  - **Owner:** `backend-dev`
  - **Target:** `supabase/migrations/003_strict_rls_and_storage.sql`
  - **Rincian:** Cabut seluruh akses `SELECT`/`INSERT`/`UPDATE`/`DELETE` dari role `anon` pada ke-13 tabel operasional. Buat view aman `events_public_catalog` tanpa `totp_secret_encrypted` dan `class_fasttrack_code_hash`. Ubah bucket `logbook-proofs` menjadi **private**.

- [x] **`T-104` `[SHOULD]` Buat Skrip Seed Dev Bersih & Skrip Bootstrap `SUPER_ADMIN`**
  - **Owner:** `backend-dev`
  - **Target:** `supabase/migrations/004_seed_clean_dev.sql`, `scripts/bootstrap-super-admin.ts`
  - **Rincian:** Sediakan data referensi `study_programs` dan contoh event `GRATIS` untuk development lokal, serta skrip CLI `scripts/bootstrap-super-admin.ts` yang membaca `SUPER_ADMIN_EMAIL` dan `SUPER_ADMIN_PASSWORD` dari environment untuk membuat akun `SUPER_ADMIN` pertama tanpa menyisipkan kata sandi atau salt statis ke kode aplikasi `src/`.

- [x] **`T-105` `[MUST]` Perbarui Kontrak Tipe TypeScript (`src/lib/types.ts`)**
  - **Owner:** `architect` -> `backend-dev`
  - **Target:** `src/lib/types.ts`
  - **Rincian:** Sesuaikan seluruh interface (`UserRole` 4 peran internal, `ApprovalStatus`, `AppUser`, `InternProfile`, `Participant`, `BureauEvent`, `EventRegistration`, `AttendanceLog`, `EventFeedback`, `Certificate`, `InternTask`, `InternLogbook`, `AuditLog`) serta DTO request/response paginasi agar selaras dengan skema 3NF baru.

- [x] **`T-106` `[MUST]` Hapus Full-Table `localStorage` Dump & Realtime `SELECT *` Storm**
  - **Owner:** `backend-dev`
  - **Target:** `src/lib/db-service.ts`, `src/lib/supabase.ts`
  - **Rincian:** Hapus `fetchInitialDataFromDb()`, `readLocalSnapshot()`, `writeLocalSnapshot()`, dan listener 5-tabel penuh di `subscribeToRealtimeSync()`. Ganti dengan typed API fetcher client yang memanggil Next.js Route Handlers dengan pagination (`page`, `limit`).

- [x] **`T-107` `[MUST]` Verifikasi Skema SQL & Uji RPC Transaksional**
  - **Owner:** `qa-debugger`
  - **Target:** `supabase/migrations/*`
  - **Rincian:** Uji eksekusi migrasi 001 hingga 004, pastikan constraint `CHECK`/`UNIQUE` menolak input ilegal, dan uji simulasi pendaftaran paralel pada sisa kuota 1 kursi (verifikasi AC-01).

---

## 4. Fase 2: Hardening Keamanan, Approval `SUPER_ADMIN`, RBAC API & Gemini AI (`T-201` s/d `T-209`)

Tujuan: Menutup seluruh celah trust-boundary, memberlakukan registrasi mandiri dengan persetujuan `SUPER_ADMIN`, mengunci endpoint berdasarkan 5 role RBAC, dan menyambungkan Gemini API di server.
Referensi Kebutuhan: `REQ-SEC-01` s/d `REQ-SEC-09`.

- [x] **`T-201` `[MUST]` Upgrade Hashing Password, Auth Guard Terpadu & Middleware Route Guard**
  - **Owner:** `backend-dev`
  - **Target:** `src/lib/password.ts`, `src/lib/server-auth.ts`, `src/lib/auth.ts`, `src/proxy.ts`
  - **Rincian:** Naikkan iterasi `pbkdf2Sync` ke `210.000` dengan `sha512`. Buat `requireAuth(req, allowedRoles)` di `src/lib/server-auth.ts` yang memverifikasi tanda tangan HMAC-SHA256, `exp`, `approval_status = 'APPROVED'`, `is_active = true`, dan `session_version` di `app_users`. Perbarui `src/proxy.ts` untuk melindungi `/admin/:path*`, `/staf/:path*`, `/magang/:path*`, dan `/scanner/:path*` sesuai matriks role. Hapus `localStorage` auth session dari penentu akses.

- [x] **`T-202` `[MUST]` Bangun Registrasi Mandiri (`/api/auth/register`), Bersihkan `/api/auth/login` & Tambah `/api/auth/me`**
  - **Owner:** `backend-dev`
  - **Target:** `src/app/api/auth/register/route.ts`, `src/app/api/auth/login/route.ts`, `src/app/api/auth/change-password/route.ts`, `src/app/api/auth/me/route.ts`, `src/app/api/auth/logout/route.ts`
  - **Rincian:**
    1. `POST /api/auth/register`: Hanya terima `requestedRole IN ('ADMIN', 'STAFF', 'INTERN')` (tolak `SUPER_ADMIN`), simpan dengan `approval_status = 'PENDING'` dan `is_active = false`, dilindungi IP rate limiter.
    2. `POST /api/auth/login`: Hapus `SERVER_FALLBACK_STAFF_CREDENTIALS`, `admin1@gmail.com`, dan seluruh PIN deterministik (`123456`, 6 digit NIM, `umb-xxxx`). Tolak akun `PENDING`/`REJECTED` dengan HTTP `403` yang jelas, serta pasang rate limiter.
    3. `GET /api/auth/me` & `POST /api/auth/change-password`: Membaca sesi aktif langsung dari cookie `HttpOnly` dan mendukung penggantian kata sandi.

- [x] **`T-203` `[MUST]` Bangun Engine TOTP Kriptografis Server-Only & Endpoint Presensi**
  - **Owner:** `backend-dev`
  - **Target:** `src/lib/totp-server.ts`, `src/lib/anti-fraud.ts`, `src/app/api/projector/token/route.ts`, `src/app/api/presence/verify/route.ts`
  - **Rincian:** Pindahkan seluruh logika token dinamis ke `src/lib/totp-server.ts` berbasis `crypto.createHmac("sha256", ...)`. Lindungi `GET /api/projector/token` khusus peran `SUPER_ADMIN`, `ADMIN`, `STAFF`, atau `INTERN` yang bertugas sebagai `PROJECTOR_OP` di event terkait. Pastikan `POST /api/presence/verify` langsung memanggil `rpc_record_attendance` di server.

- [x] **`T-204` `[MUST]` Buat API Khusus `SUPER_ADMIN` (`/api/admin/*`) & API Staf (`/api/staf/*`)**
  - **Owner:** `backend-dev`
  - **Target:** `src/app/api/admin/approvals/route.ts`, `src/app/api/admin/users/route.ts`, `src/app/api/admin/users/[id]/approve/route.ts`, `src/app/api/admin/users/[id]/reject/route.ts`, `src/app/api/admin/audit-logs/route.ts`, `src/app/api/staf/events/route.ts`, `src/app/api/staf/events/[id]/route.ts`, `src/app/api/staf/events/[id]/registrations/route.ts`, `src/app/api/staf/events/[id]/bulk-import/route.ts`
  - **Rincian:** Seluruh rute `/api/admin/*` wajib memeriksa `role === 'SUPER_ADMIN'` dan mencatat perubahan ke `audit_logs` (approval, reject, perubahan role, status aktif, `can_sign_certificate`, pemutusan sesi `session_version`). Seluruh rute `/api/staf/*` mengizinkan `SUPER_ADMIN | ADMIN | STAFF` (menolak `INTERN` dengan `403`).

- [x] **`T-205` `[MUST]` Buat API Terproteksi untuk Magang & Operasional Scanner (`/api/magang/*`, `/api/scanner/*`)**
  - **Owner:** `backend-dev`
  - **Target:** `src/app/api/magang/tasks/route.ts`, `src/app/api/magang/logbooks/route.ts`, `src/app/api/staf/logbooks/paraf/route.ts`, `src/app/api/storage/upload-url/route.ts`, `src/app/api/scanner/scan/route.ts`, `src/app/api/scanner/ots/route.ts`
  - **Rincian:** Kunci `/api/magang/tasks` dan `/api/magang/logbooks` agar role `INTERN` hanya dapat mengakses dan mengubah miliknya sendiri (dan logbook yang belum `APPROVED`). Kunci `/api/staf/logbooks/paraf` khusus `STAFF | ADMIN | SUPER_ADMIN` (menolak `INTERN` dengan `403`). Kunci `/api/scanner/scan` dan `/api/scanner/ots` agar `actor_user_id` diambil otomatis dari sesi login. Sediakan signed upload/read URL di `/api/storage/upload-url`.

- [x] **`T-206` `[MUST]` Buat API Publik Aman & Terpaginasi (`/api/public/*`, `/api/certificates/verify`)**
  - **Owner:** `backend-dev`
  - **Target:** `src/app/api/public/events/route.ts`, `src/app/api/public/events/[slug]/route.ts`, `src/app/api/public/register/route.ts`, `src/app/api/public/tickets/[code]/route.ts`, `src/app/api/public/tickets/lookup/route.ts`, `src/app/api/public/evaluate/route.ts`, `src/app/api/certificates/verify/route.ts`
  - **Rincian:** Pastikan `/api/public/events` hanya membaca view aman tanpa `totp_secret` atau `class_fasttrack_code`. Pastikan `/api/public/tickets/lookup` mewajibkan kecocokan **NIM + Email** (atau kode tiket persis) untuk membuka pass pribadi. Optimalkan `/api/certificates/verify` agar query langsung ke tabel `certificates` berindex unik.

- [x] **`T-207` `[MUST]` Kunci Ulang Endpoint Email (`/api/send-ticket` & `/api/send-certificate`)**
  - **Owner:** `backend-dev`
  - **Target:** `src/app/api/send-ticket/route.ts`, `src/app/api/send-certificate/route.ts`
  - **Rincian:** Hapus bypass prefiks string. Wajibkan `registrationId` + validasi sesi internal (`STAFF`/`ADMIN`/`SUPER_ADMIN`) atau token pass pemilik yang sah, ambil alamat email tujuan dan detail acara/sertifikat langsung dari PostgreSQL di server, lalu terapkan rate limit pengiriman ulang.

- [x] **`T-208` `[SHOULD]` Ganti Paket `xlsx` Rentan & Perketat CSP**
  - **Owner:** `backend-dev`
  - **Target:** `package.json`, `src/lib/excel-export.ts`, `next.config.ts`
  - **Rincian:** Migrasikan ekspor logbook `.xlsx` dari `xlsx@0.18.5` ke `exceljs` dengan mempertahankan sanitasi formula cell. Hapus `'unsafe-eval'` dari CSP di `next.config.ts` untuk environment produksi.

- [x] **`T-209` `[SHOULD]` Bangun Endpoint Gemini API Server-Side (`POST /api/staf/ai-assist`)**
  - **Owner:** `backend-dev`
  - **Target:** `src/app/api/staf/ai-assist/route.ts`
  - **Rincian:** Hubungkan ke **Gemini API** menggunakan `process.env.GEMINI_API_KEY` (server-only, dibatasi khusus role `SUPER_ADMIN | ADMIN | STAFF`, tolak `INTERN` dengan `403`), dilengkapi validasi payload input, rate limiter per user, dan pesan HTTP `503` yang jelas bila `GEMINI_API_KEY` belum disetel. Mendukung 2 mode: `COPYWRITER` (draft deskripsi/WA/IG acara) dan `EVALUATION_SUMMARY` (merangkum komentar nyata dari `event_feedbacks`).

---

## 5. Fase 3: Desain Ulang UI/UX per Role & Approval Gate di FigCraft (`T-301` s/d `T-306`) [MANDATORY USER ACC GATE]

Tujuan: Merancang ulang tampilan yang tenang, modern, bersih dari elemen demo, dan memisahkan layout, sidebar, serta tombol secara tegas untuk ke-5 role sebelum kode UI ditulis.
Referensi Kebutuhan: `REQ-UX-01` s/d `REQ-UX-09`.

- [x] **`T-301` `[MUST]` Perbarui `DESIGN.md` & Susun Token Sistem Desain di FigCraft**
  - **Owner:** `figcraft`
  - **Target:** `DESIGN.md`, `design/biro-kwu-v3.figcraft`
  - **Rincian:** Tetapkan aturan *Restrained Liquid Glass*: efek kaca/blur hanya untuk sidebar, bottom bar mobile, segmented control, dan modal; permukaan kerja utama, tabel, dan formulir menggunakan bidang solid tenang (`#FFFFFF` / `#F8FAFC`) dengan tipografi minimal `14px` isi dan `12px` metadata.

- [x] **`T-302` `[MUST]` Desain Layar Publik, Login & Registrasi Internal**
  - **Owner:** `figcraft`
  - **Target:** `design/biro-kwu-v3.figcraft`
  - **Rincian:** Desain `/`, `/acara`, `/acara/[slug]` (semua acara `GRATIS`), `/tiket/[code]` (*4-Step Progress Stepper*), `/verify`, `/login` bersih (tanpa pintasan akun demo), dan `/daftar-internal` (form pengajuan akun menunggu persetujuan `SUPER_ADMIN`).

- [x] **`T-303` `[MUST]` Desain Layar Terisolasi Khusus `INTERN` (`/magang` & `/scanner` Mobile)**
  - **Owner:** `figcraft`
  - **Target:** `design/biro-kwu-v3.figcraft`
  - **Rincian:** Desain sidebar ringkas khusus `INTERN` (hanya 3 menu: `Tugas Saya`, `Logbook Harian`, `Posko Scanner`, tanpa satu pun tombol/menu staf atau admin) dan layout mobile `/scanner` dengan *Bottom Tab Bar* (`>= 48px`) serta identitas petugas terkunci sesi.

- [x] **`T-304` `[MUST]` Desain Layar Operasional Khusus `STAFF` & `ADMIN` (`/staf/*`)**
  - **Owner:** `figcraft`
  - **Target:** `design/biro-kwu-v3.figcraft`
  - **Rincian:** Desain sidebar operasional Staf/Kabiro (Ringkasan, Manajemen Acara, Tugas Tim Magang, Review & Paraf Logbook, Posko Lapangan & Proyektor), header kontekstual (pemilih acara hanya di halaman acara), tabel peserta terpaginasi, dan modal Asisten Gemini AI.

- [x] **`T-305` `[MUST]` Desain Panel Khusus `SUPER_ADMIN` (`/admin/approvals`, `/admin/users`, `/admin/audit`)**
  - **Owner:** `figcraft`
  - **Target:** `design/biro-kwu-v3.figcraft`
  - **Rincian:** Desain sidebar khusus `SUPER_ADMIN` (seksi **Administrasi Sistem** teratas + menu operasional), halaman antrean approval pendaftar `/daftar-internal`, form penetapan role/NIP/jabatan/`can_sign_certificate`, dan tabel audit log keamanan.

- [x] **`T-306` `[MUST]` Ekspor Preview `@2x` PNG Seluruh Role & Gerbang Persetujuan (ACC) User**
  - **Owner:** `figcraft` -> `Orchestrator` -> `User`
  - **Target:** Ekspor PNG dari `design/biro-kwu-v3.figcraft`
  - **Rincian:** Ekspor preview seluruh layar untuk ke-5 role (`PUBLIC`, `INTERN`, `STAFF`/`ADMIN`, `SUPER_ADMIN`) dan tampilkan kepada Juna. **BERHENTI DI SINI**: jangan memulai Fase 4 sebelum Juna menyatakan ACC atas desain final.

---

## 6. Fase 4: Implementasi Frontend Terisolasi per Role & Integrasi Penuh (`T-401` s/d `T-409`)

Tujuan: Mengimplementasikan desain yang telah di-ACC ke rute Next.js App Router yang modular, terisolasi per peran, dan tersambung ke seluruh API Fase 2.
Referensi Kebutuhan: `REQ-UX-01` s/d `REQ-UX-09`.

- [x] **`T-401` `[MUST]` Refactor `globals.css`, Komponen Primitif & 4 Layout Navigasi Terpisah**
  - **Owner:** `frontend-dev`
  - **Target:** `src/app/globals.css`, `src/components/layouts/PublicLayout.tsx`, `InternLayout.tsx`, `StaffLayout.tsx`, `SuperAdminLayout.tsx`, `src/components/ui/*`
  - **Rincian:** Terapkan permukaan solid untuk panel kerja, batasi `.glass` pada chrome navigasi, pastikan semua tap target `>= 44px`, dan buat 4 shell layout terpisah dengan sidebar/menu khusus per role tanpa ada `Role Switcher` lagi.

- [x] **`T-402` `[MUST]` Bangun Halaman Publik (`/`, `/acara`, `/acara/[slug]`)**
  - **Owner:** `frontend-dev`
  - **Target:** `src/app/page.tsx`, `src/app/acara/page.tsx`, `src/app/acara/[slug]/page.tsx`
  - **Rincian:** Hubungkan ke `/api/public/events` dan `/api/public/register` (seluruh event `GRATIS` v3.0). Hapus banner "acara aktif" di halaman katalog, hapus placeholder pembocor kode fast-track, dan hapus nilai default kelas otomatis.

- [x] **`T-403` `[MUST]` Bangun Halaman *Personal Ticket Pass* (`/tiket`, `/tiket/[code]`) & Pembaruan `/verify`**
  - **Owner:** `frontend-dev`
  - **Target:** `src/app/tiket/page.tsx`, `src/app/tiket/[code]/page.tsx`, `src/app/verify/page.tsx`, `src/app/verify/[code]/page.tsx`, `src/components/CertificateSheet.tsx`, `src/components/CertificateModal.tsx`
  - **Rincian:** Bangun pencarian tiket aman (NIM + Email), pass 4-tahap, verifikasi presensi proyektor (`/api/presence/verify`), form evaluasi bersih tanpa teks template, dan `CertificateSheet` yang membaca snapshot nama/NIP penandatangan resmi dari server.

- [x] **`T-404` `[MUST]` Bangun `/login`, `/daftar-internal` & `/ganti-sandi`**
  - **Owner:** `frontend-dev`
  - **Target:** `src/app/login/page.tsx`, `src/app/daftar-internal/page.tsx`, `src/app/ganti-sandi/page.tsx`
  - **Rincian:** Hapus seluruh tombol *"Pintasan Identitas Akun Resmi"* di `/login`. Bangun `/daftar-internal` untuk registrasi akun staf/kabiro/magang dengan status tunggu persetujuan `SUPER_ADMIN`, serta `/ganti-sandi` untuk ubah kata sandi wajib atau mandiri.

- [x] **`T-405` `[MUST]` Dekomposisi `BiroKwuWorkspace.tsx` menjadi Modul `/staf/*` (`STAFF` & `ADMIN`)**
  - **Owner:** `frontend-dev`
  - **Target:** `src/app/staf/layout.tsx`, `src/app/staf/page.tsx`, `src/app/staf/acara/page.tsx`, `src/app/staf/acara/[id]/page.tsx`, `src/app/staf/tugas/page.tsx`, `src/app/staf/logbook/page.tsx`, `src/components/EventManagerModal.tsx`
  - **Rincian:** Pecah komponen raksasa 2.666 baris menjadi modul khusus staf/pimpinan dengan header kontekstual, tabel peserta terpaginasi + card-list mobile, sakelar gerbang terhubung API, delegasi Kanban, paraf logbook, dan input waktu `type="time"`.

- [x] **`T-406` `[MUST]` Bangun Workspace Terisolasi Khusus `INTERN` (`/magang`)**
  - **Owner:** `frontend-dev`
  - **Target:** `src/app/magang/layout.tsx`, `src/app/magang/page.tsx`, `src/components/InternLogbookManager.tsx`, `src/lib/excel-export.ts`
  - **Rincian:** Tampilkan hanya tugas milik magang yang sedang login dan logbook pribadinya (tanpa tombol buat tugas, tanpa tombol edit acara, tanpa tombol paraf, tanpa dropdown pilih intern lain). Gunakan `type="time"`/`type="date"`, signed upload ke bucket private, dan `exceljs` untuk ekspor `.xlsx` dengan data mentor/penandatangan dari database.

- [x] **`T-407` `[MUST]` Bangun Aplikasi Lapangan `/scanner` Mobile-First**
  - **Owner:** `frontend-dev`
  - **Target:** `src/app/scanner/page.tsx`, `src/components/ScannerAndProjectorView.tsx`, `src/components/CameraQrScannerModal.tsx`
  - **Rincian:** Tambahkan *Bottom Navigation Bar* di HP, kunci identitas petugas sesuai sesi login, sembunyikan tab Proyektor bila user bukan `STAFF`/`ADMIN`/`SUPER_ADMIN`/`PROJECTOR_OP`, aktifkan mode *Continuous Scan*, hubungkan Proyektor ke `GET /api/projector/token`, dan hapus seluruh tombol simulasi cepat peserta.

- [x] **`T-408` `[SHOULD]` Sambungkan `AiEventAssistantModal.tsx` ke Gemini API & Bersihkan Kode Lama**
  - **Owner:** `frontend-dev`
  - **Target:** `src/components/AiEventAssistantModal.tsx`, hapus `src/components/workspace/BiroKwuWorkspace.tsx`, bersihkan `src/lib/initial-data.ts`
  - **Rincian:** Sambungkan modal asisten ke `POST /api/staf/ai-assist` (khusus `STAFF`, `ADMIN`, `SUPER_ADMIN`), tampilkan status loading/error/kuota jujur, dan pastikan `BiroKwuWorkspace.tsx` serta `initial-data.ts` tidak lagi terpakai di bundle produksi.

- [x] **`T-409` `[MUST]` Bangun Panel Khusus `SUPER_ADMIN` (`/admin/approvals`, `/admin/users`, `/admin/audit`)**
  - **Owner:** `frontend-dev`
  - **Target:** `src/app/admin/layout.tsx`, `src/app/admin/approvals/page.tsx`, `src/app/admin/users/page.tsx`, `src/app/admin/audit/page.tsx`
  - **Rincian:** Bangun antarmuka antrean pendaftar baru untuk disetujui/ditolak dengan penetapan role final, NIP, jabatan, dan hak penandatangan sertifikat (`can_sign_certificate`), halaman manajemen akun aktif & pencabutan sesi, serta halaman peninjauan `audit_logs`.

---

## 7. Fase 5: Verifikasi Akhir QA, Pen-Test RBAC & Anti-Slop Delivery Gate (`T-501` s/d `T-505`)

Tujuan: Memastikan sistem bebas bug, celah keamanan tertutup, isolasi antar role teruji penuh, dan lulus pemeriksaan UI/UX serta aksesibilitas.

- [x] **`T-501` `[MUST]` Verifikasi Build, Lint & Type Safety**
  - **Owner:** `qa-debugger`
  - **Perintah:** `npm run lint`, `npx tsc --noEmit`, `npm run build`
  - **Kriteria Lulus:** Zero error dan zero warning tipe TypeScript.

- [x] **`T-502` `[MUST]` Pengujian Keamanan, Trust-Boundary & Matriks RBAC 5 Role**
  - **Owner:** `qa-debugger`
  - **Rincian:** Verifikasi langsung bahwa:
    1. Query `anon` ke 13 tabel sensitif ditolak RLS dan `totp_secret` tidak muncul di payload `/acara` atau `/api/public/events`.
    2. Endpoint `/api/send-ticket` dan `/api/send-certificate` menolak target email sembarang.
    3. Akun `PENDING` dan `REJECTED` ditolak saat login; registrasi `SUPER_ADMIN` lewat `/api/auth/register` ditolak; PIN `123456` dan akun `admin1@gmail.com` sudah mati total.
    4. Role `INTERN` ditolak `403` saat mengakses `/api/staf/*`, `/api/admin/*`, `/api/staf/ai-assist`, maupun `/api/staf/logbooks/paraf`; role `STAFF` & `ADMIN` ditolak `403` di `/api/admin/*`.
    5. Pendaftaran paralel pada sisa kuota 1 kursi tidak melebihi batas kuota.

- [x] **`T-503` `[MUST]` Audit Aksesibilitas, Anti-Slop & Isolasi Tombol UI (`uiux-auditor`)**
  - **Owner:** `uiux-auditor`
  - **Rincian:** Verifikasi di browser nyata bahwa akun `INTERN` sama sekali tidak merender `Role Switcher`, `Edit Acara`, `Buat Acara`, `Asisten AI`, `Paraf`, atau menu `/admin/*`; cek kontras WCAG AA (`>= 4.5:1` teks normal, `>= 3:1` kontrol non-teks) serta navigasi penuh via keyboard (`Tab`, `Enter`, `Escape`).

- [x] **`T-504` `[MUST]` Audit Responsivitas Mobile (`360px` s/d `1440px`)**
  - **Owner:** `uiux-auditor`
  - **Rincian:** Verifikasi seluruh halaman pada lebar viewport `360px`, `768px`, dan `1440px` via Chrome DevTools MCP: pastikan tidak ada horizontal scroll leak, seluruh tap target `>= 44 x 44 px`, dan state empty/loading/error tampil informatif.

- [x] **`T-505` `[SHOULD]` Sinkronisasi Dokumentasi Akhir**
  - **Owner:** `architect` / `pm-strategist`
  - **Target:** `docs/ARCHITECTURE.md`, `docs/PRD.md`, `docs/PLAN.md`
  - **Rincian:** Perbarui diagram ERD 13 tabel, daftar Route Handlers, matriks RBAC 5 role, dan status milestone pada dokumentasi proyek agar 100% akurat sesuai implementasi final.
