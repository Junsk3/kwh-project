"use client";

import React, { useState } from "react";
import Link from "next/link";
import { BureauEvent, EventRegistration } from "@/lib/types";
import { ModalShell } from "./ui/ModalShell";
import { CertificateSheet } from "./CertificateSheet";
import {
  IconAward,
  IconExternalLink,
  IconMail,
  IconPrinter,
} from "./ui/Icons";

interface CertificateModalProps {
  registration: EventRegistration | null;
  event: BureauEvent;
  onClose: () => void;
}

export function CertificateModal({ registration, event, onClose }: CertificateModalProps) {
  const [sendingEmail, setSendingEmail] = useState(false);
  const [emailStatus, setEmailStatus] = useState<{
    tone: "positive" | "warning";
    text: string;
  } | null>(null);

  if (!registration || !registration.certificate) return null;

  const cert = registration.certificate;
  const verifyPath = `/verify/${encodeURIComponent(cert.verificationCode)}`;

  const handleResendCertificateEmail = async () => {
    setSendingEmail(true);
    setEmailStatus(null);
    try {
      const res = await fetch("/api/send-certificate", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          registrationId: registration.id,
          verificationCode: cert.verificationCode,
          ticketPublicCode: registration.ticketPublicCode,
        }),
      });
      const data = await res.json().catch(() => ({}));
      const isOk = res.ok && (data.ok ?? data.success ?? false);
      if (!isOk) {
        setEmailStatus({
          tone: "warning",
          text:
            data.message ||
            data.error ||
            "Sertifikat sudah aktif di portal, namun pengiriman salinan email belum berhasil.",
        });
      } else if (data.simulated) {
        setEmailStatus({
          tone: "warning",
          text:
            data.message ||
            "Sertifikat aktif di portal (pengiriman email belum diaktifkan pada server ini).",
        });
      } else {
        setEmailStatus({
          tone: "positive",
          text:
            data.message ||
            `Salinan E-Sertifikat terkirim ke ${registration.participantEmail}.`,
        });
      }
    } catch {
      setEmailStatus({
        tone: "warning",
        text: "Koneksi terputus saat mengirim ulang email sertifikat.",
      });
    } finally {
      setSendingEmail(false);
    }
  };

  return (
    <ModalShell
      onClose={onClose}
      maxWidthClass="max-w-4xl"
      overlayClassName="cert-modal-overlay"
      titleId="cert-modal-title"
      badge={
        <span className="pill pill-positive">
          <IconAward size={13} /> E-Sertifikat Terverifikasi
        </span>
      }
      title="Pratinjau & Cetak E-Sertifikat Resmi"
      subtitle="Gunakan tombol Cetak / Simpan PDF (A4) untuk mengunduh lembar sertifikat resmi."
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Link href={verifyPath} target="_blank" className="btn-glass text-xs">
              <IconExternalLink size={15} />
              <span>Halaman Verifikasi Publik</span>
            </Link>
            <button
              type="button"
              onClick={handleResendCertificateEmail}
              disabled={sendingEmail}
              className="btn-glass text-xs"
            >
              <IconMail size={15} />
              <span>{sendingEmail ? "Mengirim Email..." : "Kirim ke Email Peserta"}</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="btn-primary text-xs"
          >
            <IconPrinter size={15} />
            <span>Cetak / Simpan PDF (A4)</span>
          </button>
        </div>
      }
    >
      {emailStatus && (
        <div
          role="status"
          className={`no-print mb-4 rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
            emailStatus.tone === "positive"
              ? "bg-[#DCFAE5] text-[#04250E] border-[#6EE7B7]"
              : "bg-[#FFFBEB] text-[#92400E] border-[#FCD34D]"
          }`}
        >
          {emailStatus.text}
        </div>
      )}

      <CertificateSheet
        certNumber={cert.certificateNumber}
        verificationCode={cert.verificationCode}
        participantName={registration.participantName}
        participantNim={registration.participantNim}
        participantClass={registration.participantClass}
        eventTitle={event.title}
        eventCategory={event.category}
        eventDate={event.eventDate}
        locationName={event.locationName}
        speakerName={event.speakerName}
        speakerRole={event.speakerRole}
        signerName={cert.signerNameSnapshot}
        signerNip={cert.signerNipSnapshot}
        signerTitle={cert.signerTitleSnapshot}
        checkInAt={registration.checkInAt}
        checkOutAt={registration.checkOutAt}
        issuedAt={cert.issuedAt}
      />
    </ModalShell>
  );
}
