import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { requireAuth } from "@/lib/server-auth";
import { writeAuditLog } from "@/lib/audit";
import { isUuid } from "@/lib/api-utils";

export async function POST(req: Request) {
  const auth = await requireAuth(req, ["SUPER_ADMIN", "ADMIN", "STAFF"]);
  if (!auth.ok) return auth.response;
  if (!supabaseAdmin) {
    return NextResponse.json(
      { ok: false, message: "Database belum tersedia." },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const rawIds = Array.isArray(body?.logbookIds) ? body.logbookIds : [];
    const validIds = rawIds.filter((id: unknown) => isUuid(id));

    if (validIds.length === 0) {
      return NextResponse.json(
        { ok: false, message: "Pilih minimal satu baris logbook yang valid." },
        { status: 400 }
      );
    }

    const reviewStatus = body?.reviewStatus === "REVISION" ? "REVISION" : "APPROVED";
    const mentorNote =
      String(body?.mentorNote || "").trim().slice(0, 400) ||
      (reviewStatus === "APPROVED"
        ? `Diverifikasi dan diparaf oleh ${auth.user.fullName}.`
        : "Perlu perbaikan uraian aktivitas.");

    const { error } = await supabaseAdmin
      .from("intern_logbooks")
      .update({
        review_status: reviewStatus,
        reviewed_by_user_id: auth.user.userId,
        reviewed_at: new Date().toISOString(),
        mentor_note: mentorNote,
      })
      .in("id", validIds);

    if (error) {
      return NextResponse.json(
        { ok: false, message: "Gagal memproses paraf logbook." },
        { status: 500 }
      );
    }

    await writeAuditLog({
      actorUserId: auth.user.userId,
      action: reviewStatus === "APPROVED" ? "LOGBOOK_APPROVED" : "LOGBOOK_REVISION",
      entityType: "intern_logbooks",
      entityId: validIds.join(","),
      metadata: { count: validIds.length, reviewStatus },
      req,
    });

    const statusText =
      reviewStatus === "APPROVED" ? "Disetujui & Diparaf" : "Perlu Revisi";

    return NextResponse.json({
      ok: true,
      count: validIds.length,
      message: `${validIds.length} baris logbook berhasil diperbarui menjadi ${statusText}.`,
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Kesalahan server saat memaraf logbook." },
      { status: 500 }
    );
  }
}
