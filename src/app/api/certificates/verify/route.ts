import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { checkRateLimit, getClientIpHash } from "@/lib/rate-limit";
import { sanitizeTextParam } from "@/lib/api-utils";

function parseVerificationInput(rawCode: string): {
  extractedCode: string;
  extractedNim?: string;
} {
  const trimmed = rawCode.trim();
  if (trimmed.toUpperCase().startsWith("UMB-CERT|")) {
    const parts = trimmed.split("|");
    return {
      extractedCode: (parts[1] || trimmed).trim(),
      extractedNim: parts[2]?.trim(),
    };
  }
  return { extractedCode: trimmed };
}

export async function GET(req: Request) {
  if (!supabaseAdmin) {
    return NextResponse.json(
      { ok: false, message: "Database belum tersedia." },
      { status: 503 }
    );
  }

  const ipHash = getClientIpHash(req);
  const rate = await checkRateLimit(`certverify:${ipHash}`, 30, 60);
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, message: "Terlalu banyak permintaan verifikasi. Tunggu sebentar." },
      { status: 429 }
    );
  }

  try {
    const { searchParams } = new URL(req.url);
    const rawCode = sanitizeTextParam(searchParams.get("code"), 120);

    if (!rawCode) {
      return NextResponse.json(
        { ok: false, message: "Parameter kode sertifikat wajib diisi." },
        { status: 400 }
      );
    }

    const { extractedCode, extractedNim } = parseVerificationInput(rawCode);
    const cleanCode = extractedCode.trim();

    // 1. Lookup langsung via index unik verification_code atau certificate_number
    const selectClause =
      "id, registration_id, event_id, certificate_number, verification_code, signer_name_snapshot, signer_nip_snapshot, signer_title_snapshot, skp_points, issued_at, is_revoked, event_registrations!inner(check_in_at, check_out_at, participants!inner(nim, full_name, class_label))";

    let { data: certRow } = await supabaseAdmin
      .from("certificates")
      .select(selectClause)
      .ilike("verification_code", cleanCode)
      .maybeSingle();

    if (!certRow) {
      const byNum = await supabaseAdmin
        .from("certificates")
        .select(selectClause)
        .ilike("certificate_number", cleanCode)
        .maybeSingle();
      certRow = byNum.data;
    }

    // 2. Fallback pencarian sertifikat terbaru berdasarkan NIM peserta
    if (!certRow) {
      const { data: partRow } = await supabaseAdmin
        .from("participants")
        .select("id")
        .eq("nim", cleanCode)
        .maybeSingle();

      if (partRow) {
        const { data: regRows } = await supabaseAdmin
          .from("event_registrations")
          .select("id")
          .eq("participant_id", partRow.id);

        const regIds = (regRows || []).map((r: any) => r.id);
        if (regIds.length > 0) {
          const { data: latestCert } = await supabaseAdmin
            .from("certificates")
            .select(selectClause)
            .in("registration_id", regIds)
            .eq("is_revoked", false)
            .order("issued_at", { ascending: false })
            .limit(1)
            .maybeSingle();
          certRow = latestCert;
        }
      }
    }

    if (!certRow) {
      return NextResponse.json(
        { ok: false, message: `Data sertifikat "${rawCode}" tidak ditemukan.` },
        { status: 404 }
      );
    }

    if (certRow.is_revoked) {
      return NextResponse.json(
        {
          ok: false,
          message: "Sertifikat ini telah dicabut dan dinyatakan tidak berlaku lagi.",
        },
        { status: 410 }
      );
    }

    const regInfo = Array.isArray((certRow as any).event_registrations)
      ? (certRow as any).event_registrations[0]
      : (certRow as any).event_registrations;
    const partInfo = Array.isArray(regInfo?.participants)
      ? regInfo.participants[0]
      : regInfo?.participants;

    if (
      extractedNim &&
      partInfo?.nim &&
      partInfo.nim.toLowerCase() !== extractedNim.toLowerCase()
    ) {
      return NextResponse.json(
        { ok: false, message: "Kombinasi kode sertifikat dan NIM tidak cocok." },
        { status: 404 }
      );
    }

    const { data: evRow } = await supabaseAdmin
      .from("events_public_catalog")
      .select("title, event_date, location_name, speaker_name, speaker_role")
      .eq("id", certRow.event_id)
      .maybeSingle();

    return NextResponse.json({
      ok: true,
      data: {
        participantName: partInfo?.full_name || "",
        participantNim: partInfo?.nim || "",
        participantClass: partInfo?.class_label || "",
        checkInAt: regInfo?.check_in_at ?? null,
        checkOutAt: regInfo?.check_out_at ?? null,
        certificate: {
          certificateNumber: certRow.certificate_number,
          verificationCode: certRow.verification_code,
          signerName: certRow.signer_name_snapshot,
          signerNip: certRow.signer_nip_snapshot,
          signerTitle: certRow.signer_title_snapshot,
          skpPoints: Number(certRow.skp_points ?? 2),
          issuedAt: certRow.issued_at,
        },
        event: evRow
          ? {
              title: evRow.title,
              eventDate: String(evRow.event_date),
              locationName: evRow.location_name,
              speakerName: evRow.speaker_name,
              speakerRole: evRow.speaker_role,
            }
          : null,
      },
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        message: "Kesalahan server saat memverifikasi sertifikat.",
      },
      { status: 500 }
    );
  }
}
