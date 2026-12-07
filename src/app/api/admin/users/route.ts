import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { requireAuth } from "@/lib/server-auth";
import { writeAuditLog } from "@/lib/audit";
import { isUuid, parsePagination, sanitizeTextParam } from "@/lib/api-utils";
import { UserRole } from "@/lib/types";

const ASSIGNABLE_ROLES: Exclude<UserRole, "SUPER_ADMIN">[] = [
  "ADMIN",
  "STAFF",
  "INTERN",
];

export async function GET(req: Request) {
  const auth = await requireAuth(req, ["SUPER_ADMIN"]);
  if (!auth.ok) return auth.response;
  if (!supabaseAdmin) {
    return NextResponse.json(
      { ok: false, message: "Database belum tersedia." },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(req.url);
  const roleFilter = (searchParams.get("role") || "").toUpperCase();
  const q = sanitizeTextParam(searchParams.get("q") || "", 80);
  const { page, limit, from, to } = parsePagination(req.url, 25, 100);

  let query = supabaseAdmin
    .from("app_users")
    .select(
      "id, email, username_or_nim, full_name, nip_or_nim, role, title, signature_label, can_sign_certificate, approval_status, approved_at, must_change_password, is_active, session_version, last_login_at, created_at",
      { count: "exact" }
    )
    .order("created_at", { ascending: false })
    .range(from, to);

  if (["SUPER_ADMIN", "ADMIN", "STAFF", "INTERN"].includes(roleFilter)) {
    query = query.eq("role", roleFilter);
  }
  if (q) {
    query = query.or(
      `full_name.ilike.%${q}%,email.ilike.%${q}%,username_or_nim.ilike.%${q}%,nip_or_nim.ilike.%${q}%`
    );
  }

  const { data, error, count } = await query;
  if (error) {
    return NextResponse.json(
      { ok: false, message: "Gagal mengambil daftar pengguna." },
      { status: 500 }
    );
  }

  const total = count ?? 0;
  return NextResponse.json({
    ok: true,
    data: {
      items: (data || []).map((row: any) => ({
        id: row.id,
        email: row.email,
        usernameOrNim: row.username_or_nim,
        fullName: row.full_name,
        nipOrNim: row.nip_or_nim,
        role: row.role,
        title: row.title,
        signatureLabel: row.signature_label,
        canSignCertificate: Boolean(row.can_sign_certificate),
        approvalStatus: row.approval_status,
        approvedAt: row.approved_at,
        mustChangePassword: Boolean(row.must_change_password),
        isActive: Boolean(row.is_active),
        sessionVersion: row.session_version ?? 1,
        lastLoginAt: row.last_login_at,
        createdAt: row.created_at,
      })),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

export async function PATCH(req: Request) {
  const auth = await requireAuth(req, ["SUPER_ADMIN"]);
  if (!auth.ok) return auth.response;
  if (!supabaseAdmin) {
    return NextResponse.json(
      { ok: false, message: "Database belum tersedia." },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const userId = body?.userId;
    if (!isUuid(userId)) {
      return NextResponse.json(
        { ok: false, message: "Parameter userId tidak valid." },
        { status: 400 }
      );
    }

    const { data: targetUser } = await supabaseAdmin
      .from("app_users")
      .select("id, role, nip_or_nim, username_or_nim, approval_status, is_active, session_version")
      .eq("id", userId)
      .maybeSingle();

    if (!targetUser) {
      return NextResponse.json(
        { ok: false, message: "Pengguna tidak ditemukan." },
        { status: 404 }
      );
    }

    const updates: Record<string, unknown> = {};

    if (body?.role !== undefined) {
      const nextRole = String(body.role).toUpperCase();
      if (userId === auth.user.userId && nextRole !== "SUPER_ADMIN") {
        return NextResponse.json(
          { ok: false, message: "Super Admin tidak dapat menurunkan peran dirinya sendiri." },
          { status: 400 }
        );
      }
      if (
        nextRole === "SUPER_ADMIN" &&
        targetUser.role !== "SUPER_ADMIN"
      ) {
        return NextResponse.json(
          { ok: false, message: "Promosi ke SUPER_ADMIN hanya melalui skrip CLI server." },
          { status: 403 }
        );
      }
      if (
        targetUser.role !== "SUPER_ADMIN" &&
        !ASSIGNABLE_ROLES.includes(nextRole as Exclude<UserRole, "SUPER_ADMIN">)
      ) {
        return NextResponse.json(
          { ok: false, message: "Peran target tidak valid." },
          { status: 400 }
        );
      }
      if (targetUser.role !== "SUPER_ADMIN") {
        updates.role = nextRole;
      }
    }

    if (body?.nipOrNim !== undefined) {
      updates.nip_or_nim = sanitizeTextParam(body.nipOrNim, 40) || null;
    }
    if (body?.title !== undefined) {
      updates.title = String(body.title).trim().slice(0, 120) || null;
    }
    if (body?.signatureLabel !== undefined) {
      updates.signature_label =
        String(body.signatureLabel).trim().slice(0, 120) || null;
    }
    if (body?.canSignCertificate !== undefined) {
      updates.can_sign_certificate = Boolean(body.canSignCertificate);
    }
    if (body?.isActive !== undefined) {
      if (userId === auth.user.userId && !body.isActive) {
        return NextResponse.json(
          { ok: false, message: "Super Admin tidak dapat menonaktifkan akunnya sendiri." },
          { status: 400 }
        );
      }
      if (Boolean(body.isActive) && targetUser.approval_status !== "APPROVED") {
        return NextResponse.json(
          {
            ok: false,
            message:
              "Akun yang belum disetujui harus diaktifkan melalui halaman Antrean Approval terlebih dahulu.",
          },
          { status: 400 }
        );
      }
      updates.is_active = Boolean(body.isActive);
      if (!body.isActive) {
        updates.session_version = (targetUser.session_version ?? 1) + 1;
      }
    }
    if (body?.revokeSessions === true && !updates.session_version) {
      updates.session_version = (targetUser.session_version ?? 1) + 1;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { ok: false, message: "Tidak ada perubahan yang dikirim." },
        { status: 400 }
      );
    }

    const { error: updErr } = await supabaseAdmin
      .from("app_users")
      .update(updates)
      .eq("id", userId);

    if (updErr) {
      return NextResponse.json(
        { ok: false, message: "Gagal memperbarui data pengguna." },
        { status: 500 }
      );
    }

    const effectiveRole = (updates.role as string | undefined) || targetUser.role;
    if (effectiveRole === "INTERN") {
      const effectiveNim =
        (updates.nip_or_nim as string | null | undefined) ||
        targetUser.nip_or_nim ||
        targetUser.username_or_nim;
      if (effectiveNim) {
        const { data: existingIntern } = await supabaseAdmin
          .from("intern_profiles")
          .select("id")
          .eq("user_id", userId)
          .maybeSingle();
        if (!existingIntern) {
          await supabaseAdmin.from("intern_profiles").insert({
            user_id: userId,
            nim: effectiveNim,
            work_unit: "Biro Kewirausahaan UMB",
            default_duty: "GATE_SCANNER",
          });
        } else if (updates.nip_or_nim) {
          await supabaseAdmin
            .from("intern_profiles")
            .update({ nim: String(updates.nip_or_nim) })
            .eq("user_id", userId);
        }
      }
    }

    await writeAuditLog({
      actorUserId: auth.user.userId,
      action: "ADMIN_USER_UPDATED",
      entityType: "app_users",
      entityId: userId,
      metadata: { updatedFields: Object.keys(updates) },
      req,
    });

    return NextResponse.json({
      ok: true,
      message: "Data pengguna berhasil diperbarui.",
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Kesalahan server saat memperbarui pengguna." },
      { status: 500 }
    );
  }
}
