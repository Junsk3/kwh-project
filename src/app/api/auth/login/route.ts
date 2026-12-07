import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { verifyPassword } from "@/lib/password";
import { checkRateLimit, getClientIpHash } from "@/lib/rate-limit";
import { writeAuditLog } from "@/lib/audit";
import { sanitizeTextParam } from "@/lib/api-utils";
import {
  getAuthSigningSecret,
  setAuthCookies,
  signSessionToken,
} from "@/lib/server-auth";
import { UserRole } from "@/lib/types";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const cleanIdentifier = sanitizeTextParam(body?.identifier, 120);
    const cleanSecret = String(body?.password ?? body?.secret ?? "").trim();

    if (!cleanIdentifier || !cleanSecret) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Kredensial login tidak lengkap. Masukkan email/NIM dan kata sandi.",
        },
        { status: 400 }
      );
    }

    const ipHash = getClientIpHash(req);
    const rate = await checkRateLimit(
      `login:${ipHash}:${cleanIdentifier.toLowerCase()}`,
      5,
      900
    );
    if (!rate.allowed) {
      return NextResponse.json(
        {
          ok: false,
          rateLimited: true,
          message: `Terlalu banyak percobaan gagal. Silakan tunggu ${rate.retryAfterSeconds} detik sebelum mencoba kembali.`,
        },
        { status: 429 }
      );
    }

    if (!supabaseAdmin) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Layanan autentikasi basis data server belum dikonfigurasi.",
        },
        { status: 503 }
      );
    }

    const signingSecret = getAuthSigningSecret();
    if (!signingSecret) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Konfigurasi server belum lengkap (AUTH_COOKIE_SECRET wajib disetel di mode produksi).",
        },
        { status: 500 }
      );
    }

    const { data: byEmail } = await supabaseAdmin
      .from("app_users")
      .select("*")
      .ilike("email", cleanIdentifier)
      .maybeSingle();

    let dbUser = byEmail || null;
    if (!dbUser) {
      const { data: byUsername } = await supabaseAdmin
        .from("app_users")
        .select("*")
        .ilike("username_or_nim", cleanIdentifier)
        .maybeSingle();
      dbUser = byUsername || null;
    }
    if (!dbUser) {
      const { data: byNip } = await supabaseAdmin
        .from("app_users")
        .select("*")
        .ilike("nip_or_nim", cleanIdentifier)
        .limit(2);
      if (byNip && byNip.length === 1) {
        dbUser = byNip[0];
      }
    }

    if (!dbUser) {
      return NextResponse.json(
        {
          ok: false,
          message: "Kombinasi Email/NIM dan kata sandi tidak sesuai.",
        },
        { status: 401 }
      );
    }

    const isPasswordValid = verifyPassword(
      cleanSecret,
      dbUser.password_salt,
      dbUser.password_hash
    );

    if (!isPasswordValid) {
      await writeAuditLog({
        actorUserId: dbUser.id,
        action: "AUTH_LOGIN_FAILED",
        entityType: "app_users",
        entityId: dbUser.id,
        metadata: { identifier: cleanIdentifier },
        req,
      });

      return NextResponse.json(
        {
          ok: false,
          message: "Kombinasi Email/NIM dan kata sandi tidak sesuai.",
        },
        { status: 401 }
      );
    }

    if (dbUser.approval_status === "PENDING") {
      return NextResponse.json(
        {
          ok: false,
          approvalStatus: "PENDING",
          message:
            "Akun Anda masih berstatus menunggu persetujuan Super Admin. Silakan hubungi administrator Biro KWU.",
        },
        { status: 403 }
      );
    }

    if (dbUser.approval_status === "REJECTED") {
      return NextResponse.json(
        {
          ok: false,
          approvalStatus: "REJECTED",
          message: dbUser.rejection_reason
            ? `Pengajuan akun Anda ditolak: ${dbUser.rejection_reason}`
            : "Pengajuan akun Anda ditolak oleh Super Admin.",
        },
        { status: 403 }
      );
    }

    if (!dbUser.is_active) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Akun Anda dinonaktifkan. Hubungi Super Admin Biro Kewirausahaan.",
        },
        { status: 403 }
      );
    }

    const role = dbUser.role as UserRole;
    let internId: string | undefined;

    if (role === "INTERN") {
      const { data: internRow } = await supabaseAdmin
        .from("intern_profiles")
        .select("id")
        .eq("user_id", dbUser.id)
        .maybeSingle();
      internId = internRow?.id;
    }

    const nowIso = new Date().toISOString();
    await supabaseAdmin
      .from("app_users")
      .update({ last_login_at: nowIso })
      .eq("id", dbUser.id);

    const sessionPayload = {
      userId: dbUser.id,
      role,
      identifier: dbUser.username_or_nim || dbUser.email || dbUser.id,
      fullName: dbUser.full_name,
      title: dbUser.title || role,
      internId,
      canSignCertificate: Boolean(dbUser.can_sign_certificate),
      mustChangePassword: Boolean(dbUser.must_change_password),
      sv: dbUser.session_version ?? 1,
    };

    const signedToken = signSessionToken(sessionPayload, signingSecret);

    const response = NextResponse.json({
      ok: true,
      message: `Selamat datang, ${dbUser.full_name}.`,
      session: {
        role,
        userId: dbUser.id,
        identifier: sessionPayload.identifier,
        fullName: dbUser.full_name,
        title: sessionPayload.title,
        internId,
        canSignCertificate: sessionPayload.canSignCertificate,
        mustChangePassword: sessionPayload.mustChangePassword,
        loginAt: nowIso,
      },
    });

    setAuthCookies(response, signedToken, role);

    await writeAuditLog({
      actorUserId: dbUser.id,
      action: "AUTH_LOGIN_SUCCESS",
      entityType: "app_users",
      entityId: dbUser.id,
      metadata: { role },
      req,
    });

    return response;
  } catch {
    return NextResponse.json(
      { ok: false, message: "Kesalahan server saat autentikasi." },
      { status: 500 }
    );
  }
}
