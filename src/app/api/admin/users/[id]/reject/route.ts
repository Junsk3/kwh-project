import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { requireAuth } from "@/lib/server-auth";
import { writeAuditLog } from "@/lib/audit";
import { isUuid } from "@/lib/api-utils";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, ["SUPER_ADMIN"]);
  if (!auth.ok) return auth.response;
  if (!supabaseAdmin) {
    return NextResponse.json(
      { ok: false, message: "Database belum tersedia." },
      { status: 503 }
    );
  }

  try {
    const { id } = await context.params;
    if (!isUuid(id)) {
      return NextResponse.json(
        { ok: false, message: "ID pengguna tidak valid." },
        { status: 400 }
      );
    }

    if (id === auth.user.userId) {
      return NextResponse.json(
        { ok: false, message: "Tidak dapat menolak akun sendiri." },
        { status: 400 }
      );
    }

    const body = await req.json().catch(() => ({}));
    const reason = String(body?.reason || "").trim().slice(0, 240);
    if (!reason) {
      return NextResponse.json(
        { ok: false, message: "Alasan penolakan wajib diisi." },
        { status: 400 }
      );
    }

    const { data: targetUser } = await supabaseAdmin
      .from("app_users")
      .select("id, role, email, full_name, session_version")
      .eq("id", id)
      .maybeSingle();

    if (!targetUser) {
      return NextResponse.json(
        { ok: false, message: "Pengguna tidak ditemukan." },
        { status: 404 }
      );
    }

    if (targetUser.role === "SUPER_ADMIN") {
      return NextResponse.json(
        { ok: false, message: "Akun SUPER_ADMIN tidak dapat ditolak lewat API." },
        { status: 403 }
      );
    }

    const { error: updErr } = await supabaseAdmin
      .from("app_users")
      .update({
        approval_status: "REJECTED",
        rejection_reason: reason,
        is_active: false,
        can_sign_certificate: false,
        session_version: (targetUser.session_version ?? 1) + 1,
      })
      .eq("id", id);

    if (updErr) {
      return NextResponse.json(
        { ok: false, message: "Gagal menolak pengajuan akun." },
        { status: 500 }
      );
    }

    await writeAuditLog({
      actorUserId: auth.user.userId,
      action: "ADMIN_USER_REJECTED",
      entityType: "app_users",
      entityId: id,
      metadata: {
        reason,
        fullName: targetUser.full_name,
        rejectedEmail: targetUser.email,
      },
      req,
    });

    return NextResponse.json({
      ok: true,
      message: `Pengajuan akun ${targetUser.full_name} telah ditolak.`,
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Kesalahan server saat menolak pengajuan." },
      { status: 500 }
    );
  }
}
