import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { requireAuth } from "@/lib/server-auth";
import { mapRegistrationFromDb } from "@/lib/db-service";
import { isUuid, parsePagination, sanitizeTextParam } from "@/lib/api-utils";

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

  const { id } = await context.params;
  if (!isUuid(id)) {
    return NextResponse.json(
      { ok: false, message: "ID acara tidak valid." },
      { status: 400 }
    );
  }

  const { searchParams } = new URL(req.url);
  const regSource = (searchParams.get("regSource") || "ALL").toUpperCase();
  const q = sanitizeTextParam(searchParams.get("q") || "", 80);
  const { page, limit, from, to } = parsePagination(req.url, 25, 100);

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
      "id, event_id, participant_id, reg_source, registration_status, ticket_public_code, check_in_at, check_in_method, checked_in_by_user_id, check_out_at, check_out_method, checked_out_by_user_id, created_at, participants(nim, full_name, email, phone_wa, class_label), event_feedbacks(id, rating_speaker, rating_material, rating_venue, comment, submitted_at), certificates(id, certificate_number, verification_code, signer_name_snapshot, signer_nip_snapshot, signer_title_snapshot, skp_points, email_sent_at, issued_at, is_revoked)",
      { count: "exact" }
    )
    .eq("event_id", id)
    .order("created_at", { ascending: false })
    .range(from, to);

  if (
    ["SELF_REG", "BULK_IMPORT", "OTS_WALKIN", "CLASS_CODE"].includes(regSource)
  ) {
    query = query.eq("reg_source", regSource);
  }

  if (isTicketCodeQuery) {
    query = query.ilike("ticket_public_code", `%${q}%`);
  } else if (matchedParticipantIds) {
    query = query.in("participant_id", matchedParticipantIds);
  }

  const { data, error, count } = await query;
  if (error) {
    return NextResponse.json(
      { ok: false, message: "Gagal memuat daftar peserta acara." },
      { status: 500 }
    );
  }

  const total = count ?? 0;
  return NextResponse.json({
    ok: true,
    data: {
      items: (data || []).map(mapRegistrationFromDb),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}
