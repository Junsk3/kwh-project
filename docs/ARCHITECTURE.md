# System Architecture Document v3.0 (Produksi)
## Sistem Informasi Terpadu Biro Kewirausahaan Universitas Mercu Buana

---

## 1. Arsitektur Tingkat Tinggi

```mermaid
flowchart TD
    subgraph Client["Frontend Terisolasi 5 Role (Restrained Liquid Glass)"]
        PUB["PublicLayout (/acara, /acara/[slug], /tiket, /verify, /login, /daftar-internal)"]
        INT["InternLayout (/magang Kanban Geser, /magang/logbook, /scanner)"]
        STF["StaffLayout (/staf, /staf/acara, /staf/tugas Kanban Geser, /staf/logbook, /scanner)"]
        ADM["SuperAdminLayout (/admin/approvals, /admin/users, /admin/audit)"]
    end

    subgraph Server["Next.js 16.4.5 App Router & Edge Guard"]
        PRX["src/proxy.ts (Route Guard + CSP Produksi)"]
        AUTH["HMAC-SHA256 HttpOnly Cookie + PBKDF2-SHA512 210k + Session Version"]
        API["Route Handlers (/api/auth/*, /api/admin/*, /api/staf/*, /api/magang/*, /api/scanner/*, /api/public/*)"]
    end

    subgraph Services["Layanan Server-Only"]
        TOTP["totp-server.ts (AES-256-GCM + 20s HMAC-SHA256)"]
        AI["gemini-server.ts (Gemini API Copywriter & Evaluasi)"]
        XLS["excel-export.ts (ExcelJS + Formula Sanitizer)"]
        MAIL["Resend Email API (E-Tiket & E-Sertifikat DB-Backed)"]
    end

    subgraph DB["Supabase PostgreSQL 3NF & Private Storage"]
        PG[("13 Tabel 3NF + 4 Atomic RPC + RLS service_role Only")]
        ST["Private Bucket: logbook-proofs (Signed Upload/Read URL)"]
    end

    PUB & INT & STF & ADM --> PRX --> AUTH --> API
    API --> TOTP & AI & XLS & MAIL
    API --> PG
    API --> ST
```

---

## 2. Skema Basis Data 3NF (13 Tabel Aktif + Rate Limit)

Migrasi berada di `supabase/migrations/`:
- `000_archive_legacy_v2.sql`: mengarsipkan tabel v2.x lama ke schema privat `legacy_v2_backup`.
- `001_init_3nf_schema.sql`: 13 tabel relasional 3NF (`study_programs`, `app_users`, `intern_profiles`, `events`, `event_committees`, `participants`, `event_registrations`, `attendance_logs`, `event_feedbacks`, `certificates`, `intern_tasks`, `intern_logbooks`, `audit_logs`) ditambah `rate_limit_buckets`.
- `002_atomic_rpcs.sql`: 4 fungsi RPC atomik (`rpc_register_participant`, `rpc_record_attendance`, `rpc_submit_feedback_and_issue_certificate`, `rpc_check_rate_limit`).
- `003_strict_rls_and_storage.sql`: RLS ketat (`service_role` only), view aman `events_public_catalog`, dan bucket privat `logbook-proofs`.
- `004_seed_clean_dev.sql`: seed 7 data master `study_programs` Universitas Mercu Buana.

```mermaid
erDiagram
    study_programs ||--o{ intern_profiles : "program_studi"
    study_programs ||--o{ participants : "program_studi"
    app_users ||--o| intern_profiles : "profil_magang"
    app_users ||--o{ events : "signer_pic_creator"
    events ||--o{ event_committees : "panitia"
    intern_profiles ||--o{ event_committees : "bertugas"
    events ||--o{ event_registrations : "peserta_acara"
    participants ||--o{ event_registrations : "mendaftar"
    event_registrations ||--o{ attendance_logs : "riwayat_presensi"
    event_registrations ||--o| event_feedbacks : "evaluasi"
    event_registrations ||--o| certificates : "sertifikat"
    intern_profiles ||--o{ intern_tasks : "tugas_kanban"
    intern_profiles ||--o{ intern_logbooks : "logbook_harian"
    app_users ||--o{ audit_logs : "jejak_audit"
```

---

## 3. Matriks Kontrol Akses (RBAC 5 Role)

| Grup Endpoint / Rute | `PUBLIC` | `INTERN` | `STAFF` | `ADMIN` | `SUPER_ADMIN` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `/acara`, `/tiket`, `/verify`, `/api/public/*` | Ya | Ya | Ya | Ya | Ya |
| `/daftar-internal`, `POST /api/auth/register` (`ADMIN`/`STAFF`/`INTERN`) | Ya | Ya | Ya | Ya | Ya |
| `/magang`, `/magang/logbook`, `/api/magang/*` (milik sendiri untuk `INTERN`) | Tidak | Milik Sendiri | Semua | Semua | Semua |
| `/scanner`, `/api/scanner/*` | Tidak | Ya | Ya | Ya | Ya |
| `GET /api/projector/token` | Tidak | Khusus `PROJECTOR_OP` | Ya | Ya | Ya |
| `/staf/*`, `/api/staf/events/*`, `/api/staf/directory`, `/api/staf/logbooks/paraf`, `/api/staf/ai-assist` | Tidak | Tidak (403) | Ya | Ya | Ya |
| `DELETE /api/staf/events/[id]` (event 0 peserta) | Tidak | Tidak (403) | Tidak (403) | Ya | Ya |
| `/admin/*`, `/api/admin/approvals`, `/api/admin/users/*`, `/api/admin/audit-logs` | Tidak | Tidak (403) | Tidak (403) | Tidak (403) | Ya |

---

## 4. Inventaris Route Handlers Produksi

- **Autentikasi:** `/api/auth/register`, `/api/auth/login`, `/api/auth/me`, `/api/auth/change-password`, `/api/auth/logout`
- **Super Admin:** `/api/admin/approvals`, `/api/admin/users`, `/api/admin/users/[id]/approve`, `/api/admin/users/[id]/reject`, `/api/admin/audit-logs`
- **Staf & Pimpinan:** `/api/staf/events`, `/api/staf/events/[id]`, `/api/staf/events/[id]/registrations`, `/api/staf/events/[id]/bulk-import`, `/api/staf/directory`, `/api/staf/logbooks/paraf`, `/api/staf/ai-assist`
- **Magang & Penyimpanan:** `/api/magang/tasks`, `/api/magang/logbooks`, `/api/storage/upload-url`
- **Posko Lapangan & Proyektor:** `/api/scanner/scan`, `/api/scanner/ots`, `/api/projector/token`
- **Publik, Presensi, Sertifikat & Email:** `/api/public/events`, `/api/public/events/[slug]`, `/api/public/study-programs`, `/api/public/register`, `/api/public/tickets/[code]`, `/api/public/tickets/lookup`, `/api/public/evaluate`, `/api/presence/verify`, `/api/certificates/verify`, `/api/send-ticket`, `/api/send-certificate`
