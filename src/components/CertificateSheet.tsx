"use client";

import React from "react";
import { QrMatrixSvg } from "./QrMatrixSvg";

export interface CertificateSheetProps {
  certNumber: string;
  verificationCode: string;
  participantName: string;
  participantNim: string;
  participantClass?: string;
  eventTitle: string;
  eventCategory?: string;
  eventDate: string;
  locationName: string;
  speakerName: string;
  speakerRole: string;
  signerName?: string;
  signerNip?: string | null;
  signerTitle?: string;
  checkInAt?: string | null;
  checkOutAt?: string | null;
  issuedAt?: string | null;
  verifyUrl?: string;
}

function formatTimeOrDash(isoOrTime?: string | null): string {
  if (!isoOrTime) return "-";
  if (/^\d{2}:\d{2}/.test(isoOrTime)) return `${isoOrTime.slice(0, 5)} WIB`;
  try {
    const d = new Date(isoOrTime);
    if (Number.isNaN(d.getTime())) return "-";
    return (
      d.toLocaleTimeString("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Jakarta",
      }) + " WIB"
    );
  } catch {
    return "-";
  }
}

function formatDateReadable(dateStr?: string | null): string {
  if (!dateStr) return "-";
  try {
    const normalized = dateStr.length === 10 ? `${dateStr}T00:00:00+07:00` : dateStr;
    const d = new Date(normalized);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Asia/Jakarta",
    });
  } catch {
    return dateStr;
  }
}

export function CertificateSheet({
  certNumber,
  verificationCode,
  participantName,
  participantNim,
  participantClass,
  eventTitle,
  eventCategory = "Kegiatan Kewirausahaan",
  eventDate,
  locationName,
  speakerName,
  speakerRole,
  signerName,
  signerNip,
  signerTitle,
  checkInAt,
  checkOutAt,
  issuedAt,
  verifyUrl,
}: CertificateSheetProps) {
  const qrValue =
    verifyUrl ||
    (typeof window !== "undefined"
      ? `${window.location.origin}/verify/${encodeURIComponent(verificationCode)}`
      : `https://kwu-umb.id/verify/${encodeURIComponent(verificationCode)}`);

  const formattedEventDate = formatDateReadable(eventDate);
  const formattedIssueDate = issuedAt ? formatDateReadable(issuedAt) : formattedEventDate;
  const resolvedSignerTitle = signerTitle?.trim() || "Pejabat Penandatangan Biro Kewirausahaan";
  const resolvedSignerName = signerName?.trim() || "Biro Kewirausahaan Universitas Mercu Buana";

  return (
    <div className="print-certificate relative overflow-hidden rounded-2xl border-[3px] border-[#003366] bg-white p-6 sm:p-10 text-[#0F172A] shadow-sm">
      <div className="pointer-events-none absolute inset-3 rounded-xl border border-[#0056A3]/35" />

      <div className="relative z-10 flex flex-col items-center text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#003366]/25 bg-[#EBF3FC] px-4 py-1 text-xs font-bold uppercase tracking-widest text-[#003366]">
          Universitas Mercu Buana · Biro Kewirausahaan
        </div>

        <h1 className="mt-4 text-2xl sm:text-3xl font-extrabold tracking-tight text-[#003366] uppercase">
          Sertifikat Penghargaan
        </h1>
        <p className="mt-1 font-mono-num text-xs font-semibold text-[#3F4A5A]">
          Nomor Dokumen: {certNumber}
        </p>

        <p className="mt-5 text-xs uppercase tracking-widest text-[#3F4A5A]">
          Diberikan secara resmi kepada:
        </p>
        <div className="mt-1.5 border-b-2 border-[#003366]/30 px-6 pb-2">
          <div className="text-xl sm:text-2xl font-bold text-[#131822]">
            {participantName}
          </div>
          <div className="mt-1 font-mono-num text-xs font-semibold text-[#3F4A5A]">
            NIM: {participantNim}
            {participantClass ? ` · Kelas / Prodi: ${participantClass}` : ""}
          </div>
        </div>

        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-[#1E293B]">
          Atas partisipasi aktif dan penyelesaian presensi penuh sebagai{" "}
          <strong className="text-[#003366]">Peserta</strong> dalam kegiatan{" "}
          <span className="font-semibold">{eventCategory}</span>:
        </p>

        <div className="mt-2.5 max-w-2xl rounded-xl border border-[#003366]/20 bg-[#F4F8FC] px-5 py-3">
          <div className="text-sm sm:text-base font-bold text-[#003366]">{eventTitle}</div>
          <div className="mt-1 text-xs text-[#3F4A5A]">
            Diselenggarakan pada <strong>{formattedEventDate}</strong> bertempat di{" "}
            <strong>{locationName}</strong>
          </div>
        </div>

        <div className="mt-5 grid w-full max-w-xl grid-cols-1 gap-3 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] p-3 text-left text-xs sm:grid-cols-3">
          <div>
            <div className="text-[#475569]">Presensi Awal (Check-In)</div>
            <div className="font-mono-num font-bold text-[#04250E]">
              {formatTimeOrDash(checkInAt)}
            </div>
          </div>
          <div>
            <div className="text-[#475569]">Presensi Akhir (Check-Out)</div>
            <div className="font-mono-num font-bold text-[#04250E]">
              {formatTimeOrDash(checkOutAt)}
            </div>
          </div>
          <div>
            <div className="text-[#475569]">Status Validasi</div>
            <div className="font-bold text-[#003366]">Terverifikasi Penuh</div>
          </div>
        </div>

        <div className="mt-7 grid w-full grid-cols-1 gap-6 sm:grid-cols-3 items-end border-t border-[#CBD5E1] pt-5 text-center">
          <div className="flex flex-col items-center">
            <div className="text-xs text-[#475569]">{resolvedSignerTitle}</div>
            <div className="my-2 inline-flex items-center rounded border border-[#003366]/25 bg-[#EBF3FC] px-2.5 py-1 text-xs font-semibold text-[#003366]">
              Ditandatangani Secara Elektronik
            </div>
            <div className="text-sm font-bold text-[#131822]">
              {resolvedSignerName}
            </div>
            {signerNip && (
              <div className="text-xs text-[#475569] font-mono-num">
                NIP. {signerNip}
              </div>
            )}
          </div>

          <div className="flex flex-col items-center">
            <div className="rounded-xl border border-[#CBD5E1] bg-white p-2">
              <QrMatrixSvg value={qrValue} size={84} />
            </div>
            <div className="mt-1.5 font-mono-num text-xs font-bold text-[#003366]">
              {verificationCode}
            </div>
            <div className="text-xs text-[#475569]">Diterbitkan: {formattedIssueDate}</div>
          </div>

          <div className="flex flex-col items-center">
            <div className="text-xs text-[#475569]">Narasumber Utama</div>
            <div className="my-2 inline-flex items-center rounded border border-[#047857]/30 bg-[#DCFAE5] px-2.5 py-1 text-xs font-semibold text-[#04250E]">
              Terverifikasi Sistem KWU
            </div>
            <div className="text-sm font-bold text-[#131822]">{speakerName}</div>
            <div className="text-xs text-[#475569]">{speakerRole}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
