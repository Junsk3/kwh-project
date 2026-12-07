import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { requireAuth } from "@/lib/server-auth";
import { writeAuditLog } from "@/lib/audit";
import { isUuid, isValidEmail, sanitizeTextParam } from "@/lib/api-utils";
import { generateTicketCredentials } from "@/lib/totp-server";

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
    const rows = Array.isArray(body?.rows) ? body.rows : [];
    if (rows.length === 0 || rows.length > 500) {
      return NextResponse.json(
        {
          ok: false,
          message: "Kirim antara 1 sampai 500 baris peserta dalam sekali impor.",
        },
        { status: 400 }
      );
    }

    let imported = 0;
    let skipped = 0;
    let quotaFull = false;

    for (const row of rows) {
      const nim = sanitizeTextParam(row?.nim, 40);
      const fullName = String(row?.fullName || row?.name || "").trim().slice(0, 120);
      const rawEmail = String(row?.email || "").trim().toLowerCase();
      const email = isValidEmail(rawEmail)
        ? rawEmail
        : `${nim}@student.mercubuana.ac.id`;
      const phoneWa = sanitizeTextParam(row?.phoneWa || row?.phone || "", 30);
      const classLabel = String(row?.classLabel || row?.className || "Impor CSV").trim().slice(0, 120);

      if (!nim || !fullName) {
        skipped += 1;
        continue;
      }

      const creds = generateTicketCredentials();
      const { data: rpcRes, error } = await supabaseAdmin.rpc(
        "rpc_register_participant",
        {
          p_event_id: eventId,
          p_nim: nim,
          p_full_name: fullName,
          p_email: email,
          p_phone_wa: phoneWa,
          p_class_label: classLabel,
          p_study_program_id: null,
          p_reg_source: "BULK_IMPORT",
          p_ticket_token_hash: creds.ticketTokenHash,
          p_ticket_public_code: creds.ticketPublicCode,
          p_bound_device_hash: null,
        }
      );

      if (error || !rpcRes?.ok) {
        if (rpcRes?.code === "QUOTA_FULL") {
          quotaFull = true;
          break;
        }
        skipped += 1;
        continue;
      }

      if (rpcRes.already_registered) {
        skipped += 1;
      } else {
        imported += 1;
      }
    }

    await writeAuditLog({
      actorUserId: auth.user.userId,
      action: "EVENT_BULK_IMPORT",
      entityType: "events",
      entityId: eventId,
      metadata: { imported, skipped, quotaFull },
      req,
    });

    return NextResponse.json({
      ok: true,
      imported,
      skipped,
      quotaFull,
      message: `${imported} peserta baru diimpor${skipped ? `, ${skipped} dilewati` : ""}${quotaFull ? " (berhenti karena kuota penuh)" : ""}.`,
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Kesalahan server saat impor massal peserta." },
      { status: 500 }
    );
  }
}
