import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { supabaseAdmin } from "@/lib/supabase";
import { requireAuth } from "@/lib/server-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import { hashTicketToken } from "@/lib/totp-server";
import {
  escapeHtml,
  isResendConfigured,
  isUuid,
  isValidEmail,
  sanitizeTextParam,
} from "@/lib/api-utils";

function failTicketEmail(message: string, status: number) {
  return NextResponse.json(
    { ok: false, success: false, message, error: message },
    { status }
  );
}

export async function POST(req: Request) {
  if (!supabaseAdmin) {
    return failTicketEmail("Database belum tersedia.", 503);
  }

  try {
    const body = await req.json();
    const registrationIdParam = body?.registrationId;
    const ticketPublicCodeParam = sanitizeTextParam(
      body?.ticketPublicCode || body?.ticketId,
      60
    ).toUpperCase();

    if (!isUuid(registrationIdParam) && !ticketPublicCodeParam) {
      return failTicketEmail(
        "Parameter registrationId atau ticketPublicCode wajib diisi.",
        400
      );
    }

    const staffAuth = await requireAuth(req, ["SUPER_ADMIN", "ADMIN", "STAFF"]);
    const isStaff = staffAuth.ok;

    if (!isStaff && !ticketPublicCodeParam) {
      return failTicketEmail(
        "Otorisasi tidak sah untuk mengirim ulang E-Tiket.",
        403
      );
    }

    let regQuery = supabaseAdmin
      .from("event_registrations")
      .select(
        "id, event_id, ticket_public_code, ticket_token_hash, registration_status, participants!inner(nim, full_name, email, class_label)"
      );

    regQuery = isUuid(registrationIdParam)
      ? regQuery.eq("id", registrationIdParam)
      : regQuery.eq("ticket_public_code", ticketPublicCodeParam);

    const { data: regRow, error: regErr } = await regQuery.maybeSingle();
    if (regErr || !regRow) {
      return failTicketEmail("Data pendaftaran peserta tidak ditemukan.", 404);
    }

    if (
      !isStaff &&
      regRow.ticket_public_code.toUpperCase() !== ticketPublicCodeParam
    ) {
      return failTicketEmail(
        "Kode tiket tidak cocok dengan data pendaftaran.",
        403
      );
    }

    const rate = await checkRateLimit(`sendticket:${regRow.id}`, 3, 600);
    if (!rate.allowed) {
      return failTicketEmail(
        `Batas pengiriman ulang email E-Tiket tercapai. Tunggu ${rate.retryAfterSeconds} detik.`,
        429
      );
    }

    const { data: evRow } = await supabaseAdmin
      .from("events_public_catalog")
      .select("title, event_date, start_time, end_time, location_name")
      .eq("id", regRow.event_id)
      .single();

    const pData = Array.isArray((regRow as any).participants)
      ? (regRow as any).participants[0]
      : (regRow as any).participants;

    const recipientEmail = String(pData?.email || "").trim().toLowerCase();
    if (!isValidEmail(recipientEmail)) {
      return failTicketEmail(
        "Alamat email peserta tidak valid di database.",
        400
      );
    }

    const safeName = escapeHtml(pData?.full_name || "Peserta Acara");
    const safeNim = escapeHtml(pData?.nim || "");
    const safeStudyProgram = escapeHtml(pData?.class_label || "");
    const safeEventTitle = escapeHtml(evRow?.title || "Kegiatan Biro KWU UMB");
    const safeEventDate = escapeHtml(String(evRow?.event_date || "-"));
    const safeEventTime = escapeHtml(
      evRow?.start_time && evRow?.end_time
        ? `${String(evRow.start_time).slice(0, 5)} - ${String(evRow.end_time).slice(0, 5)} WIB`
        : "08:30 WIB"
    );
    const safeLocation = escapeHtml(
      evRow?.location_name || "Kampus Universitas Mercu Buana"
    );
    const ticketPublicCode = String(regRow.ticket_public_code);
    const safeTicketCode = escapeHtml(ticketPublicCode);
    const safeFileNim =
      String(pData?.nim || "peserta").replace(/[^a-zA-Z0-9_-]/g, "") ||
      "peserta";

    const candidateRawToken =
      typeof body?.ticketRawToken === "string"
        ? body.ticketRawToken.trim()
        : "";
    const qrPayload =
      candidateRawToken &&
      regRow.ticket_token_hash &&
      hashTicketToken(candidateRawToken) === regRow.ticket_token_hash
        ? candidateRawToken
        : ticketPublicCode;
    const qrBuffer = await QRCode.toBuffer(qrPayload, {
      errorCorrectionLevel: "H",
      margin: 2,
      width: 350,
      color: { dark: "#0F172A", light: "#FFFFFF" },
    });

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const ticketUrl = `${appUrl}/tiket/${encodeURIComponent(ticketPublicCode)}`;

    const emailHtml = `
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>E-Tiket Resmi Biro Kewirausahaan UMB</title>
</head>
<body style="margin:0;padding:0;background-color:#0f172a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#e2e8f0;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#0f172a;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width:540px;background-color:#1e293b;border-radius:16px;border:1px solid #334155;overflow:hidden;" cellspacing="0" cellpadding="0" border="0">
          <tr>
            <td style="padding:28px 24px;background-color:#003366;border-bottom:1px solid rgba(255,255,255,0.1);text-align:center;">
              <div style="font-size:11px;font-weight:700;letter-spacing:1.5px;color:#38bdf8;text-transform:uppercase;margin-bottom:6px;">
                UNIVERSITAS MERCU BUANA
              </div>
              <h1 style="margin:0;font-size:20px;font-weight:800;color:#ffffff;line-height:1.3;">
                Biro Pengelolaan Kewirausahaan UMB
              </h1>
              <div style="display:inline-block;margin-top:12px;padding:4px 12px;background-color:#075985;border:1px solid #38bdf8;border-radius:9999px;font-size:12px;color:#ffffff;font-weight:600;">
                E-TIKET RESMI &amp; PASS MASUK
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:24px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin-bottom:20px;">
                <tr>
                  <td style="font-size:13px;color:#94a3b8;padding-bottom:4px;">Nama Peserta</td>
                  <td align="right" style="font-size:14px;font-weight:700;color:#f8fafc;padding-bottom:4px;">${safeName}</td>
                </tr>
                <tr>
                  <td style="font-size:13px;color:#94a3b8;padding-bottom:4px;">NIM Mahasiswa</td>
                  <td align="right" style="font-size:14px;font-family:monospace;font-weight:600;color:#38bdf8;padding-bottom:4px;">${safeNim}</td>
                </tr>
                ${safeStudyProgram ? `<tr><td style="font-size:13px;color:#94a3b8;padding-bottom:4px;">Kelas / Prodi</td><td align="right" style="font-size:13px;color:#cbd5e1;padding-bottom:4px;">${safeStudyProgram}</td></tr>` : ""}
                <tr>
                  <td style="font-size:13px;color:#94a3b8;padding-bottom:4px;">Kode Pass Tiket</td>
                  <td align="right" style="font-size:13px;font-family:monospace;color:#94a3b8;padding-bottom:4px;">${safeTicketCode}</td>
                </tr>
              </table>
              <div style="background-color:#0f172a;border-radius:12px;border:1px solid #334155;padding:16px;margin-bottom:24px;">
                <div style="font-size:15px;font-weight:700;color:#ffffff;margin-bottom:8px;line-height:1.4;">${safeEventTitle}</div>
                <div style="font-size:13px;color:#cbd5e1;margin-bottom:6px;"><strong>${safeEventDate}</strong> · <strong>${safeEventTime}</strong></div>
                <div style="font-size:13px;color:#94a3b8;">Lokasi: ${safeLocation}</div>
              </div>
              <div style="text-align:center;background-color:#ffffff;border-radius:12px;padding:24px;margin-bottom:20px;">
                <img src="cid:ticket-qr-code" alt="QR Code E-Tiket" width="220" height="220" style="display:inline-block;width:220px;height:220px;border-radius:8px;" />
                <div style="margin-top:10px;font-family:monospace;font-size:12px;font-weight:700;color:#003366;">${safeTicketCode}</div>
              </div>
              <div style="text-align:center;margin-top:20px;">
                <a href="${ticketUrl}" target="_blank" style="display:inline-block;background-color:#0284c7;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 28px;border-radius:10px;">
                  Buka Pass Tiket di Portal
                </a>
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

    const resendApiKey = process.env.RESEND_API_KEY;
    const emailFrom =
      process.env.EMAIL_FROM ||
      process.env.RESEND_FROM_EMAIL ||
      "Biro Kewirausahaan UMB <onboarding@resend.dev>";

    if (isResendConfigured(resendApiKey)) {
      const resendRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: emailFrom,
          to: [recipientEmail],
          subject: `[E-TIKET RESMI] ${String(evRow?.title || "Biro KWU UMB").replace(/[\r\n]/g, " ")} - ${String(pData?.full_name || "").replace(/[\r\n]/g, " ")}`,
          html: emailHtml,
          attachments: [
            {
              filename: `tiket-qr-${safeFileNim}.png`,
              content: qrBuffer.toString("base64"),
              content_id: "ticket-qr-code",
            },
          ],
        }),
      });

      const resendData = await resendRes.json().catch(() => ({}));
      if (!resendRes.ok || resendData?.error) {
        const rawErr = String(
          resendData?.message || resendData?.error?.message || ""
        );
        const isSandboxRestriction =
          resendRes.status === 403 ||
          resendRes.status === 422 ||
          /testing emails|verify a domain|invalid.*to/i.test(rawErr);
        const friendlyMsg = isSandboxRestriction
          ? "E-Tiket tetap aktif di portal. Layanan email Resend saat ini masih dalam mode pengujian (domain pengirim belum diverifikasi untuk alamat tujuan eksternal)."
          : rawErr || "Gagal mengirim email lewat layanan Resend.";
        return NextResponse.json(
          {
            ok: false,
            success: false,
            provider: "resend",
            message: friendlyMsg,
            error: friendlyMsg,
          },
          { status: isSandboxRestriction ? 422 : 502 }
        );
      }

      return NextResponse.json({
        ok: true,
        success: true,
        simulated: false,
        provider: "resend",
        messageId: resendData.id,
        message: `Salinan E-Tiket berhasil dikirim ke ${recipientEmail}.`,
      });
    }

    return NextResponse.json({
      ok: true,
      success: true,
      simulated: true,
      message:
        "E-Tiket aktif di portal (mode simulasi lokal karena layanan email belum dikonfigurasi).",
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        success: false,
        message: "Kesalahan server saat mengirim E-Tiket.",
        error: "Kesalahan server saat mengirim E-Tiket.",
      },
      { status: 500 }
    );
  }
}
