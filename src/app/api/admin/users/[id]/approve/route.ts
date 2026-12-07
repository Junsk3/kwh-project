import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { requireAuth } from "@/lib/server-auth";
import { writeAuditLog } from "@/lib/audit";
import { isUuid, sanitizeTextParam } from "@/lib/api-utils";
import { formatRoleLabel } from "@/lib/ui-labels";
import { CommitteeDuty, UserRole } from "@/lib/types";

const ALLOWED_ROLES: Exclude<UserRole, "SUPER_ADMIN">[] = [
  "ADMIN",
  "STAFF",
  "INTERN",
];
const ALLOWED_DUTIES: CommitteeDuty[] = [
  "GATE_SCANNER",
  "OTS_DESK",
  "PROJECTOR_OP",
  "LOGISTICS",
];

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

    const body = await req.json().catch(() => ({}));

    const { data: targetUser, error: findErr } = await supabaseAdmin
      .from("app_users")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (findErr || !targetUser) {
      return NextResponse.json(
        { ok: false, message: "Pengguna tidak ditemukan." },
        { status: 404 }
      );
    }

    if (targetUser.role === "SUPER_ADMIN") {
      return NextResponse.json(
        { ok: false, message: "Akun SUPER_ADMIN tidak dikelola lewat endpoint ini." },
        { status: 400 }
      );
    }

    const finalRoleRaw = String(body?.role || targetUser.role).toUpperCase();
    if (
      !ALLOWED_ROLES.includes(
        finalRoleRaw as Exclude<UserRole, "SUPER_ADMIN">
      )
    ) {
      return NextResponse.json(
        { ok: false, message: "Peran persetujuan tidak valid." },
        { status: 400 }
      );
    }
    const finalRole = finalRoleRaw as Exclude<UserRole, "SUPER_ADMIN">;
    const nipOrNim =
      sanitizeTextParam(body?.nipOrNim ?? targetUser.nip_or_nim ?? "", 40) ||
      null;
    const rawTitle = String(body?.title ?? targetUser.title ?? "")
      .trim()
      .replace(/^Calon\s+/i, "")
      .slice(0, 120);
    const title =
      rawTitle ||
      (finalRole === "ADMIN"
        ? "Pimpinan / Admin Biro KWU"
        : finalRole === "STAFF"
        ? "Staf Operasional Biro KWU"
        : "Mahasiswa Magang Biro KWU");
    const signatureLabel =
      String(body?.signatureLabel ?? targetUser.signature_label ?? "")
        .trim()
        .slice(0, 120) || null;
    const canSignCertificate =
      body?.canSignCertificate !== undefined
        ? Boolean(body.canSignCertificate)
        : finalRole === "ADMIN";

    if (finalRole === "INTERN" && !nipOrNim) {
      return NextResponse.json(
        { ok: false, message: "NIM wajib tersedia untuk menyetujui akun INTERN." },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    const { error: updateErr } = await supabaseAdmin
      .from("app_users")
      .update({
        role: finalRole,
        nip_or_nim: nipOrNim,
        title,
        signature_label: signatureLabel,
        can_sign_certificate: canSignCertificate,
        approval_status: "APPROVED",
        approved_by: auth.user.userId,
        approved_at: nowIso,
        rejection_reason: null,
        is_active: true,
      })
      .eq("id", id);

    if (updateErr) {
      return NextResponse.json(
        { ok: false, message: "Gagal menyetujui pengajuan akun." },
        { status: 500 }
      );
    }

    if (finalRole === "INTERN" && nipOrNim) {
      const { data: existingIntern } = await supabaseAdmin
        .from("intern_profiles")
        .select(
          "study_program_id, phone_wa, work_unit, default_duty, cohort_period, mentor_user_id"
        )
        .eq("user_id", id)
        .maybeSingle();

      const dutyRaw = body?.defaultDuty
        ? String(body.defaultDuty).toUpperCase()
        : existingIntern?.default_duty || "GATE_SCANNER";
      const defaultDuty = ALLOWED_DUTIES.includes(dutyRaw as CommitteeDuty)
        ? (dutyRaw as CommitteeDuty)
        : "GATE_SCANNER";

      const resolvedPhoneWa =
        body?.phoneWa !== undefined
          ? sanitizeTextParam(body.phoneWa || "", 30) || null
          : existingIntern?.phone_wa ?? null;

      const resolvedWorkUnit =
        body?.workUnit !== undefined
          ? String(body.workUnit || "").trim().slice(0, 80) ||
            "Biro Kewirausahaan UMB"
          : existingIntern?.work_unit || "Biro Kewirausahaan UMB";

      const resolvedCohortPeriod =
        body?.cohortPeriod !== undefined
          ? String(body.cohortPeriod || "").trim().slice(0, 40) || null
          : existingIntern?.cohort_period ?? null;

      await supabaseAdmin.from("intern_profiles").upsert(
        {
          user_id: id,
          nim: nipOrNim,
          study_program_id:
            body?.studyProgramId !== undefined
              ? isUuid(body.studyProgramId)
                ? body.studyProgramId
                : null
              : existingIntern?.study_program_id ?? null,
          phone_wa: resolvedPhoneWa,
          work_unit: resolvedWorkUnit,
          default_duty: defaultDuty,
          cohort_period: resolvedCohortPeriod,
          mentor_user_id:
            body?.mentorUserId !== undefined
              ? isUuid(body.mentorUserId)
                ? body.mentorUserId
                : null
              : existingIntern?.mentor_user_id ?? null,
        },
        { onConflict: "user_id" }
      );
    }

    await writeAuditLog({
      actorUserId: auth.user.userId,
      action: "ADMIN_USER_APPROVED",
      entityType: "app_users",
      entityId: id,
      metadata: {
        finalRole,
        canSignCertificate,
        approvedEmail: targetUser.email,
      },
      req,
    });

    return NextResponse.json({
      ok: true,
      message: `Akun ${targetUser.full_name} berhasil disetujui sebagai ${formatRoleLabel(finalRole)}.`,
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Kesalahan server saat menyetujui akun." },
      { status: 500 }
    );
  }
}
