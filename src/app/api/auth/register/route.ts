import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { hashPassword, validatePasswordStrength } from "@/lib/password";
import { checkRateLimit, getClientIpHash } from "@/lib/rate-limit";
import { writeAuditLog } from "@/lib/audit";
import { isUuid, isValidEmail, sanitizeTextParam } from "@/lib/api-utils";
import { UserRole } from "@/lib/types";

const ALLOWED_SELF_REGISTER_ROLES: Exclude<UserRole, "SUPER_ADMIN">[] = [
  "ADMIN",
  "STAFF",
  "INTERN",
];

export async function POST(req: Request) {
  try {
    if (!supabaseAdmin) {
      return NextResponse.json(
        {
          ok: false,
          message: "Layanan basis data server belum dikonfigurasi.",
        },
        { status: 503 }
      );
    }

    const ipHash = getClientIpHash(req);
    const rate = await checkRateLimit(`register:${ipHash}`, 5, 900);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          ok: false,
          message: `Terlalu banyak percobaan pendaftaran akun. Coba lagi dalam ${rate.retryAfterSeconds} detik.`,
        },
        { status: 429 }
      );
    }

    const body = await req.json();
    const requestedRoleRaw = String(body?.requestedRole || "")
      .trim()
      .toUpperCase();

    if (requestedRoleRaw === "SUPER_ADMIN") {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Peran SUPER_ADMIN tidak dapat didaftarkan melalui formulir publik.",
        },
        { status: 403 }
      );
    }

    if (
      !ALLOWED_SELF_REGISTER_ROLES.includes(
        requestedRoleRaw as Exclude<UserRole, "SUPER_ADMIN">
      )
    ) {
      return NextResponse.json(
        {
          ok: false,
          message: "Peran yang diajukan tidak valid (pilih ADMIN, STAFF, atau INTERN).",
        },
        { status: 400 }
      );
    }

    const requestedRole = requestedRoleRaw as Exclude<UserRole, "SUPER_ADMIN">;
    const fullName = String(body?.fullName || "").trim().slice(0, 120);
    const email = String(body?.email || "").trim().toLowerCase().slice(0, 120);
    const usernameOrNim = sanitizeTextParam(
      body?.usernameOrNim || body?.nim || email,
      60
    );
    const password = String(body?.password || "").trim();
    const nipOrNim = sanitizeTextParam(body?.nipOrNim || body?.nim || "", 40) || null;
    const title = String(body?.title || "").trim().slice(0, 100) || null;
    const phoneWa = sanitizeTextParam(body?.phoneWa || "", 30) || null;
    const studyProgramId = isUuid(body?.studyProgramId)
      ? body.studyProgramId
      : null;

    if (!fullName || !email || !usernameOrNim || !password) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Nama lengkap, email, username/NIM, dan kata sandi wajib diisi.",
        },
        { status: 400 }
      );
    }

    if (!isValidEmail(email)) {
      return NextResponse.json(
        { ok: false, message: "Format alamat email tidak valid." },
        { status: 400 }
      );
    }

    const pwCheck = validatePasswordStrength(password);
    if (!pwCheck.valid) {
      return NextResponse.json(
        { ok: false, message: pwCheck.message },
        { status: 400 }
      );
    }

    if (requestedRole === "INTERN" && !nipOrNim) {
      return NextResponse.json(
        {
          ok: false,
          message: "Nomor Induk Mahasiswa (NIM) wajib diisi untuk pendaftar magang.",
        },
        { status: 400 }
      );
    }

    // Cek duplikasi email, username_or_nim, atau NIM intern
    const [{ data: byEmail }, { data: byUsername }, { data: byInternNim }] =
      await Promise.all([
        supabaseAdmin
          .from("app_users")
          .select("id")
          .ilike("email", email)
          .maybeSingle(),
        supabaseAdmin
          .from("app_users")
          .select("id")
          .ilike("username_or_nim", usernameOrNim)
          .maybeSingle(),
        requestedRole === "INTERN" && nipOrNim
          ? supabaseAdmin
              .from("intern_profiles")
              .select("id")
              .eq("nim", nipOrNim)
              .maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

    if (byEmail || byUsername || byInternNim) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Email atau Username/NIM tersebut sudah terdaftar di sistem.",
        },
        { status: 409 }
      );
    }

    const { salt, hash } = hashPassword(password);

    const { data: createdUser, error: insertErr } = await supabaseAdmin
      .from("app_users")
      .insert({
        email,
        username_or_nim: usernameOrNim,
        password_hash: hash,
        password_salt: salt,
        full_name: fullName,
        nip_or_nim: nipOrNim,
        role: requestedRole,
        title:
          title ||
          (requestedRole === "ADMIN"
            ? "Calon Pimpinan / Admin Biro KWU"
            : requestedRole === "STAFF"
            ? "Calon Staf Operasional Biro KWU"
            : "Calon Mahasiswa Magang Biro KWU"),
        can_sign_certificate: false,
        approval_status: "PENDING",
        must_change_password: false,
        is_active: false,
        session_version: 1,
      })
      .select("id, email, username_or_nim, full_name, role, approval_status")
      .single();

    if (insertErr || !createdUser) {
      return NextResponse.json(
        {
          ok: false,
          message: insertErr?.message || "Gagal menyimpan pengajuan akun baru.",
        },
        { status: 500 }
      );
    }

    if (requestedRole === "INTERN" && nipOrNim) {
      await supabaseAdmin.from("intern_profiles").insert({
        user_id: createdUser.id,
        nim: nipOrNim,
        study_program_id: studyProgramId,
        phone_wa: phoneWa,
        work_unit: "Biro Kewirausahaan UMB",
        default_duty: "GATE_SCANNER",
      });
    }

    await writeAuditLog({
      actorUserId: createdUser.id,
      action: "USER_SELF_REGISTER_PENDING",
      entityType: "app_users",
      entityId: createdUser.id,
      metadata: {
        requestedRole,
        email,
        usernameOrNim,
      },
      req,
    });

    return NextResponse.json(
      {
        ok: true,
        message:
          "Pengajuan akun berhasil dikirim. Silakan tunggu verifikasi dan persetujuan Super Admin sebelum masuk.",
        user: {
          id: createdUser.id,
          email: createdUser.email,
          usernameOrNim: createdUser.username_or_nim,
          fullName: createdUser.full_name,
          role: createdUser.role,
          approvalStatus: createdUser.approval_status,
        },
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, message: "Kesalahan server saat memproses registrasi." },
      { status: 500 }
    );
  }
}
