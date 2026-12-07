# Product Requirements Document (PRD) v3.0 (Produksi)
## Sistem Informasi Terpadu Biro Kewirausahaan Universitas Mercu Buana

---

## 1. Ringkasan Produk

Sistem Informasi Biro Kewirausahaan Universitas Mercu Buana mengelola siklus penuh kegiatan kewirausahaan kampus (seluruhnya `GRATIS` pada rilis v3.0), presensi anti-kecurangan dua tahap, penerbitan E-Sertifikat resmi terverifikasi, serta tata kelola operasional mahasiswa magang berbasis papan Kanban Geser dan logbook berparaf.

---

## 2. Persona & Isolasi Ruang Kerja (5 Role)

| Role | Rute Utama | Kemampuan Utama | Batasan Ketat |
| :--- | :--- | :--- | :--- |
| **`PUBLIC`** | `/acara`, `/acara/[slug]`, `/tiket`, `/tiket/[code]`, `/verify` | Jelajahi katalog kegiatan gratis, daftar peserta, buka pass QR 4 tahap, presensi proyektor, isi evaluasi, cetak/verifikasi E-Sertifikat. | Tidak mengakses data internal, secret TOTP, atau panel staf/admin. |
| **`INTERN`** | `/magang`, `/magang/logbook`, `/scanner` | Papan Kanban Geser pribadi (`Tugas Saya`), pencatatan logbook harian + unggah bukti privat + ekspor `.xlsx`, pemindai gerbang/OTS. | Sidebar hanya 3 menu; tidak ada tombol buat acara, buat tugas, paraf, AI, atau panel `/admin`. |
| **`STAFF`** | `/staf`, `/staf/acara`, `/staf/tugas`, `/staf/logbook`, `/scanner` | Buat/kelola kegiatan gratis, atur gerbang Check-In/Check-Out, impor massal CSV, delegasi Kanban Geser, paraf logbook massal, Asisten Gemini AI, Proyektor. | Tidak dapat mengakses `/admin/*` dan tidak dapat menghapus acara. |
| **`ADMIN`** | `/staf/*`, `/scanner` | Seluruh kewenangan `STAFF`, ditambah penghapusan acara kosong dan hak penandatangan E-Sertifikat bila diaktifkan oleh `SUPER_ADMIN`. | Tidak dapat mengakses persetujuan akun atau audit sistem `/admin/*`. |
| **`SUPER_ADMIN`** | `/admin/approvals`, `/admin/users`, `/admin/audit`, ditambah `/staf/*` | Menyetujui/menolak pengajuan akun `/daftar-internal`, menetapkan peran final, NIP, jabatan sertifikat, `can_sign_certificate`, mencabut sesi aktif, dan meninjau log audit keamanan. | Hanya dibuat melalui skrip bootstrap CLI server (`scripts/bootstrap-super-admin.ts`), tidak dapat didaftarkan dari formulir publik. |

---

## 3. Alur Bisnis Utama v3.0

1. **Self-Registration & Approval Internal:** Staf, Pimpinan, atau Mahasiswa Magang mendaftar melalui `/daftar-internal` dengan status awal `PENDING` (`is_active = false`). `SUPER_ADMIN` memeriksa dan mengaktifkan akun dari `/admin/approvals`.
2. **Kegiatan Gratis & Registrasi Atomik:** Seluruh kegiatan diterbitkan dengan `price_type = 'GRATIS'` dan `price_amount = 0`. Pendaftaran publik menggunakan `rpc_register_participant` agar kuota tidak pernah melampaui batas saat pendaftar masuk bersamaan.
3. **Presensi Anti-Titip Absen & E-Sertifikat Dinamis:** Check-In dan Check-Out diverifikasi melalui pemindai petugas (`/scanner`) atau token TOTP dinamis 20 detik proyektor (`/api/projector/token` + `/api/presence/verify`). Setelah presensi lengkap dan evaluasi diisi, `rpc_submit_feedback_and_issue_certificate` menerbitkan E-Sertifikat dengan snapshot nama, NIP, dan jabatan pejabat penandatangan dari database.
4. **Kanban Geser & Logbook Berparaf:** Staf mendelegasikan tugas pada `/staf/tugas`, dan mahasiswa magang menggeser progres kartu di `/magang` (drag-and-drop maupun tombol panah aksesibel). Logbook harian disimpan dengan lampiran bucket privat dan diparaf pembimbing di `/staf/logbook`.
5. **Asisten Gemini AI Server-Side:** Tersedia bagi `STAFF`, `ADMIN`, dan `SUPER_ADMIN` melalui `POST /api/staf/ai-assist` untuk menyusun materi publikasi acara dan merangkum evaluasi nyata peserta.
