import { NextRequest, NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { mapEventFromDb } from "@/lib/db-service";
import { sanitizeTextParam } from "@/lib/api-utils";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  if (!supabaseAdmin) {
    return NextResponse.json(
      { ok: false, message: "Database belum tersedia." },
      { status: 503 }
    );
  }

  const { slug } = await context.params;
  const cleanSlug = sanitizeTextParam(slug, 100).toLowerCase();
  if (!cleanSlug) {
    return NextResponse.json(
      { ok: false, message: "Slug acara wajib diisi." },
      { status: 400 }
    );
  }

  const { data, error } = await supabaseAdmin
    .from("events_public_catalog")
    .select("*")
    .eq("slug", cleanSlug)
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json(
      { ok: false, message: "Kegiatan tidak ditemukan." },
      { status: 404 }
    );
  }

  return NextResponse.json({
    ok: true,
    event: mapEventFromDb(data),
  });
}
