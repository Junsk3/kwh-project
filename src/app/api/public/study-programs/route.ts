import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET() {
  if (!supabaseAdmin) {
    return NextResponse.json(
      { ok: false, message: "Database belum tersedia." },
      { status: 503 }
    );
  }

  const { data, error } = await supabaseAdmin
    .from("study_programs")
    .select("id, code, name, faculty_name")
    .order("name", { ascending: true });

  if (error) {
    return NextResponse.json(
      { ok: false, message: "Gagal memuat daftar program studi." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    items: (data || []).map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      facultyName: row.faculty_name,
    })),
  });
}
