import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { supabaseAdmin } from "@/lib/supabase";
import { requireAuth } from "@/lib/server-auth";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  escapeHtml,
  isResendConfigured,
  isUuid,
  isValidEmail,
  sanitizeTextParam,
} from "@/lib/api-utils";

function failCertEmail(message: string, status: number) {
  return NextResponse.json(
    { ok: false, success: false, message, error: message },
    { status }
  );
}

export async function POST(req: Request) {
  if (!supabaseAdmin) {
    return failCertEmail("Database belum tersedia.", 503);
  }

  try {
    const body = await req.json();
    const registrationIdParam = body?.registrationId;
    const verificationCodeParam = sanitizeTextParam(
      body?.verificationCode || body?.verifyCode,
      80
    ).toUpperCase();
    const ticketPublicCodeParam = sanitizeTextParam(
      body?.ticketPublicCode,
      60
    ).toUpperCase();

    if (!isUuid(registrationIdParam) && !verificationCodeParam) {
      return failCertEmail(
        "Parameter registrationId atau verificationCode wajib diisi.",
        400
      );
    }

    const staffAuth = await requireAuth(req, ["SUPER_ADMIN", "ADMIN", "STAFF"]);
    const isStaff = staffAuth.ok;

    if (!isStaff && !verificationCodeParam && !ticketPublicCodeParam) {
      return failCertEmail(
        "Otorisasi tidak sah untuk mengirim salinan E-Sertifikat.",
        403
      );
    }

    let certQuery = supabaseAdmin
      .from("certificates")
      .select(
        "id, registration_id, event_id, certificate_number, verification_code, signer_name_snapshot, signer_nip_snapshot, signer_title_snapshot, skp_points, is_revoked, event_registrations!inner(ticket_public_code, participants!inner(nim, full_name, email, class_label))"
      );

    certQuery = isUuid(registrationIdParam)
      ? certQuery.eq("registration_id", registrationIdParam)
      : certQuery.eq("verification_code", verificationCodeParam);

    const { data: certRow, error: certErr } = await certQuery.maybeSingle();
    if (certErr || !certRow || certRow.is_revoked) {
      return failCertEmail("Sertifikat sah tidak ditemukan.", 404);
    }

    const regInfo = Array.isArray((certRow as any).event_registrations)
      ? (certRow as any).event_registrations[0]
      : (certRow as any).event_registrations;

    if (!isStaff) {
      const matchesVerify =
        verificationCodeParam &&
        certRow.verification_code.toUpperCase() === verificationCodeParam;
      const matchesTicket =
        ticketPublicCodeParam &&
        regInfo?.ticket_public_code?.toUpperCase() === ticketPublicCodeParam;
      if (!matchesVerify && !matchesTicket) {
        return failCertEmail("Kode verifikasi sertifikat tidak cocok.", 403);
      }
    }

    const rate = await checkRateLimit(`sendcert:${certRow.id}`, 3, 600);
    if (!rate.allowed) {
      return failCertEmail(
        `Batas pengiriman ulang email sertifikat tercapai. Tunggu ${rate.retryAfterSeconds} detik.`,
        429
      );
    }

    const pData = Array.isArray(regInfo?.participants)
      ? regInfo.participants[0]
      : regInfo?.participants;
    const recipientEmail = String(pData?.email || "").trim().toLowerCase();
    if (!isValidEmail(recipientEmail)) {
      return failCertEmail(
        "Alamat email peserta tidak valid di database.",
        400
      );
    }

    const { data: evRow } = await supabaseAdmin
      .from("events_public_catalog")
      .select("title, event_date, location_name, speaker_name")
      .eq("id", certRow.event_id)
      .single();

    const safeName = escapeHtml(pData?.full_name || "Peserta Acara");
    const safeNim = escapeHtml(pData?.nim || "");
    const safeStudyProgram = escapeHtml(pData?.class_label || "");
    const safeEventTitle = escapeHtml(evRow?.title || "Kegiatan Kewirausahaan UMB");
    const safeEventDate = escapeHtml(String(evRow?.event_date || "-"));
    const safeEventLocation = escapeHtml(
      evRow?.location_name || "Auditorium Universitas Mercu Buana"
    );
    const safeSpeakerName = escapeHtml(
      evRow?.speaker_name || "Praktisi & Dosen Kewirausahaan UMB"
    );
    const safeCertNumber = escapeHtml(certRow.certificate_number);
    const safeVerifyCode = escapeHtml(certRow.verification_code);
    const safeSignerName = escapeHtml(certRow.signer_name_snapshot);
    const safeSignerTitle = escapeHtml(certRow.signer_title_snapshot);
    const safeFileVerifyCode =
      certRow.verification_code.replace(/[^a-zA-Z0-9_-]/g, "") || "sertifikat";

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const verifyUrl = `${appUrl}/verify/${encodeURIComponent(certRow.verification_code)}`;

    const qrBuffer = await QRCode.toBuffer(verifyUrl, {
      errorCorrectionLevel: "H",
      margin: 2,
      width: 320,
      color: { dark: "#003366", light: "#FFFFFF" },
    });

    const emailHtml = `
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>E-Sertifikat Resmi Biro Kewirausahaan UMB</title>
</head>
<body style="margin:0;padding:0;background-color:#0f172a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#e2e8f0;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#0f172a;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width:580px;background-color:#1e293b;border-radius:16px;border:2px solid #eab308;overflow:hidden;" cellspacing="0" cellpadding="0" border="0">
          <tr>
            <td style="padding:28px 24px;background-color:#003366;border-bottom:2px solid #eab308;text-align:center;">
              <div style="font-size:11px;font-weight:700;letter-spacing:2px;color:#fef08a;text-transform:uppercase;margin-bottom:6px;">
                UNIVERSITAS MERCU BUANA · JAKARTA
              </div>
              <h1 style="margin:0;font-size:21px;font-weight:800;color:#ffffff;line-height:1.3;">
                E-SERTIFIKAT PENGHARGAAN &amp; SKP
              </h1>
              <div style="margin-top:8px;font-size:12px;color:#bae6fd;">
                Nomor Seri Resmi: <strong>${safeCertNumber}</strong>
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 24px;text-align:center;">
              <div style="font-size:12px;color:#94a3b8;text-transform:uppercase;letter-spacing:1.2px;margin-bottom:8px;">
                Diberikan Kepada:
              </div>
              <div style="font-size:24px;font-weight:800;color:#ffffff;margin-bottom:4px;">${safeName}</div>
              <div style="font-size:14px;color:#38bdf8;font-weight:600;margin-bottom:20px;">
                NIM: ${safeNim} ${safeStudyProgram ? `· ${safeStudyProgram}` : ""}
              </div>
              <div style="background-color:#0f172a;border-radius:12px;border:1px solid #334155;padding:18px;margin-bottom:24px;text-align:left;">
                <div style="font-size:15px;font-weight:700;color:#ffffff;margin-bottom:8px;line-height:1.4;">${safeEventTitle}</div>
                <div style="font-size:12px;color:#cbd5e1;margin-bottom:4px;"><strong>Narasumber:</strong> ${safeSpeakerName}</div>
                <div style="font-size:12px;color:#94a3b8;"><strong>Tanggal:</strong> ${safeEventDate} · Bobot: <strong>${certRow.skp_points ?? 2} Poin SKP</strong> · Lokasi: ${safeEventLocation}</div>
              </div>
              <div style="background-color:#ffffff;border-radius:12px;padding:20px;margin-bottom:22px;">
                <img src="cid:cert-qr-code" alt="QR Verifikasi Sertifikat" width="180" height="180" style="display:inline-block;width:180px;height:180px;border-radius:8px;" />
                <div style="margin-top:10px;font-size:12px;font-weight:700;color:#003366;">KODE VALIDASI: ${safeVerifyCode}</div>
              </div>
              <div style="margin-top:18px;">
                <a href="${verifyUrl}" target="_blank" style="display:inline-block;background-color:#0284c7;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 28px;border-radius:10px;">
                  Buka Halaman Verifikasi Publik &amp; Cetak PDF A4
                </a>
              </div>
              <div style="margin-top:24px;padding-top:16px;border-top:1px solid #334155;font-size:12px;color:#94a3b8;">
                Disahkan secara elektronik oleh:<br/>
                <strong style="color:#f8fafc;">${safeSignerName}</strong><br/>
                ${safeSignerTitle}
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
          subject: `[E-SERTIFIKAT RESMI] ${String(evRow?.title || "Biro KWU UMB").replace(/[\r\n]/g, " ")} - ${String(pData?.full_name || "").replace(/[\r\n]/g, " ")}`,
          html: emailHtml,
          attachments: [
            {
              filename: `qr-verifikasi-${safeFileVerifyCode}.png`,
              content: qrBuffer.toString("base64"),
              content_id: "cert-qr-code",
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
          ? "E-Sertifikat tetap sah dan dapat dicetak di portal. Layanan email Resend saat ini masih dalam mode pengujian (domain pengirim belum diverifikasi untuk alamat tujuan eksternal)."
          : rawErr || "Gagal mengirim email sertifikat.";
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

      await supabaseAdmin
        .from("certificates")
        .update({ email_sent_at: new Date().toISOString() })
        .eq("id", certRow.id);

      return NextResponse.json({
        ok: true,
        success: true,
        simulated: false,
        provider: "resend",
        messageId: resendData.id,
        message: `Salinan E-Sertifikat berhasil dikirim ke ${recipientEmail}.`,
      });
    }

    return NextResponse.json({
      ok: true,
      success: true,
      simulated: true,
      message:
        "E-Sertifikat aktif di portal (mode simulasi lokal karena layanan email belum dikonfigurasi).",
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        success: false,
        message: "Kesalahan server saat mengirim sertifikat.",
        error: "Kesalahan server saat mengirim sertifikat.",
      },
      { status: 500 }
    );
  }
}
