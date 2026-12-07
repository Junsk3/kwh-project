import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase";
import { requireAuth } from "@/lib/server-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { isUuid } from "@/lib/api-utils";
import {
  CopyTone,
  generateEventCopyWithGemini,
  summarizeFeedbackWithGemini,
} from "@/lib/gemini-server";

export async function POST(req: Request) {
  const auth = await requireAuth(req, ["SUPER_ADMIN", "ADMIN", "STAFF"]);
  if (!auth.ok) return auth.response;

  const rate = await checkRateLimit(`ai:${auth.user.userId}`, 10, 600);
  if (!rate.allowed) {
    return NextResponse.json(
      {
        ok: false,
        message: `Batas penggunaan Asisten Gemini tercapai. Tunggu ${rate.retryAfterSeconds} detik.`,
      },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const mode = String(body?.mode || "COPYWRITER").toUpperCase();

    if (mode === "COPYWRITER") {
      const topic = String(body?.topic || "").trim().slice(0, 180);
      const targetAudience = String(body?.targetAudience || "")
        .trim()
        .slice(0, 160);
      const toneRaw = String(body?.tone || "FORMAL").toUpperCase();
      const tone: CopyTone = ["FORMAL", "SANTAI", "SINGKAT"].includes(toneRaw)
        ? (toneRaw as CopyTone)
        : "FORMAL";

      if (!topic || !targetAudience) {
        return NextResponse.json(
          {
            ok: false,
            message: "Topik acara dan sasaran peserta wajib diisi.",
          },
          { status: 400 }
        );
      }

      const result = await generateEventCopyWithGemini({
        topic,
        targetAudience,
        tone,
        speakerName: body?.speakerName ? String(body.speakerName).trim() : undefined,
        eventDate: body?.eventDate ? String(body.eventDate).trim() : undefined,
        locationName: body?.locationName
          ? String(body.locationName).trim()
          : undefined,
      });

      return NextResponse.json({
        ok: true,
        mode: "COPYWRITER",
        result,
      });
    }

    if (mode === "EVALUATION_SUMMARY") {
      if (!supabaseAdmin) {
        return NextResponse.json(
          { ok: false, message: "Database belum tersedia." },
          { status: 503 }
        );
      }

      const eventId = body?.eventId;
      if (!isUuid(eventId)) {
        return NextResponse.json(
          { ok: false, message: "Parameter eventId wajib diisi dengan UUID valid." },
          { status: 400 }
        );
      }

      const { data: ev } = await supabaseAdmin
        .from("events")
        .select("id, title")
        .eq("id", eventId)
        .maybeSingle();

      if (!ev) {
        return NextResponse.json(
          { ok: false, message: "Acara tidak ditemukan." },
          { status: 404 }
        );
      }

      const { data: regRows } = await supabaseAdmin
        .from("event_registrations")
        .select(
          "id, event_feedbacks(rating_speaker, rating_material, rating_venue, comment)"
        )
        .eq("event_id", eventId);

      const feedbacks = (regRows || [])
        .map((r: any) =>
          Array.isArray(r.event_feedbacks)
            ? r.event_feedbacks[0]
            : r.event_feedbacks
        )
        .filter(Boolean);

      if (feedbacks.length === 0) {
        return NextResponse.json(
          {
            ok: false,
            message:
              "Belum ada evaluasi peserta nyata pada acara ini untuk dirangkum.",
          },
          { status: 400 }
        );
      }

      const avg =
        feedbacks.reduce(
          (acc: number, fb: any) =>
            acc +
            (Number(fb.rating_speaker) +
              Number(fb.rating_material) +
              Number(fb.rating_venue)) /
              3,
          0
        ) / feedbacks.length;

      const comments = feedbacks
        .map((fb: any) => String(fb.comment || "").trim())
        .filter(Boolean);

      const summary = await summarizeFeedbackWithGemini({
        eventTitle: ev.title,
        totalRespondents: feedbacks.length,
        averageRating: avg,
        comments,
      });

      return NextResponse.json({
        ok: true,
        mode: "EVALUATION_SUMMARY",
        stats: {
          totalRespondents: feedbacks.length,
          averageRating: Number(avg.toFixed(2)),
        },
        summary,
      });
    }

    return NextResponse.json(
      { ok: false, message: "Mode asisten tidak dikenal." },
      { status: 400 }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "GEMINI_NOT_CONFIGURED") {
      return NextResponse.json(
        {
          ok: false,
          code: "GEMINI_NOT_CONFIGURED",
          message:
            "GEMINI_API_KEY belum disetel di server. Hubungi administrator sistem.",
        },
        { status: 503 }
      );
    }
    if (msg === "GEMINI_TIMEOUT") {
      return NextResponse.json(
        {
          ok: false,
          code: "GEMINI_TIMEOUT",
          message:
            "Layanan Gemini AI membutuhkan waktu terlalu lama. Silakan coba kirim ulang.",
        },
        { status: 504 }
      );
    }
    if (msg.startsWith("GEMINI_UPSTREAM_429")) {
      return NextResponse.json(
        {
          ok: false,
          code: "GEMINI_QUOTA_EXCEEDED",
          message:
            "Kuota sementara API Gemini sedang penuh. Tunggu satu menit lalu coba lagi.",
        },
        { status: 429 }
      );
    }
    if (
      msg.startsWith("GEMINI_UPSTREAM_401") ||
      msg.startsWith("GEMINI_UPSTREAM_403")
    ) {
      return NextResponse.json(
        {
          ok: false,
          code: "GEMINI_AUTH_ERROR",
          message:
            "Kunci API Gemini ditolak atau layanan Generative Language belum aktif pada proyek Google Cloud.",
        },
        { status: 502 }
      );
    }
    return NextResponse.json(
      {
        ok: false,
        message: "Gagal menghubungi layanan Gemini AI. Coba beberapa saat lagi.",
      },
      { status: 502 }
    );
  }
}
