import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { requireAuth } from "@/lib/server-auth";
import { parsePagination } from "@/lib/api-utils";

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
  const statusFilter = (searchParams.get("status") || "PENDING").toUpperCase();
  const { page, limit, from, to } = parsePagination(req.url, 25, 100);

  let query = supabaseAdmin
    .from("app_users")
    .select(
      "id, email, username_or_nim, full_name, nip_or_nim, role, title, signature_label, can_sign_certificate, approval_status, approved_by, approved_at, rejection_reason, is_active, created_at, intern_profile:intern_profiles!intern_profiles_user_id_fkey(nim, phone_wa, study_program_id, work_unit)",
      { count: "exact" }
    )
    .neq("role", "SUPER_ADMIN")
    .order("created_at", { ascending: false })
    .range(from, to);

  if (["PENDING", "APPROVED", "REJECTED"].includes(statusFilter)) {
    query = query.eq("approval_status", statusFilter);
  }

  const { data, error, count } = await query;
  if (error) {
    return NextResponse.json(
      { ok: false, message: "Gagal memuat daftar persetujuan akun." },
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
        approvedBy: row.approved_by,
        approvedAt: row.approved_at,
        rejectionReason: row.rejection_reason,
        isActive: Boolean(row.is_active),
        createdAt: row.created_at,
        internProfile: Array.isArray(row.intern_profile)
          ? row.intern_profile[0] || null
          : row.intern_profile || null,
      })),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}
