import crypto from "crypto";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { checkRateLimit, getClientIpHash } from "@/lib/rate-limit";
import { isUuid, isValidEmail, sanitizeTextParam } from "@/lib/api-utils";
import {
  generateTicketCredentials,
  hashSensitiveCode,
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
    const eventIdParam = body?.eventId;
    const eventSlugParam = sanitizeTextParam(body?.eventSlug, 100).toLowerCase();
    const nim = sanitizeTextParam(body?.nim, 40);
    const fullName = String(body?.fullName || body?.name || "")
      .trim()
      .slice(0, 120);
    const email = String(body?.email || "").trim().toLowerCase().slice(0, 120);
    const phoneWa = sanitizeTextParam(body?.phoneWa || body?.phone || "", 30);
    const classLabel = String(body?.classLabel || body?.className || "")
      .trim()
      .slice(0, 120);
    const studyProgramId = isUuid(body?.studyProgramId)
      ? body.studyProgramId
      : null;
    const fastTrackCode = String(body?.fastTrackCode || "").trim();

    if ((!isUuid(eventIdParam) && !eventSlugParam) || !nim || !fullName || !email) {
      return NextResponse.json(
        {
          ok: false,
          message: "Acara, NIM, nama lengkap, dan email wajib diisi.",
        },
        { status: 400 }
      );
    }

    if (!isValidEmail(email)) {
      return NextResponse.json(
        { ok: false, message: "Format alamat email tidak valid." },
        { status: 400 }
      );
    }

    const ipHash = getClientIpHash(req);
    const rate = await checkRateLimit(`pubreg:${ipHash}:${nim}`, 10, 600);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          ok: false,
          message: `Terlalu banyak percobaan pendaftaran. Silakan tunggu ${rate.retryAfterSeconds} detik.`,
        },
        { status: 429 }
      );
    }

    let evQuery = supabaseAdmin
      .from("events")
      .select("id, title, slug, class_fasttrack_code_hash, is_registration_open");
    evQuery = isUuid(eventIdParam)
      ? evQuery.eq("id", eventIdParam)
      : evQuery.eq("slug", eventSlugParam);

    const { data: evRow } = await evQuery.maybeSingle();
    if (!evRow) {
      return NextResponse.json(
        { ok: false, message: "Kegiatan tidak ditemukan." },
        { status: 404 }
      );
    }

    let regSource: "SELF_REG" | "CLASS_CODE" = "SELF_REG";
    if (fastTrackCode) {
      if (!evRow.class_fasttrack_code_hash) {
        return NextResponse.json(
          {
            ok: false,
            message:
              "Kegiatan ini tidak menggunakan kode undangan kelas. Kosongkan kolom tersebut untuk mendaftar secara mandiri.",
          },
          { status: 400 }
        );
      }
      const providedHash = hashSensitiveCode(fastTrackCode);
      const a = Buffer.from(providedHash, "hex");
      const b = Buffer.from(String(evRow.class_fasttrack_code_hash), "hex");
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return NextResponse.json(
          {
            ok: false,
            message:
              "Kode undangan kelas tidak sesuai. Periksa kembali kode dari dosen/panitia atau kosongkan jika mendaftar mandiri.",
          },
          { status: 400 }
        );
      }
      regSource = "CLASS_CODE";
    }

    const creds = generateTicketCredentials();
    const { data: rpcRes, error: rpcErr } = await supabaseAdmin.rpc(
      "rpc_register_participant",
      {
        p_event_id: evRow.id,
        p_nim: nim,
        p_full_name: fullName,
        p_email: email,
        p_phone_wa: phoneWa,
        p_class_label: classLabel,
        p_study_program_id: studyProgramId,
        p_reg_source: regSource,
        p_ticket_token_hash: creds.ticketTokenHash,
        p_ticket_public_code: creds.ticketPublicCode,
        p_bound_device_hash: null,
      }
    );

    if (rpcErr || !rpcRes) {
      return NextResponse.json(
        { ok: false, message: "Gagal memproses pendaftaran acara." },
        { status: 500 }
      );
    }

    if (!rpcRes.ok) {
      const status =
        rpcRes.code === "QUOTA_FULL"
          ? 409
          : rpcRes.code === "REGISTRATION_CLOSED"
          ? 403
          : 400;
      return NextResponse.json(
        { ok: false, code: rpcRes.code, message: rpcRes.message },
        { status }
      );
    }

    if (rpcRes.already_registered) {
      const { data: existingParticipant } = await supabaseAdmin
        .from("participants")
        .select("email")
        .eq("id", rpcRes.participant_id)
        .maybeSingle();

      if (
        existingParticipant?.email &&
        existingParticipant.email.toLowerCase() !== email
      ) {
        return NextResponse.json(
          {
            ok: false,
            message:
              "NIM ini sudah terdaftar pada acara tersebut dengan alamat email berbeda.",
          },
          { status: 409 }
        );
      }

      return NextResponse.json({
        ok: true,
        alreadyRegistered: true,
        message: `NIM ${nim} sudah terdaftar sebelumnya. Membuka pass tiket Anda.`,
        registration: {
          id: rpcRes.registration_id,
          ticketPublicCode: rpcRes.ticket_public_code,
          registrationStatus: rpcRes.registration_status,
        },
      });
    }

    return NextResponse.json(
      {
        ok: true,
        alreadyRegistered: false,
        message: `Pendaftaran berhasil untuk ${fullName} (${nim}).`,
        registration: {
          id: rpcRes.registration_id,
          ticketPublicCode: rpcRes.ticket_public_code,
          ticketRawToken: creds.rawToken,
          registrationStatus: rpcRes.registration_status,
          regSource,
        },
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, message: "Kesalahan server saat mendaftar acara." },
      { status: 500 }
    );
  }
}
