import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { checkRateLimit, getClientIpHash } from "@/lib/rate-limit";
import { isUuid, sanitizeTextParam } from "@/lib/api-utils";
import {
  decryptEventSecret,
  hashSensitiveCode,
  verifyServerDynamicSubmission,
} from "@/lib/totp-server";

export async function POST(req: Request) {
  if (!supabaseAdmin) {
    return NextResponse.json(
      { ok: false, message: "Database belum tersedia." },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const cleanNim = sanitizeTextParam(body?.nim, 40);
    const cleanSlug = sanitizeTextParam(body?.eventSlug, 100).toLowerCase();
    const cleanEventId = body?.eventId;
    const cleanRegId = body?.registrationId;
    const rawToken = String(
      body?.scannedQrPayload || body?.enteredPin || body?.codeOrPayload || ""
    ).trim();
    const effectivePhase: "IN" | "OUT" =
      (body?.phase || body?.stage) === "OUT" ? "OUT" : "IN";

    if (!cleanNim || !rawToken || (!cleanSlug && !isUuid(cleanEventId))) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Parameter NIM, kode QR/PIN proyektor, dan identitas acara wajib diisi.",
        },
        { status: 400 }
      );
    }

    const ipHash = getClientIpHash(req);
    const rate = await checkRateLimit(`presence:${ipHash}:${cleanNim}`, 5, 60);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          ok: false,
          rateLimited: true,
          message: `Proteksi Anti-Brute-Force: terlalu banyak percobaan salah untuk NIM ${cleanNim}. Tunggu ${rate.retryAfterSeconds} detik.`,
        },
        { status: 429 }
      );
    }

    let evQuery = supabaseAdmin
      .from("events")
      .select(
        "id, slug, title, checkin_mode, checkout_mode, is_checkin_open, is_checkout_open, totp_secret_encrypted"
      );
    evQuery = isUuid(cleanEventId)
      ? evQuery.eq("id", cleanEventId)
      : evQuery.eq("slug", cleanSlug);

    const { data: evRow } = await evQuery.maybeSingle();
    if (!evRow || !evRow.totp_secret_encrypted) {
      return NextResponse.json(
        { ok: false, message: "Acara tidak ditemukan di server." },
        { status: 404 }
      );
    }

    if (effectivePhase === "IN" && evRow.checkin_mode === "GATEKEEPER") {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Presensi masuk acara ini hanya dilakukan melalui pemindai petugas di gerbang. Tunjukkan QR E-Tiket Anda kepada panitia.",
        },
        { status: 403 }
      );
    }

    if (effectivePhase === "OUT" && evRow.checkout_mode === "GATEKEEPER") {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Presensi keluar acara ini hanya dilakukan melalui pemindai petugas di gerbang. Tunjukkan QR E-Tiket Anda kepada panitia.",
        },
        { status: 403 }
      );
    }

    if (effectivePhase === "IN" && !evRow.is_checkin_open) {
      return NextResponse.json(
        {
          ok: false,
          message: `Pintu Check-In untuk kegiatan "${evRow.title}" sedang dikunci oleh panitia.`,
        },
        { status: 403 }
      );
    }

    if (effectivePhase === "OUT" && !evRow.is_checkout_open) {
      return NextResponse.json(
        {
          ok: false,
          message: `Pintu Check-Out untuk kegiatan "${evRow.title}" belum dibuka oleh panitia.`,
        },
        { status: 403 }
      );
    }

    const plainSecret = decryptEventSecret(evRow.totp_secret_encrypted);
    const verification = verifyServerDynamicSubmission(
      evRow.slug,
      plainSecret,
      rawToken
    );

    if (!verification.valid) {
      return NextResponse.json(
        {
          ok: false,
          reason: verification.reason,
          remainingAttempts: rate.remaining,
          message: verification.reason,
        },
        { status: 403 }
      );
    }

    let resolvedRegId: string | null = null;
    if (isUuid(cleanRegId)) {
      const { data: regCheck } = await supabaseAdmin
        .from("event_registrations")
        .select("id, participants(nim)")
        .eq("id", cleanRegId)
        .eq("event_id", evRow.id)
        .maybeSingle();

      const p = Array.isArray((regCheck as any)?.participants)
        ? (regCheck as any).participants[0]
        : (regCheck as any)?.participants;
      if (regCheck && p?.nim === cleanNim) {
        resolvedRegId = regCheck.id;
      }
    }

    if (!resolvedRegId) {
      const { data: partRow } = await supabaseAdmin
        .from("participants")
        .select("id")
        .eq("nim", cleanNim)
        .maybeSingle();

      if (partRow) {
        const { data: regByPart } = await supabaseAdmin
          .from("event_registrations")
          .select("id")
          .eq("event_id", evRow.id)
          .eq("participant_id", partRow.id)
          .maybeSingle();
        if (regByPart) resolvedRegId = regByPart.id;
      }
    }

    if (!resolvedRegId) {
      return NextResponse.json(
        {
          ok: false,
          message: `NIM ${cleanNim} belum terdaftar pada kegiatan "${evRow.title}".`,
        },
        { status: 404 }
      );
    }

    const deviceHash = body?.deviceFingerprint
      ? hashSensitiveCode(String(body.deviceFingerprint))
      : null;

    const { data: rpcRes, error: rpcErr } = await supabaseAdmin.rpc(
      "rpc_record_attendance",
      {
        p_registration_id: resolvedRegId,
        p_phase: effectivePhase,
        p_method: verification.methodUsed,
        p_actor_user_id: null,
        p_device_hash: deviceHash,
        p_ip_hash: ipHash,
        p_user_agent: req.headers.get("user-agent") || "",
      }
    );

    if (rpcErr || !rpcRes) {
      return NextResponse.json(
        { ok: false, message: "Gagal menyimpan status presensi ke basis data." },
        { status: 500 }
      );
    }

    if (!rpcRes.ok) {
      const status =
        rpcRes.code === "ALREADY_CHECKED_IN" ||
        rpcRes.code === "ALREADY_CHECKED_OUT"
          ? 409
          : 403;
      return NextResponse.json(
        { ok: false, code: rpcRes.code, message: rpcRes.message },
        { status }
      );
    }

    return NextResponse.json({
      ok: true,
      stage: effectivePhase,
      phase: effectivePhase,
      method: verification.methodUsed,
      timestamp: rpcRes.timestamp,
      verifiedAt: rpcRes.timestamp,
      message: `Presensi ${effectivePhase === "IN" ? "Check-In" : "Check-Out"} terverifikasi sah oleh server.`,
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Kesalahan verifikasi server." },
      { status: 500 }
    );
  }
}
