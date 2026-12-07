# DESIGN.md: Biro Kewirausahaan Universitas Mercu Buana (v3.0)

## Identity & Purpose
- **Product:** Sistem Informasi Terpadu Manajemen Magang & Presensi Event Biro Kewirausahaan Universitas Mercu Buana (UMB)
- **Visual Language:** Restrained Liquid Glass (UMB Navy & Royal Blue accents over calm solid `#FFFFFF` / `#F8FAFC` work surfaces, translucent frosted glass strictly reserved for navigation chrome and overlays).
- **Dial:** `ENERGY 3 / RHYTHM 2 / MOTION 2`
- **Users:** Pengunjung & Peserta Seminar (`PUBLIC`), Tim Mahasiswa Magang (`INTERN`), Staf Operasional (`STAFF`), Pejabat Penandatangan (`ADMIN`), dan Administrator Utama (`SUPER_ADMIN`).

## Restrained Liquid Glass Policy (v3.0, REQ-UX-01)
1. **Navigational Chrome & Overlays Only (`.glass` / `.glass-strong`):** Effects such as `backdrop-filter: blur(24px)`, translucent white stops (`rgba(255,255,255,0.86)` to `0.72`), hairline white specular edges, and ambient UMB mesh gradient background are strictly limited to:
   - Desktop Left Sidebar & Role Shell Header
   - Mobile Bottom Tab Bar (`/scanner`, `/portal`, `/magang`)
   - Interactive `SegmentedControl`, `LiquidSwitch`, and Modal / Slide-over Drawer overlays
2. **Solid Calm Work Surfaces (`surface-solid`):** All primary reading areas, tables, event catalogs, logbook rows, Kanban columns, and forms sit on solid `#FFFFFF` (cards/tables) or `#F8FAFC` (subtle workspace well) with crisp `1px solid #E2E8F0` borders (`radius: 16px` cards, `12px` fields, `9999px` capsule pills/buttons). Zero floating blur directly underneath dense text tables or form labels.
3. **Typography & Ergonomics:**
   - Font UI: `IBM Plex Sans`; Monospace tabular: `IBM Plex Mono` (`font-variant-numeric: tabular-nums`) ONLY for NIM, ticket tokens, serial numbers, audit IDs, and 20-second TOTP countdowns.
   - Minimum body/table text size: `14px` (0.875rem). Minimum metadata/badge size: `12px` (0.75rem).
   - Touch & Click Targets: All interactive buttons, nav links, and form inputs `>= 44px` height; mobile `/scanner` Bottom Tab Bar items and primary CTAs `>= 48px`.

## Strict 5-Role Layout & Access Isolation (REQ-UX-02)
- **`PUBLIC` (`/`, `/acara`, `/acara/[slug]`, `/tiket/[code]`, `/verify`, `/login`, `/daftar-internal`):** Public top bar without any internal admin/staff menu; all v3.0 events labeled `GRATIS` (`Rp 0`, zero price tiers); personal pass uses a 4-Step Progress Stepper (`Terdaftar -> Check-In -> Check-Out -> Evaluasi & E-Sertifikat`); `/login` contains zero demo quick-fill buttons.
- **`INTERN` (`/magang`, `/scanner`):** Dedicated isolated sidebar containing ONLY 3 items (`Tugas Saya`, `Logbook Harian`, `Posko Scanner`) plus account actions (`Ganti Sandi`, `Keluar`). Zero `STAFF`/`ADMIN`/`SUPER_ADMIN` buttons, zero `Role Switcher`, zero event creation/paraf controls. `/scanner` locks operator identity to active login session.
- **`STAFF` & `ADMIN` (`/staf/*`):** Operational sidebar (`Ringkasan`, `Manajemen Acara`, `Tugas Tim Magang`, `Review & Paraf Logbook`, `Posko & Proyektor`, `Asisten AI Gemini`). Contextual Event Picker appears only on Event & Posko screens, never cluttering Logbook/Overview headers. Zero `Administrasi Sistem` links.
- **`SUPER_ADMIN` (`/admin/approvals`, `/admin/users`, `/admin/audit`):** Dedicated top sidebar section **Administrasi Sistem** (`Antrean Approval` with live pending count badge, `Manajemen Pengguna`, `Audit Log Keamanan`) separated cleanly above `Operasional Biro`. Includes Role assignment, NIP/NIM, Official Title, `can_sign_certificate` authorization, and forced session revocation.

## Special Views (Projector & Print)
- **Projector Stage (`/scanner` Projector Mode):** Dark matte/glass stage (`#001C38` / `#081B33`) with high-contrast white telemetry (`17:1+`); dynamic 20s QR always sits on solid `#FFFFFF` (`padding >= 20px`) for effortless smartphone scanning.
- **Certificate Print (`@page { size: A4; margin: 12mm; }`):** Strip wallpaper, glass, blur, and shadows; render `<CertificateSheet />` with official signer snapshot from database on clean A4.

## Colour Tokens (WCAG AA/AAA Verified on Solid `#FFFFFF`)
- `--text`: `#131822` (17.4:1) | `--muted`: `#3F4A5A` (8.9:1) | `--border`: `#CBD5E1` / `#E2E8F0`
- `--primary`: `#003366` (UMB Navy, 12.6:1 on white) | `--accent`: `#0056A3` (UMB Royal Blue, 7.2:1 on white) | `--sky`: `#9CC3E6` (wallpaper mesh highlight only)
- `--surface`: `#FFFFFF` | `--surface-muted`: `#F8FAFC` | `--well`: `#E9F0F8` (input well with `1px solid #7A8B9E`, >= 3.2:1 border contrast)
- Pills (`>= 7:1` text contrast): positive `#04250E` on `#DCFAE5` (border `#6EE7B7`), warning `#92400E` on `#FFFBEB` (border `#FCD34D`), negative `#831C1E` on `#FFEDEA` (border `#FCA5A5`), brand `#003366` on `#DCEBFA` (border `#93C5FD`), neutral `#1E293B` on `#E2E8F0` (border `#94A3B8`)
