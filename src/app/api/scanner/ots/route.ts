import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { requireAuth } from "@/lib/server-auth";
import { getClientIpHash } from "@/lib/rate-limit";
import { writeAuditLog } from "@/lib/audit";
import {
  isUuid,
  isValidEmail,
  parsePagination,
  sanitizeTextParam,
} from "@/lib/api-utils";
import { generateTicketCredentials } from "@/lib/totp-server";

export async function GET(req: Request) {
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

  const { searchParams } = new URL(req.url);
  const eventId = searchParams.get("eventId") || "";
  const q = sanitizeTextParam(searchParams.get("q") || "", 80);
  const { page, limit, from, to } = parsePagination(req.url, 25, 100);

  if (!isUuid(eventId)) {
    return NextResponse.json(
      { ok: false, message: "Parameter eventId wajib berupa UUID valid." },
      { status: 400 }
    );
  }

  let matchedParticipantIds: string[] | null = null;
  let isTicketCodeQuery = false;
  if (q) {
    if (/^TKT-/i.test(q)) {
      isTicketCodeQuery = true;
    } else {
      const { data: partRows } = await supabaseAdmin
        .from("participants")
        .select("id")
        .or(
          `nim.ilike.%${q}%,full_name.ilike.%${q}%,email.ilike.%${q}%,class_label.ilike.%${q}%`
        )
        .limit(200);
      matchedParticipantIds = (partRows || []).map((p: any) => p.id);
      if (matchedParticipantIds.length === 0) {
        return NextResponse.json({
          ok: true,
          data: { items: [], page, limit, total: 0, totalPages: 1 },
        });
      }
    }
  }

  let query = supabaseAdmin
    .from("event_registrations")
    .select(
      "id, event_id, reg_source, ticket_public_code, check_in_at, check_out_at, bound_device_hash, participants(nim, full_name, class_label)",
      { count: "exact" }
    )
    .eq("event_id", eventId)
    .order("created_at", { ascending: false })
    .range(from, to);

  if (isTicketCodeQuery) {
    query = query.ilike("ticket_public_code", `%${q}%`);
  } else if (matchedParticipantIds) {
    query = query.in("participant_id", matchedParticipantIds);
  }

  const { data, error, count } = await query;
  if (error) {
    return NextResponse.json(
      { ok: false, message: "Gagal mencari peserta di meja OTS." },
      { status: 500 }
    );
  }

  const total = count ?? 0;
  return NextResponse.json({
    ok: true,
    data: {
      items: (data || []).map((row: any) => {
        const p = Array.isArray(row.participants)
          ? row.participants[0]
          : row.participants;
        return {
          id: row.id,
          eventId: row.event_id,
          regSource: row.reg_source,
          ticketPublicCode: row.ticket_public_code,
          nim: p?.nim || "",
          fullName: p?.full_name || "",
          classLabel: p?.class_label || "",
          checkInAt: row.check_in_at,
          checkOutAt: row.check_out_at,
          hasBoundDevice: Boolean(row.bound_device_hash),
        };
      }),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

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
    const eventId = body?.eventId;
    const nim = sanitizeTextParam(body?.nim, 40);
    const fullName = String(body?.fullName || body?.name || "").trim().slice(0, 120);
    const rawEmail = String(body?.email || "").trim().toLowerCase();
    const email = isValidEmail(rawEmail)
      ? rawEmail
      : `${nim}@student.mercubuana.ac.id`;
    const phoneWa = sanitizeTextParam(body?.phoneWa || body?.phone || "", 30);
    const classLabel = String(body?.classLabel || body?.className || "Peserta OTS").trim().slice(0, 120);

    if (!isUuid(eventId) || !nim || !fullName) {
      return NextResponse.json(
        { ok: false, message: "eventId, NIM, dan nama lengkap wajib diisi." },
        { status: 400 }
      );
    }

    const { data: evRow } = await supabaseAdmin
      .from("events")
      .select("id, is_checkin_open")
      .eq("id", eventId)
      .maybeSingle();

    if (!evRow) {
      return NextResponse.json(
        { ok: false, message: "Acara tidak ditemukan." },
        { status: 404 }
      );
    }

    if (!evRow.is_checkin_open) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Gerbang Check-In masih dikunci oleh Staf Biro. Buka gerbang terlebih dahulu.",
        },
        { status: 403 }
      );
    }

    const creds = generateTicketCredentials();
    const { data: regRes, error: regErr } = await supabaseAdmin.rpc(
      "rpc_register_participant",
      {
        p_event_id: eventId,
        p_nim: nim,
        p_full_name: fullName,
        p_email: email,
        p_phone_wa: phoneWa,
        p_class_label: classLabel,
        p_study_program_id: null,
        p_reg_source: "OTS_WALKIN",
        p_ticket_token_hash: creds.ticketTokenHash,
        p_ticket_public_code: creds.ticketPublicCode,
        p_bound_device_hash: null,
      }
    );

    if (regErr || !regRes?.ok) {
      return NextResponse.json(
        {
          ok: false,
          message: regRes?.message || "Gagal mendaftarkan peserta OTS.",
        },
        { status: regRes?.code === "QUOTA_FULL" ? 409 : 400 }
      );
    }

    const { data: attRes } = await supabaseAdmin.rpc("rpc_record_attendance", {
      p_registration_id: regRes.registration_id,
      p_phase: "IN",
      p_method: "OTS_MANUAL",
      p_actor_user_id: auth.user.userId,
      p_device_hash: null,
      p_ip_hash: getClientIpHash(req),
      p_user_agent: req.headers.get("user-agent") || "",
    });

    if (!attRes?.ok && attRes?.code !== "ALREADY_CHECKED_IN") {
      return NextResponse.json(
        {
          ok: false,
          message: attRes?.message || "Gagal mencatat Check-In OTS.",
        },
        { status: 403 }
      );
    }

    await writeAuditLog({
      actorUserId: auth.user.userId,
      action: "OTS_WALKIN_REGISTERED",
      entityType: "event_registrations",
      entityId: regRes.registration_id,
      metadata: { eventId, nim, fullName },
      req,
    });

    return NextResponse.json(
      {
        ok: true,
        alreadyRegistered: Boolean(regRes.already_registered),
        registrationId: regRes.registration_id,
        ticketPublicCode: regRes.ticket_public_code,
        message: `Peserta OTS ${fullName} (${nim}) berhasil tercatat Check-In.`,
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, message: "Kesalahan server saat registrasi OTS." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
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
    const registrationId = body?.registrationId;
    if (!isUuid(registrationId)) {
      return NextResponse.json(
        { ok: false, message: "ID registrasi tidak valid." },
        { status: 400 }
      );
    }

    const { error } = await supabaseAdmin
      .from("event_registrations")
      .update({ bound_device_hash: null })
      .eq("id", registrationId);

    if (error) {
      return NextResponse.json(
        { ok: false, message: "Gagal mereset pengikatan perangkat peserta." },
        { status: 500 }
      );
    }

    await writeAuditLog({
      actorUserId: auth.user.userId,
      action: "OTS_DEVICE_LOCK_RESET",
      entityType: "event_registrations",
      entityId: registrationId,
      metadata: { reason: String(body?.reason || "Bantuan meja OTS").slice(0, 120) },
      req,
    });

    return NextResponse.json({
      ok: true,
      message: "Kunci perangkat peserta berhasil direset dan dicatat di log audit.",
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Kesalahan server saat mereset kunci perangkat." },
      { status: 500 }
    );
  }
}
