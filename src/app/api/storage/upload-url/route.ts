import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { requireAuth } from "@/lib/server-auth";

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
]);
const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB

export async function POST(req: Request) {
  const auth = await requireAuth(req, [
    "SUPER_ADMIN",
    "ADMIN",
    "STAFF",
    "INTERN",
  ]);
  if (!auth.ok) return auth.response;
  if (!supabaseAdmin) {
    return NextResponse.json(
      { ok: false, message: "Layanan penyimpanan belum dikonfigurasi." },
      { status: 503 }
    );
  }

  try {
    const body = await req.json();
    const rawName = String(body?.fileName || "bukti.jpg");
    const contentType = String(body?.contentType || "").toLowerCase().trim();
    const fileSize = Number(body?.fileSize || 0);

    if (!ALLOWED_MIME_TYPES.has(contentType)) {
      return NextResponse.json(
        {
          ok: false,
          message:
            "Format berkas tidak diizinkan. Gunakan JPG, PNG, WebP, atau PDF.",
        },
        { status: 400 }
      );
    }

    if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > MAX_FILE_BYTES) {
      return NextResponse.json(
        {
          ok: false,
          message: "Ukuran berkas harus antara 1 byte hingga 5 MB.",
        },
        { status: 400 }
      );
    }

    const ownerScope = auth.user.internId || auth.user.userId;
    const safeFileName = rawName
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .slice(-80);
    const storagePath = `${ownerScope}/${Date.now()}-${safeFileName}`;

    const { data, error } = await supabaseAdmin.storage
      .from("logbook-proofs")
      .createSignedUploadUrl(storagePath);

    if (error || !data?.signedUrl) {
      return NextResponse.json(
        { ok: false, message: "Gagal menerbitkan URL unggahan aman." },
        { status: 500 }
      );
    }

    const { data: readData } = await supabaseAdmin.storage
      .from("logbook-proofs")
      .createSignedUrl(storagePath, 300);

    return NextResponse.json({
      ok: true,
      storagePath,
      signedUploadUrl: data.signedUrl,
      signedReadUrl: readData?.signedUrl || null,
    });
  } catch {
    return NextResponse.json(
      { ok: false, message: "Kesalahan server saat membuat URL unggahan." },
      { status: 500 }
    );
  }
}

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
      { ok: false, message: "Layanan penyimpanan belum dikonfigurasi." },
      { status: 503 }
    );
  }

  const { searchParams } = new URL(req.url);
  const storagePath = (searchParams.get("path") || "").trim();

  if (
    !storagePath ||
    storagePath.includes("..") ||
    storagePath.startsWith("/")
  ) {
    return NextResponse.json(
      { ok: false, message: "Path berkas tidak valid." },
      { status: 400 }
    );
  }

  if (auth.user.role === "INTERN") {
    const allowedPrefix = `${auth.user.internId || auth.user.userId}/`;
    if (!storagePath.startsWith(allowedPrefix)) {
      return NextResponse.json(
        { ok: false, message: "Anda tidak memiliki izin membaca berkas ini." },
        { status: 403 }
      );
    }
  }

  const { data, error } = await supabaseAdmin.storage
    .from("logbook-proofs")
    .createSignedUrl(storagePath, 300);

  if (error || !data?.signedUrl) {
    return NextResponse.json(
      { ok: false, message: "Berkas bukti tidak ditemukan." },
      { status: 404 }
    );
  }

  return NextResponse.json({
    ok: true,
    signedUrl: data.signedUrl,
    expiresInSeconds: 300,
  });
}
