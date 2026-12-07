import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { requireAuth } from "@/lib/server-auth";
import { getClientIpHash } from "@/lib/rate-limit";
import { isUuid, sanitizeTextParam } from "@/lib/api-utils";
import { hashTicketToken } from "@/lib/totp-server";

export async function POST(req: Request) {
  const auth = await requireAuth(req, [
    "SUPER_ADMIN",
    "ADMIN",
    "STAFF",
    "INTERN",
  ]);
  if (!auth.ok) return auth.response;
  if (!supabaseAdmin) {
    return NextResponse.json(
      { ok: false, message: "Database belum tersedia." },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const phase = body?.phase === "OUT" || body?.stage === "OUT" ? "OUT" : "IN";
    const method = body?.method === "OTS_MANUAL" ? "OTS_MANUAL" : "SCANNER";
    const registrationIdParam = body?.registrationId;
    const eventIdParam = body?.eventId;
    const rawCode = String(
      body?.qrPayload || body?.ticketOrNim || ""
    ).trim();

    let resolvedRegId: string | null = isUuid(registrationIdParam)
      ? registrationIdParam
      : null;

    if (!resolvedRegId && rawCode) {
      if (rawCode.startsWith("UMB-TKT-")) {
        const tokenHash = hashTicketToken(rawCode);
        const { data: byToken } = await supabaseAdmin
          .from("event_registrations")
          .select("id, event_id")
          .eq("ticket_token_hash", tokenHash)
          .maybeSingle();
        if (byToken && (!isUuid(eventIdParam) || byToken.event_id === eventIdParam)) {
          resolvedRegId = byToken.id;
        }
      } else if (/^TKT-[A-Z0-9-]+$/i.test(rawCode)) {
        const { data: byPublicCode } = await supabaseAdmin
          .from("event_registrations")
          .select("id, event_id")
          .eq("ticket_public_code", rawCode.toUpperCase())
          .maybeSingle();
        if (
          byPublicCode &&
          (!isUuid(eventIdParam) || byPublicCode.event_id === eventIdParam)
        ) {
          resolvedRegId = byPublicCode.id;
        }
      } else if (isUuid(eventIdParam)) {
        const cleanNim = sanitizeTextParam(rawCode, 40);
        const { data: participantRow } = await supabaseAdmin
          .from("participants")
          .select("id")
          .eq("nim", cleanNim)
          .maybeSingle();

        if (participantRow) {
          const { data: byEventPart } = await supabaseAdmin
            .from("event_registrations")
            .select("id")
            .eq("event_id", eventIdParam)
            .eq("participant_id", participantRow.id)
            .maybeSingle();
          if (byEventPart) resolvedRegId = byEventPart.id;
        }
      }
    }

    if (!resolvedRegId) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Tiket atau NIM peserta tidak ditemukan pada acara yang dipilih.",
        },
        { status: 404 }
      );
    }

    const { data: rpcRes, error } = await supabaseAdmin.rpc(
      "rpc_record_attendance",
      {
        p_registration_id: resolvedRegId,
        p_phase: phase,
        p_method: method,
        p_actor_user_id: auth.user.userId,
        p_device_hash: null,
        p_ip_hash: getClientIpHash(req),
        p_user_agent: req.headers.get("user-agent") || "",
      }
    );

    if (error || !rpcRes) {
      return NextResponse.json(
        { ok: false, message: "Gagal mencatat presensi peserta." },
        { status: 500 }
      );
    }

    if (!rpcRes.ok) {
      const status =
        rpcRes.code === "GATE_CLOSED" || rpcRes.code === "CHECKIN_REQUIRED"
          ? 403
          : rpcRes.code === "ALREADY_CHECKED_IN" ||
            rpcRes.code === "ALREADY_CHECKED_OUT"
          ? 409
          : 400;
      return NextResponse.json(
        { ok: false, code: rpcRes.code, message: rpcRes.message },
        { status }
      );
    }

    const { data: regDetails } = await supabaseAdmin
      .from("event_registrations")
      .select(
        "id, ticket_public_code, check_in_at, check_out_at, participants(nim, full_name, class_label)"
      )
      .eq("id", resolvedRegId)
      .single();

    const pData = Array.isArray((regDetails as any)?.participants)
      ? (regDetails as any).participants[0]
      : (regDetails as any)?.participants;

    return NextResponse.json({
      ok: true,
      phase,
      timestamp: rpcRes.timestamp,
      participant: {
        registrationId: resolvedRegId,
        ticketPublicCode: regDetails?.ticket_public_code,
        nim: pData?.nim || "",
        fullName: pData?.full_name || "",
        classLabel: pData?.class_label || "",
        checkInAt: regDetails?.check_in_at,
        checkOutAt: regDetails?.check_out_at,
      },
      message: `${phase === "IN" ? "Check-In" : "Check-Out"} berhasil untuk ${pData?.full_name || "peserta"} (${pData?.nim || ""}).`,
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Kesalahan server saat memindai tiket." },
      { status: 500 }
    );
  }
}
