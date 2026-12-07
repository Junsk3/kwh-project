import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { requireAuth } from "@/lib/server-auth";

export async function GET(req: Request) {
  const auth = await requireAuth(req, ["SUPER_ADMIN", "ADMIN", "STAFF"]);
  if (!auth.ok) return auth.response;
  if (!supabaseAdmin) {
    return NextResponse.json(
      { ok: false, message: "Database belum tersedia." },
      { status: 503 }
    );
  }

  const [{ data: internRows, error: internErr }, { data: signerRows, error: signerErr }] =
    await Promise.all([
      supabaseAdmin
        .from("intern_profiles")
        .select(
          "id, user_id, nim, phone_wa, work_unit, default_duty, cohort_period, study_program_id, app_user:app_users!intern_profiles_user_id_fkey!inner(id, full_name, email, is_active, approval_status), study_programs(name, faculty_name)"
        )
        .eq("app_user.is_active", true)
        .eq("app_user.approval_status", "APPROVED")
        .order("nim", { ascending: true }),
      supabaseAdmin
        .from("app_users")
        .select("id, full_name, nip_or_nim, title, signature_label, role")
        .eq("is_active", true)
        .eq("approval_status", "APPROVED")
        .eq("can_sign_certificate", true)
        .order("full_name", { ascending: true }),
    ]);

  if (internErr || signerErr) {
    return NextResponse.json(
      { ok: false, message: "Gagal memuat direktori tim internal." },
      { status: 500 }
    );
  }

  const interns = (internRows || []).map((row: Record<string, unknown>) => {
    const userObj = Array.isArray(row.app_user)
      ? (row.app_user[0] as Record<string, unknown>)
      : (row.app_user as Record<string, unknown> | null);
    const prodiObj = Array.isArray(row.study_programs)
      ? (row.study_programs[0] as Record<string, unknown>)
      : (row.study_programs as Record<string, unknown> | null);

    return {
      id: String(row.id || ""),
      userId: String(row.user_id || ""),
      nim: String(row.nim || ""),
      fullName: String(userObj?.full_name || "Mahasiswa Magang"),
      email: String(userObj?.email || ""),
      phoneWa: row.phone_wa ? String(row.phone_wa) : "",
      workUnit: String(row.work_unit || "Biro Kewirausahaan UMB"),
      defaultDuty: String(row.default_duty || "GATE_SCANNER"),
      cohortPeriod: row.cohort_period ? String(row.cohort_period) : "",
      studyProgramId: row.study_program_id ? String(row.study_program_id) : null,
      studyProgramName: prodiObj?.name ? String(prodiObj.name) : "Program Studi UMB",
      facultyName: prodiObj?.faculty_name ? String(prodiObj.faculty_name) : "Universitas Mercu Buana",
    };
  });

  const signers = (signerRows || []).map((row) => ({
    id: row.id,
    fullName: row.full_name,
    nipOrNim: row.nip_or_nim,
    title: row.title || "Pejabat Penandatangan",
    signatureLabel: row.signature_label || row.title || "Pejabat Penandatangan",
    role: row.role,
  }));

  return NextResponse.json({
    ok: true,
    interns,
    signers,
  });
}
