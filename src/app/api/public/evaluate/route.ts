import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { checkRateLimit, getClientIpHash } from "@/lib/rate-limit";
import { isUuid, sanitizeTextParam } from "@/lib/api-utils";
import { generateCertificateVerifyCode } from "@/lib/totp-server";

export async function POST(req: Request) {
  if (!supabaseAdmin) {
    return NextResponse.json(
      { ok: false, message: "Database belum tersedia." },
      { status: 503 }
    );
  }

  const ipHash = getClientIpHash(req);
  const rate = await checkRateLimit(`eval:${ipHash}`, 10, 600);
  if (!rate.allowed) {
    return NextResponse.json(
      { ok: false, message: "Terlalu banyak permintaan. Coba sebentar lagi." },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const ticketPublicCode = sanitizeTextParam(body?.ticketPublicCode, 60).toUpperCase();
    const registrationIdParam = body?.registrationId;
    const nimParam = sanitizeTextParam(body?.nim, 40);

    const ratingSpeaker = Number(body?.ratingSpeaker);
    const ratingMaterial = Number(body?.ratingMaterial);
    const ratingVenue = Number(body?.ratingVenue);
    const comment = String(body?.comment || "").trim().slice(0, 1200);

    if (
      ![ratingSpeaker, ratingMaterial, ratingVenue].every(
        (r) => Number.isInteger(r) && r >= 1 && r <= 5
      )
    ) {
      return NextResponse.json(
        { ok: false, message: "Skor penilaian harus berupa angka 1 sampai 5." },
        { status: 400 }
      );
    }

    if (comment.length < 5) {
      return NextResponse.json(
        { ok: false, message: "Masukan dan intisari materi minimal 5 karakter." },
        { status: 400 }
      );
    }

    let resolvedRegId: string | null = null;
    if (ticketPublicCode) {
      const { data: regRow } = await supabaseAdmin
        .from("event_registrations")
        .select("id")
        .eq("ticket_public_code", ticketPublicCode)
        .maybeSingle();
      if (regRow) resolvedRegId = regRow.id;
    } else if (isUuid(registrationIdParam) && nimParam) {
      const { data: regRow } = await supabaseAdmin
        .from("event_registrations")
        .select("id, participants(nim)")
        .eq("id", registrationIdParam)
        .maybeSingle();

      const p = Array.isArray((regRow as any)?.participants)
        ? (regRow as any).participants[0]
        : (regRow as any)?.participants;
      if (regRow && p?.nim === nimParam) {
        resolvedRegId = regRow.id;
      }
    }

    if (!resolvedRegId) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Data pendaftaran tidak ditemukan atau kode pass tiket tidak valid.",
        },
        { status: 404 }
      );
    }

    const verificationCode = generateCertificateVerifyCode();
    const { data: rpcRes, error: rpcErr } = await supabaseAdmin.rpc(
      "rpc_submit_feedback_and_issue_certificate",
      {
        p_registration_id: resolvedRegId,
        p_rating_speaker: ratingSpeaker,
        p_rating_material: ratingMaterial,
        p_rating_venue: ratingVenue,
        p_comment: comment,
        p_verification_code: verificationCode,
        p_skp_points: 2.0,
      }
    );

    if (rpcErr || !rpcRes) {
      return NextResponse.json(
        { ok: false, message: "Gagal menerbitkan E-Sertifikat." },
        { status: 500 }
      );
    }

    if (!rpcRes.ok) {
      const status =
        rpcRes.code === "ATTENDANCE_INCOMPLETE"
          ? 403
          : rpcRes.code === "SIGNER_NOT_CONFIGURED"
          ? 503
          : 400;
      return NextResponse.json(
        { ok: false, code: rpcRes.code, message: rpcRes.message },
        { status }
      );
    }

    return NextResponse.json({
      ok: true,
      alreadyIssued: Boolean(rpcRes.already_issued),
      message: `Evaluasi tersimpan dan E-Sertifikat (${rpcRes.certificate_number}) resmi diterbitkan.`,
      certificate: {
        id: rpcRes.certificate_id,
        certificateNumber: rpcRes.certificate_number,
        verificationCode: rpcRes.verification_code,
        signerNameSnapshot: rpcRes.signer_name_snapshot,
        signerNipSnapshot: rpcRes.signer_nip_snapshot,
        signerTitleSnapshot: rpcRes.signer_title_snapshot,
        issuedAt: rpcRes.issued_at,
      },
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Kesalahan server saat memproses evaluasi." },
      { status: 500 }
    );
  }
}
