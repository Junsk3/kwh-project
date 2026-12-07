import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { mapEventFromDb } from "@/lib/db-service";
import { parsePagination, sanitizeTextParam } from "@/lib/api-utils";

export async function GET(req: Request) {
  if (!supabaseAdmin) {
    return NextResponse.json(
      { ok: false, message: "Database belum tersedia." },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(req.url);
  const q = sanitizeTextParam(searchParams.get("q") || "", 80);
  const category = sanitizeTextParam(searchParams.get("category") || "", 40);
  const format = sanitizeTextParam(searchParams.get("format") || "", 20);
  const { page, limit, from, to } = parsePagination(req.url, 12, 50);

  let query = supabaseAdmin
    .from("events_public_catalog")
    .select("*", { count: "exact" })
    .order("event_date", { ascending: true })
    .range(from, to);

  if (
    category &&
    ["Seminar", "Workshop", "Lomba", "Meetup", "Expo", "Pelatihan"].includes(
      category
    )
  ) {
    query = query.eq("category", category);
  }

  if (format && ["Offline", "Online", "Hybrid"].includes(format)) {
    query = query.eq("format", format);
  }

  if (q) {
    query = query.or(
      `title.ilike.%${q}%,speaker_name.ilike.%${q}%,location_name.ilike.%${q}%`
    );
  }

  const { data, error, count } = await query;
  if (error) {
    return NextResponse.json(
      { ok: false, message: "Gagal memuat katalog kegiatan." },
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
