import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { requireAuth } from "@/lib/server-auth";
import { writeAuditLog } from "@/lib/audit";
import { isUuid } from "@/lib/api-utils";
import { CommitteeDuty } from "@/lib/types";

const ALLOWED_DUTIES: CommitteeDuty[] = [
  "GATE_SCANNER",
  "OTS_DESK",
  "PROJECTOR_OP",
  "LOGISTICS",
];

const COMMITTEE_SELECT =
  "id, event_id, intern_id, duty_role, shift_note, created_at, intern:intern_profiles!intern_id(id, nim, app_user:app_users!intern_profiles_user_id_fkey(full_name))";

function mapCommitteeRow(row: Record<string, unknown>) {
  const intern = Array.isArray(row.intern)
    ? (row.intern[0] as Record<string, unknown> | undefined)
    : (row.intern as Record<string, unknown> | null);
  const appUser = intern
    ? Array.isArray(intern.app_user)
      ? (intern.app_user[0] as Record<string, unknown> | undefined)
      : (intern.app_user as Record<string, unknown> | null)
    : null;

  return {
    id: String(row.id || ""),
    eventId: String(row.event_id || ""),
    internId: String(row.intern_id || ""),
    internName: appUser?.full_name ? String(appUser.full_name) : "Mahasiswa Magang",
    internNim: intern?.nim ? String(intern.nim) : "",
    dutyRole: String(row.duty_role || "GATE_SCANNER") as CommitteeDuty,
    shiftNote: row.shift_note ? String(row.shift_note) : null,
    createdAt: row.created_at ? String(row.created_at) : undefined,
  };
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, ["SUPER_ADMIN", "ADMIN", "STAFF"]);
  if (!auth.ok) return auth.response;
  if (!supabaseAdmin) {
    return NextResponse.json(
      { ok: false, message: "Database belum tersedia." },
      { status: 503 }
    );
  }

  const { id: eventId } = await context.params;
  if (!isUuid(eventId)) {
    return NextResponse.json(
      { ok: false, message: "ID acara tidak valid." },
      { status: 400 }
    );
  }

  const { data, error } = await supabaseAdmin
    .from("event_committees")
    .select(COMMITTEE_SELECT)
    .eq("event_id", eventId)
    .order("created_at", { ascending: true });

  if (error) {
    return NextResponse.json(
      { ok: false, message: "Gagal memuat daftar panitia acara." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    items: (data || []).map((row) => mapCommitteeRow(row as Record<string, unknown>)),
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, ["SUPER_ADMIN", "ADMIN", "STAFF"]);
  if (!auth.ok) return auth.response;
  if (!supabaseAdmin) {
    return NextResponse.json(
      { ok: false, message: "Database belum tersedia." },
      { status: 503 }
    );
  }

  try {
    const { id: eventId } = await context.params;
    if (!isUuid(eventId)) {
      return NextResponse.json(
        { ok: false, message: "ID acara tidak valid." },
        { status: 400 }
      );
    }

    const body = await req.json();
    const internId = body?.internId;
    const dutyRaw = String(body?.dutyRole || "GATE_SCANNER").toUpperCase();
    const shiftNote = String(body?.shiftNote || "").trim().slice(0, 160) || null;

    if (!isUuid(internId)) {
      return NextResponse.json(
        { ok: false, message: "Pilih mahasiswa magang yang valid." },
        { status: 400 }
      );
    }

    if (!ALLOWED_DUTIES.includes(dutyRaw as CommitteeDuty)) {
      return NextResponse.json(
        { ok: false, message: "Peran tugas panitia tidak valid." },
        { status: 400 }
      );
    }
    const dutyRole = dutyRaw as CommitteeDuty;

    const [{ data: evCheck }, { data: internCheck }] = await Promise.all([
      supabaseAdmin.from("events").select("id, title").eq("id", eventId).maybeSingle(),
      supabaseAdmin.from("intern_profiles").select("id").eq("id", internId).maybeSingle(),
    ]);

    if (!evCheck) {
      return NextResponse.json(
        { ok: false, message: "Acara tidak ditemukan." },
        { status: 404 }
      );
    }
    if (!internCheck) {
      return NextResponse.json(
        { ok: false, message: "Profil mahasiswa magang tidak ditemukan." },
        { status: 404 }
      );
    }

    const { data: saved, error } = await supabaseAdmin
      .from("event_committees")
      .upsert(
        {
          event_id: eventId,
          intern_id: internId,
          duty_role: dutyRole,
          shift_note: shiftNote,
        },
        { onConflict: "event_id,intern_id" }
      )
      .select(COMMITTEE_SELECT)
      .single();

    if (error || !saved) {
      return NextResponse.json(
        { ok: false, message: "Gagal menyimpan penugasan panitia acara." },
        { status: 500 }
      );
    }

    await writeAuditLog({
      actorUserId: auth.user.userId,
      action: "EVENT_COMMITTEE_UPDATED",
      entityType: "event_committees",
      entityId: eventId,
      metadata: { title: evCheck.title, internId, dutyRole },
      req,
    });

    return NextResponse.json(
      {
        ok: true,
        message: "Penugasan panitia magang berhasil disimpan.",
        item: mapCommitteeRow(saved as Record<string, unknown>),
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, message: "Kesalahan server saat menyimpan panitia acara." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, ["SUPER_ADMIN", "ADMIN", "STAFF"]);
  if (!auth.ok) return auth.response;
  if (!supabaseAdmin) {
    return NextResponse.json(
      { ok: false, message: "Database belum tersedia." },
      { status: 503 }
    );
  }

  const { id: eventId } = await context.params;
  if (!isUuid(eventId)) {
    return NextResponse.json(
      { ok: false, message: "ID acara tidak valid." },
      { status: 400 }
    );
  }

  const { searchParams } = new URL(req.url);
  const internId = searchParams.get("internId") || "";
  if (!isUuid(internId)) {
    return NextResponse.json(
      { ok: false, message: "Parameter internId tidak valid." },
      { status: 400 }
    );
  }

  const { error } = await supabaseAdmin
    .from("event_committees")
    .delete()
    .eq("event_id", eventId)
    .eq("intern_id", internId);

  if (error) {
    return NextResponse.json(
      { ok: false, message: "Gagal menghapus penugasan panitia." },
      { status: 500 }
    );
  }

  await writeAuditLog({
    actorUserId: auth.user.userId,
    action: "EVENT_COMMITTEE_REMOVED",
    entityType: "event_committees",
    entityId: eventId,
    metadata: { internId },
    req,
  });

  return NextResponse.json({
    ok: true,
    message: "Penugasan panitia magang berhasil dihapus.",
  });
}
