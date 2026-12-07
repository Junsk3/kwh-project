import crypto from "crypto";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { requireAuth } from "@/lib/server-auth";
import { writeAuditLog } from "@/lib/audit";
import { mapEventFromDb } from "@/lib/db-service";
import {
  isUuid,
  parsePagination,
  sanitizeSafeHttpUrl,
  sanitizeTextParam,
} from "@/lib/api-utils";
import {
  encryptEventSecret,
  generateEventTotpSecret,
  hashSensitiveCode,
} from "@/lib/totp-server";

const SAFE_EVENT_COLUMNS =
  "id, slug, title, category, format, description, speaker_name, speaker_role, location_name, maps_url, banner_url, organizer_name, event_date, start_time, end_time, quota, registered_count, price_type, price_amount, is_registration_open, checkin_mode, checkout_mode, is_checkin_open, is_checkout_open, cert_number_prefix, cert_seq_counter, signer_user_id, pic_user_id, created_by, created_at";

function normalizePgTime(raw: unknown, fallback: string): string {
  const str = String(raw ?? "").trim();
  const match = str.match(/(\d{1,2})[:.](\d{2})/);
  if (!match) return fallback;
  const hh = Math.min(23, Math.max(0, Number(match[1])));
  const mm = Math.min(59, Math.max(0, Number(match[2])));
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00`;
}

export async function GET(req: Request) {
  const auth = await requireAuth(req, ["SUPER_ADMIN", "ADMIN", "STAFF"]);
  if (!auth.ok) return auth.response;
  if (!supabaseAdmin) {
    return NextResponse.json(
      { ok: false, message: "Database belum tersedia." },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(req.url);
  const q = sanitizeTextParam(searchParams.get("q") || "", 80);
  const { page, limit, from, to } = parsePagination(req.url, 25, 100);

  let query = supabaseAdmin
    .from("events")
    .select(SAFE_EVENT_COLUMNS, { count: "exact" })
    .order("event_date", { ascending: false })
    .range(from, to);

  if (q) {
    query = query.or(
      `title.ilike.%${q}%,speaker_name.ilike.%${q}%,location_name.ilike.%${q}%`
    );
  }

  const { data, error, count } = await query;
  if (error) {
    return NextResponse.json(
      { ok: false, message: "Gagal mengambil daftar kegiatan." },
      { status: 500 }
    );
  }

  const total = count ?? 0;
  return NextResponse.json({
    ok: true,
    data: {
      items: (data || []).map(mapEventFromDb),
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

export async function POST(req: Request) {
  const auth = await requireAuth(req, ["SUPER_ADMIN", "ADMIN", "STAFF"]);
  if (!auth.ok) return auth.response;
  if (!supabaseAdmin) {
    return NextResponse.json(
      { ok: false, message: "Database belum tersedia." },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const title = String(body?.title || "").trim().slice(0, 200);
    const slug = String(body?.slug || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 80);
    const speakerName = String(body?.speakerName || "").trim().slice(0, 160);
    const locationName = String(body?.locationName || "").trim().slice(0, 200);
    const eventDate = String(body?.eventDate || "").trim();
    const startTime = normalizePgTime(body?.startTime, "08:30:00");
    const endTime = normalizePgTime(body?.endTime, "12:00:00");
    const quota = Number(body?.quota || 200);

    if (!title || !slug || !speakerName || !locationName || !/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Judul, slug URL, pemateri, lokasi, dan tanggal (YYYY-MM-DD) wajib diisi.",
        },
        { status: 400 }
      );
    }

    if (endTime <= startTime) {
      return NextResponse.json(
        { ok: false, message: "Jam selesai acara harus lebih akhir dari jam mulai." },
        { status: 400 }
      );
    }

    if (!Number.isInteger(quota) || quota < 1 || quota > 10_000) {
      return NextResponse.json(
        { ok: false, message: "Kuota kursi harus berupa angka bulat 1 sampai 10.000." },
        { status: 400 }
      );
    }

    const category = [
      "Seminar",
      "Workshop",
      "Lomba",
      "Meetup",
      "Expo",
      "Pelatihan",
    ].includes(body?.category)
      ? body.category
      : "Seminar";

    const format = ["Offline", "Online", "Hybrid"].includes(body?.format)
      ? body.format
      : "Offline";

    const checkinMode = ["GATEKEEPER", "PROJECTOR", "HYBRID"].includes(
      body?.checkinMode
    )
      ? body.checkinMode
      : "HYBRID";
    const checkoutMode = ["GATEKEEPER", "PROJECTOR", "HYBRID"].includes(
      body?.checkoutMode
    )
      ? body.checkoutMode
      : "PROJECTOR";

    const plainTotpSecret = generateEventTotpSecret();
    const totpSecretEncrypted = encryptEventSecret(plainTotpSecret);
    const rawFastTrack = String(body?.classFasttrackCode || "").trim();
    const classFasttrackCodeHash = rawFastTrack
      ? hashSensitiveCode(rawFastTrack)
      : null;

    const rawMaps = String(body?.mapsUrl || "").trim();
    const safeMapsUrl = rawMaps ? sanitizeSafeHttpUrl(rawMaps) : null;
    if (rawMaps && !safeMapsUrl) {
      return NextResponse.json(
        { ok: false, message: "Tautan peta/rapat harus diawali http:// atau https://." },
        { status: 400 }
      );
    }

    const rawBanner = String(body?.bannerUrl || "").trim();
    const safeBannerUrl = rawBanner ? sanitizeSafeHttpUrl(rawBanner) : null;
    if (rawBanner && !safeBannerUrl) {
      return NextResponse.json(
        { ok: false, message: "Tautan gambar spanduk harus diawali http:// atau https://." },
        { status: 400 }
      );
    }

    const slugCode =
      slug
        .replace(/[^a-z0-9]/gi, "")
        .toUpperCase()
        .slice(0, 8) || "EVT";
    const yearStr = eventDate.slice(0, 4);
    const requestedPrefix = String(body?.certNumberPrefix || "")
      .trim()
      .replace(/\/+$/, "")
      .slice(0, 60);
    let certNumberPrefix =
      requestedPrefix || `SERT/KWU-UMB/${yearStr}/${slugCode}`;

    const { data: existingPrefixEv } = await supabaseAdmin
      .from("events")
      .select("id")
      .eq("cert_number_prefix", certNumberPrefix)
      .maybeSingle();

    if (existingPrefixEv) {
      const candidateWithSlug = `${certNumberPrefix}/${slugCode}`.slice(0, 72);
      const { data: secondCheck } = await supabaseAdmin
        .from("events")
        .select("id")
        .eq("cert_number_prefix", candidateWithSlug)
        .maybeSingle();
      certNumberPrefix = secondCheck
        ? `${certNumberPrefix}/${crypto.randomBytes(2).toString("hex").toUpperCase()}`.slice(
            0,
            72
          )
        : candidateWithSlug;
    }

    const { data: created, error } = await supabaseAdmin
      .from("events")
      .insert({
        slug,
        title,
        category,
        format,
        description: String(body?.description || "").trim(),
        speaker_name: speakerName,
        speaker_role: String(body?.speakerRole || "").trim(),
        location_name: locationName,
        maps_url: safeMapsUrl,
        banner_url: safeBannerUrl,
        organizer_name:
          String(body?.organizerName || "").trim() ||
          "Biro Pengelolaan Kewirausahaan Universitas Mercu Buana",
        event_date: eventDate,
        start_time: startTime,
        end_time: endTime,
        quota,
        price_type: "GRATIS",
        price_amount: 0,
        is_registration_open: body?.isRegistrationOpen ?? true,
        checkin_mode: checkinMode,
        checkout_mode: checkoutMode,
        is_checkin_open: Boolean(body?.isCheckinOpen ?? false),
        is_checkout_open: Boolean(body?.isCheckoutOpen ?? false),
        class_fasttrack_code_hash: classFasttrackCodeHash,
        totp_secret_encrypted: totpSecretEncrypted,
        cert_number_prefix: certNumberPrefix,
        signer_user_id: isUuid(body?.signerUserId) ? body.signerUserId : null,
        pic_user_id: isUuid(body?.picUserId) ? body.picUserId : auth.user.userId,
        created_by: auth.user.userId,
      })
      .select(SAFE_EVENT_COLUMNS)
      .single();

    if (error || !created) {
      const isDuplicate = error?.code === "23505";
      return NextResponse.json(
        {
          ok: false,
          message: isDuplicate
            ? `Slug URL "${slug}" sudah digunakan acara lain.`
            : error?.message || "Gagal menerbitkan acara baru.",
        },
        { status: isDuplicate ? 409 : 500 }
      );
    }

    await writeAuditLog({
      actorUserId: auth.user.userId,
      action: "EVENT_CREATED",
      entityType: "events",
      entityId: created.id,
      metadata: { slug, title, quota },
      req,
    });

    return NextResponse.json(
      {
        ok: true,
        message: `Acara "${title}" berhasil diterbitkan.`,
        event: mapEventFromDb(created),
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, message: "Kesalahan server saat membuat acara." },
      { status: 500 }
    );
  }
}
