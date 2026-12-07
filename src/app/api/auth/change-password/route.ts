import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import {
  getAuthSigningSecret,
  requireAuth,
  setAuthCookies,
  signSessionToken,
} from "@/lib/server-auth";
import {
  hashPassword,
  validatePasswordStrength,
  verifyPassword,
} from "@/lib/password";
import { writeAuditLog } from "@/lib/audit";

export async function POST(req: Request) {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const currentPassword = String(body?.currentPassword || "").trim();
    const newPassword = String(body?.newPassword || "").trim();

    if (!currentPassword || !newPassword) {
      return NextResponse.json(
        {
          ok: false,
          message: "Kata sandi saat ini dan kata sandi baru wajib diisi.",
        },
        { status: 400 }
      );
    }

    if (currentPassword === newPassword) {
      return NextResponse.json(
        {
          ok: false,
          message: "Kata sandi baru tidak boleh sama dengan kata sandi lama.",
        },
        { status: 400 }
      );
    }

    const strength = validatePasswordStrength(newPassword);
    if (!strength.valid) {
      return NextResponse.json(
        { ok: false, message: strength.message },
        { status: 400 }
      );
    }

    if (!supabaseAdmin) {
      return NextResponse.json(
        { ok: false, message: "Database server belum tersedia." },
        { status: 503 }
      );
    }

    const { data: userRow } = await supabaseAdmin
      .from("app_users")
      .select("id, password_hash, password_salt, session_version")
      .eq("id", auth.user.userId)
      .single();

    if (
      !userRow ||
      !verifyPassword(
        currentPassword,
        userRow.password_salt,
        userRow.password_hash
      )
    ) {
      return NextResponse.json(
        { ok: false, message: "Kata sandi saat ini tidak sesuai." },
        { status: 401 }
      );
    }

    const { salt, hash } = hashPassword(newPassword);
    const nextSv = (userRow.session_version ?? 1) + 1;

    const { error: updateErr } = await supabaseAdmin
      .from("app_users")
      .update({
        password_hash: hash,
        password_salt: salt,
        must_change_password: false,
        session_version: nextSv,
      })
      .eq("id", auth.user.userId);

    if (updateErr) {
      return NextResponse.json(
        { ok: false, message: "Gagal memperbarui kata sandi." },
        { status: 500 }
      );
    }

    const secret = getAuthSigningSecret();
    const response = NextResponse.json({
      ok: true,
      message: "Kata sandi berhasil diperbarui dan sesi lama di perangkat lain telah diputus.",
    });

    if (secret) {
      const token = signSessionToken(
        {
          userId: auth.user.userId,
          role: auth.user.role,
          identifier: auth.user.usernameOrNim,
          fullName: auth.user.fullName,
          title: auth.user.title,
          internId: auth.user.internId,
          canSignCertificate: auth.user.canSignCertificate,
          mustChangePassword: false,
          sv: nextSv,
        },
        secret
      );
      setAuthCookies(response, token, auth.user.role);
    }

    await writeAuditLog({
      actorUserId: auth.user.userId,
      action: "AUTH_PASSWORD_CHANGED",
      entityType: "app_users",
      entityId: auth.user.userId,
      req,
    });

    return response;
  } catch {
    return NextResponse.json(
      { ok: false, message: "Kesalahan server saat mengganti kata sandi." },
      { status: 500 }
    );
  }
}
