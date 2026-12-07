import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { requireAuth } from "@/lib/server-auth";
import { isUuid, sanitizeTextParam } from "@/lib/api-utils";
import {
  decryptEventSecret,
  getServerDynamicQrState,
} from "@/lib/totp-server";

export async function GET(req: Request) {
  const auth = await requireAuth(req, [
    "SUPER_ADMIN",
    "ADMIN",
    "STAFF",
    "INTERN",
  ]);
  if (!auth.ok) return auth.response;
  if (!supabaseAdmin) {
    return NextResponse.json(
      { ok: false, message: "Database belum tersedia." },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(req.url);
  const eventIdParam = searchParams.get("eventId") || "";
  const slugParam = sanitizeTextParam(searchParams.get("slug") || "", 80);
  const isProbe = searchParams.get("probe") === "1";

  if (!isUuid(eventIdParam) && !slugParam) {
    return NextResponse.json(
      { ok: false, message: "Parameter eventId atau slug wajib diisi." },
      { status: 400 }
    );
  }

  let evQuery = supabaseAdmin
    .from("events")
    .select(
      "id, slug, title, quota, registered_count, is_checkin_open, is_checkout_open, totp_secret_encrypted"
    );
  evQuery = isUuid(eventIdParam)
    ? evQuery.eq("id", eventIdParam)
    : evQuery.eq("slug", slugParam);

  const { data: evRow, error: evErr } = await evQuery.maybeSingle();
  if (evErr || !evRow) {
    return NextResponse.json(
      { ok: false, message: "Acara tidak ditemukan." },
      { status: 404 }
    );
  }

  // Peran INTERN hanya boleh membuka layar proyektor jika ditugaskan sebagai PROJECTOR_OP
  if (auth.user.role === "INTERN") {
    if (!auth.user.internId) {
      return NextResponse.json(
        { ok: false, message: "Profil magang tidak ditemukan." },
        { status: 403 }
      );
    }
    const { data: committee } = await supabaseAdmin
      .from("event_committees")
      .select("duty_role")
      .eq("event_id", evRow.id)
      .eq("intern_id", auth.user.internId)
      .maybeSingle();

    if (!committee || committee.duty_role !== "PROJECTOR_OP") {
      if (isProbe) {
        return NextResponse.json({
          ok: true,
          allowed: false,
          dutyRole: committee?.duty_role || null,
        });
      }
      return NextResponse.json(
        {
          ok: false,
          message:
            "Akses ditolak: hanya Staf atau Mahasiswa Magang Operator Layar Panggung yang boleh mengakses token proyektor.",
        },
        { status: 403 }
      );
    }
  }

  const plainSecret = decryptEventSecret(evRow.totp_secret_encrypted);
  const dynamicState = getServerDynamicQrState(evRow.slug, plainSecret);

  const [{ count: checkedInCount }, { count: checkedOutCount }] =
    await Promise.all([
      supabaseAdmin
        .from("event_registrations")
        .select("id", { count: "exact", head: true })
        .eq("event_id", evRow.id)
        .not("check_in_at", "is", null),
      supabaseAdmin
        .from("event_registrations")
        .select("id", { count: "exact", head: true })
        .eq("event_id", evRow.id)
        .not("check_out_at", "is", null),
    ]);

  return NextResponse.json({
    ok: true,
    allowed: true,
    event: {
      id: evRow.id,
      slug: evRow.slug,
      title: evRow.title,
      quota: evRow.quota,
      registeredCount: evRow.registered_count,
      isCheckinOpen: evRow.is_checkin_open,
      isCheckoutOpen: evRow.is_checkout_open,
    },
    counts: {
      checkedIn: checkedInCount ?? 0,
      checkedOut: checkedOutCount ?? 0,
    },
    dynamic: dynamicState,
  });
}
