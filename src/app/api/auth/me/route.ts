import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/server-auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if (!auth.ok) return auth.response;

  let studyProgramName: string | null = null;
  let facultyName: string | null = null;
  let workUnit: string | null = null;

  if (auth.user.role === "INTERN" && auth.user.internId && supabaseAdmin) {
    const { data: profile } = await supabaseAdmin
      .from("intern_profiles")
      .select("work_unit, study_programs(name, faculty_name)")
      .eq("id", auth.user.internId)
      .maybeSingle();

    if (profile) {
      workUnit = profile.work_unit || "Biro Kewirausahaan UMB";
      const sp = Array.isArray(profile.study_programs)
        ? profile.study_programs[0]
        : profile.study_programs;
      if (sp) {
        studyProgramName = sp.name || null;
        facultyName = sp.faculty_name || null;
      }
    }
  }

  return NextResponse.json({
    ok: true,
    session: {
      userId: auth.user.userId,
      role: auth.user.role,
      identifier: auth.user.usernameOrNim,
      email: auth.user.email,
      fullName: auth.user.fullName,
      nipOrNim: auth.user.nipOrNim,
      title: auth.user.title,
      internId: auth.user.internId,
      studyProgramName,
      facultyName,
      workUnit,
      canSignCertificate: auth.user.canSignCertificate,
      mustChangePassword: auth.user.mustChangePassword,
      loginAt: new Date().toISOString(),
    },
  });
}
