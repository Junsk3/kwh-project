import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { checkRateLimit, getClientIpHash } from "@/lib/rate-limit";
import { mapEventFromDb, mapRegistrationFromDb } from "@/lib/db-service";
import { isUuid, sanitizeTextParam } from "@/lib/api-utils";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  if (!supabaseAdmin) {
    return NextResponse.json(
      { ok: false, message: "Database belum tersedia." },
      { status: 503 }
    );
  }

  const ipHash = getClientIpHash(req);
  const rate = await checkRateLimit(`ticketpass:${ipHash}`, 30, 300);
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, message: "Terlalu banyak permintaan. Coba sebentar lagi." },
      { status: 429 }
    );
  }

  const { code } = await context.params;
  const cleanCode = sanitizeTextParam(code, 80);
  if (!cleanCode) {
    return NextResponse.json(
      { ok: false, message: "Kode tiket wajib diisi." },
      { status: 400 }
    );
  }

  let regQuery = supabaseAdmin
    .from("event_registrations")
    .select(
      "id, event_id, participant_id, reg_source, registration_status, ticket_public_code, check_in_at, check_in_method, check_out_at, check_out_method, created_at, participants(nim, full_name, email, phone_wa, class_label), event_feedbacks(id, rating_speaker, rating_material, rating_venue, comment, submitted_at), certificates(id, certificate_number, verification_code, signer_name_snapshot, signer_nip_snapshot, signer_title_snapshot, skp_points, email_sent_at, issued_at, is_revoked)"
    );

  regQuery = isUuid(cleanCode)
    ? regQuery.eq("id", cleanCode)
    : regQuery.eq("ticket_public_code", cleanCode.toUpperCase());

  const { data: regRow, error } = await regQuery.maybeSingle();
  if (error || !regRow) {
    return NextResponse.json(
      { ok: false, message: "Data pass tiket tidak ditemukan." },
      { status: 404 }
    );
  }

  const { data: evRow } = await supabaseAdmin
    .from("events_public_catalog")
    .select("*")
    .eq("id", regRow.event_id)
    .maybeSingle();

  return NextResponse.json({
    ok: true,
    ticket: mapRegistrationFromDb(regRow),
    event: evRow ? mapEventFromDb(evRow) : null,
  });
}
