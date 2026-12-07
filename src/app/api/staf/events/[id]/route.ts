import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { requireAuth } from "@/lib/server-auth";
import { writeAuditLog } from "@/lib/audit";
import { mapEventFromDb } from "@/lib/db-service";
import { isUuid, sanitizeSafeHttpUrl } from "@/lib/api-utils";
import { hashSensitiveCode } from "@/lib/totp-server";

const SAFE_EVENT_COLUMNS =
  "id, slug, title, category, format, description, speaker_name, speaker_role, location_name, maps_url, banner_url, organizer_name, event_date, start_time, end_time, quota, registered_count, price_type, price_amount, is_registration_open, checkin_mode, checkout_mode, is_checkin_open, is_checkout_open, cert_number_prefix, cert_seq_counter, signer_user_id, pic_user_id, created_by, created_at";

function normalizePgTime(raw: unknown): string | null {
  const str = String(raw ?? "").trim();
  const match = str.match(/(\d{1,2})[:.](\d{2})/);
  if (!match) return null;
  const hh = Math.min(23, Math.max(0, Number(match[1])));
  const mm = Math.min(59, Math.max(0, Number(match[2])));
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00`;
}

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

  const { data, error } = await supabaseAdmin
    .from("events")
    .select(SAFE_EVENT_COLUMNS)
    .eq("id", id)
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json(
      { ok: false, message: "Acara tidak ditemukan." },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true, event: mapEventFromDb(data) });
}

export async function PATCH(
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
    const { id } = await context.params;
    if (!isUuid(id)) {
      return NextResponse.json(
        { ok: false, message: "ID acara tidak valid." },
        { status: 400 }
      );
    }

    const { data: existing } = await supabaseAdmin
      .from("events")
      .select("id, registered_count, start_time, end_time")
      .eq("id", id)
      .maybeSingle();

    if (!existing) {
      return NextResponse.json(
        { ok: false, message: "Acara tidak ditemukan." },
        { status: 404 }
      );
    }

    const body = await req.json();
    const updates: Record<string, unknown> = {};

    if (body?.title !== undefined) updates.title = String(body.title).trim().slice(0, 200);
    if (body?.description !== undefined) updates.description = String(body.description).trim();
    if (body?.speakerName !== undefined) updates.speaker_name = String(body.speakerName).trim();
    if (body?.speakerRole !== undefined) updates.speaker_role = String(body.speakerRole).trim();
    if (body?.locationName !== undefined) updates.location_name = String(body.locationName).trim();
    if (body?.mapsUrl !== undefined) {
      const rawMaps = String(body.mapsUrl || "").trim();
      if (!rawMaps) {
        updates.maps_url = null;
      } else {
        const safeMaps = sanitizeSafeHttpUrl(rawMaps);
        if (!safeMaps) {
          return NextResponse.json(
            {
              ok: false,
              message: "Tautan peta/rapat harus diawali http:// atau https://.",
            },
            { status: 400 }
          );
        }
        updates.maps_url = safeMaps;
      }
    }
    if (body?.bannerUrl !== undefined) {
      const rawBanner = String(body.bannerUrl || "").trim();
      if (!rawBanner) {
        updates.banner_url = null;
      } else {
        const safeBanner = sanitizeSafeHttpUrl(rawBanner);
        if (!safeBanner) {
          return NextResponse.json(
            {
              ok: false,
              message:
                "Tautan gambar spanduk harus diawali http:// atau https://.",
            },
            { status: 400 }
          );
        }
        updates.banner_url = safeBanner;
      }
    }
    if (body?.organizerName !== undefined) updates.organizer_name = String(body.organizerName).trim();
    if (body?.certNumberPrefix !== undefined) updates.cert_number_prefix = String(body.certNumberPrefix).trim();

    if (body?.category !== undefined && ["Seminar", "Workshop", "Lomba", "Meetup", "Expo", "Pelatihan"].includes(body.category)) {
      updates.category = body.category;
    }
    if (body?.format !== undefined && ["Offline", "Online", "Hybrid"].includes(body.format)) {
      updates.format = body.format;
    }
    if (body?.eventDate !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(String(body.eventDate))) {
      updates.event_date = String(body.eventDate);
    }

    const nextStart = body?.startTime !== undefined ? normalizePgTime(body.startTime) : null;
    const nextEnd = body?.endTime !== undefined ? normalizePgTime(body.endTime) : null;
    if (nextStart) updates.start_time = nextStart;
    if (nextEnd) updates.end_time = nextEnd;

    const effectiveStart = nextStart || String(existing.start_time);
    const effectiveEnd = nextEnd || String(existing.end_time);
    if (effectiveEnd <= effectiveStart) {
      return NextResponse.json(
        { ok: false, message: "Jam selesai acara harus lebih akhir dari jam mulai." },
        { status: 400 }
      );
    }

    if (body?.quota !== undefined) {
      const qNum = Number(body.quota);
      if (!Number.isInteger(qNum) || qNum < existing.registered_count || qNum < 1) {
        return NextResponse.json(
          {
            ok: false,
            message: `Kuota tidak valid atau lebih kecil dari jumlah pendaftar saat ini (${existing.registered_count}).`,
          },
          { status: 400 }
        );
      }
      updates.quota = qNum;
    }

    if (body?.isRegistrationOpen !== undefined) {
      updates.is_registration_open = Boolean(body.isRegistrationOpen);
    }
    if (body?.isCheckinOpen !== undefined) {
      updates.is_checkin_open = Boolean(body.isCheckinOpen);
    }
    if (body?.isCheckoutOpen !== undefined) {
      updates.is_checkout_open = Boolean(body.isCheckoutOpen);
    }
    if (body?.checkinMode !== undefined && ["GATEKEEPER", "PROJECTOR", "HYBRID"].includes(body.checkinMode)) {
      updates.checkin_mode = body.checkinMode;
    }
    if (body?.checkoutMode !== undefined && ["GATEKEEPER", "PROJECTOR", "HYBRID"].includes(body.checkoutMode)) {
      updates.checkout_mode = body.checkoutMode;
    }
    if (body?.signerUserId !== undefined) {
      updates.signer_user_id = isUuid(body.signerUserId) ? body.signerUserId : null;
    }
    if (body?.picUserId !== undefined) {
      updates.pic_user_id = isUuid(body.picUserId) ? body.picUserId : null;
    }
    if (body?.classFasttrackCode !== undefined) {
      const rawCode = String(body.classFasttrackCode).trim();
      updates.class_fasttrack_code_hash = rawCode ? hashSensitiveCode(rawCode) : null;
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { ok: false, message: "Tidak ada kolom acara yang diperbarui." },
        { status: 400 }
      );
    }

    const { data: updated, error } = await supabaseAdmin
      .from("events")
      .update(updates)
      .eq("id", id)
      .select(SAFE_EVENT_COLUMNS)
      .single();

    if (error || !updated) {
      return NextResponse.json(
        { ok: false, message: error?.message || "Gagal memperbarui acara." },
        { status: 500 }
      );
    }

    await writeAuditLog({
      actorUserId: auth.user.userId,
      action:
        updates.is_checkin_open !== undefined || updates.is_checkout_open !== undefined
          ? "EVENT_GATE_TOGGLED"
          : "EVENT_UPDATED",
      entityType: "events",
      entityId: id,
      metadata: { updatedFields: Object.keys(updates) },
      req,
    });

    return NextResponse.json({
      ok: true,
      message: "Konfigurasi acara berhasil diperbarui.",
      event: mapEventFromDb(updated),
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Kesalahan server saat memperbarui acara." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAuth(req, ["SUPER_ADMIN", "ADMIN"]);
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

  const { data: eventRow } = await supabaseAdmin
    .from("events")
    .select("id, title, registered_count")
    .eq("id", id)
    .maybeSingle();

  if (!eventRow) {
    return NextResponse.json(
      { ok: false, message: "Acara tidak ditemukan." },
      { status: 404 }
    );
  }

  if ((eventRow.registered_count ?? 0) > 0) {
    return NextResponse.json(
      {
        ok: false,
        message:
          "Acara yang sudah memiliki peserta terdaftar tidak dapat dihapus untuk menjaga riwayat presensi dan sertifikat.",
      },
      { status: 409 }
    );
  }

  const { error } = await supabaseAdmin.from("events").delete().eq("id", id);
  if (error) {
    return NextResponse.json(
      { ok: false, message: "Gagal menghapus acara." },
      { status: 500 }
    );
  }

  await writeAuditLog({
    actorUserId: auth.user.userId,
    action: "EVENT_DELETED",
    entityType: "events",
    entityId: id,
    metadata: { title: eventRow.title },
    req,
  });

  return NextResponse.json({
    ok: true,
    message: `Acara "${eventRow.title}" berhasil dihapus.`,
  });
}
