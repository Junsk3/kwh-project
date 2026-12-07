import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { checkRateLimit, getClientIpHash } from "@/lib/rate-limit";
import { mapRegistrationFromDb } from "@/lib/db-service";
import { isUuid, sanitizeTextParam } from "@/lib/api-utils";

const REG_SELECT =
  "id, event_id, participant_id, reg_source, registration_status, ticket_public_code, check_in_at, check_in_method, check_out_at, check_out_method, created_at, participants(nim, full_name, email, phone_wa, class_label), events(title, event_date, slug), event_feedbacks(id, rating_speaker, rating_material, rating_venue, comment, submitted_at), certificates(id, certificate_number, verification_code, signer_name_snapshot, signer_nip_snapshot, signer_title_snapshot, skp_points, email_sent_at, issued_at, is_revoked)";

function mapTicketWithEventSummary(row: Record<string, any>) {
  const base = mapRegistrationFromDb(row);
  const ev = Array.isArray(row.events) ? row.events[0] : row.events;
  return {
    ...base,
    eventTitle: ev?.title || undefined,
    eventDate: ev?.event_date ? String(ev.event_date) : undefined,
    eventSlug: ev?.slug || undefined,
  };
}

export async function POST(req: Request) {
  if (!supabaseAdmin) {
    return NextResponse.json(
      { ok: false, message: "Database belum tersedia." },
      { status: 503 }
    );
  }

  const ipHash = getClientIpHash(req);
  const rate = await checkRateLimit(`lookup:${ipHash}`, 15, 300);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        ok: false,
        message: `Terlalu banyak percobaan pencarian tiket. Tunggu ${rate.retryAfterSeconds} detik.`,
      },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const ticketCode = sanitizeTextParam(
      body?.ticketPublicCode || body?.ticketId,
      80
    );
    const nim = sanitizeTextParam(body?.nim, 40);
    const email = sanitizeTextParam(body?.email, 120).toLowerCase();
    const eventId = body?.eventId;
    const eventSlug = sanitizeTextParam(body?.eventSlug, 100).toLowerCase();

    if (!ticketCode && (!nim || !email)) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Masukkan Kode Tiket atau kombinasi lengkap NIM dan Email pendaftaran Anda.",
        },
        { status: 400 }
      );
    }

    let resolvedEventId = isUuid(eventId) ? eventId : null;
    if (!resolvedEventId && eventSlug) {
      const { data: evRow } = await supabaseAdmin
        .from("events_public_catalog")
        .select("id")
        .eq("slug", eventSlug)
        .maybeSingle();
      if (evRow?.id) resolvedEventId = evRow.id;
    }

    let matchedRows: Record<string, any>[] = [];

    if (ticketCode) {
      let query = supabaseAdmin.from("event_registrations").select(REG_SELECT);

      query = isUuid(ticketCode)
        ? query.eq("id", ticketCode)
        : query.eq("ticket_public_code", ticketCode.toUpperCase());

      if (resolvedEventId) query = query.eq("event_id", resolvedEventId);
      const { data } = await query.maybeSingle();
      if (data) {
        if (nim) {
          const p = Array.isArray((data as any).participants)
            ? (data as any).participants[0]
            : (data as any).participants;
          if (p?.nim === nim) matchedRows = [data];
        } else {
          matchedRows = [data];
        }
      }
    } else if (nim && email) {
      const { data: partRow } = await supabaseAdmin
        .from("participants")
        .select("id, email")
        .eq("nim", nim)
        .maybeSingle();

      if (partRow && partRow.email.toLowerCase().trim() === email) {
        let query = supabaseAdmin
          .from("event_registrations")
          .select(REG_SELECT)
          .eq("participant_id", partRow.id)
          .order("created_at", { ascending: false })
          .limit(20);

        if (resolvedEventId) {
          query = query.eq("event_id", resolvedEventId);
        }

        const { data } = await query;
        matchedRows = (data || []) as Record<string, any>[];
      }
    }

    if (matchedRows.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Tiket tidak ditemukan. Pastikan kode tiket atau kombinasi NIM dan email sesuai saat pendaftaran.",
        },
        { status: 404 }
      );
    }

    const mappedList = matchedRows.map(mapTicketWithEventSummary);
    return NextResponse.json({
      ok: true,
      ticket: mappedList[0],
      tickets: mappedList,
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Terjadi kesalahan server saat mencari tiket." },
      { status: 500 }
    );
  }
}
