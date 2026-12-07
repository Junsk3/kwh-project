"use client";

import React, { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BureauEvent, EventRegistration } from "@/lib/types";
import { apiFetchJson } from "@/lib/db-service";
import { getDeviceFingerprint } from "@/lib/anti-fraud";
import {
  formatIndonesianDate,
  formatTimeShort,
} from "@/lib/ui-labels";
import { PublicLayout } from "@/components/layouts/PublicLayout";
import { QrMatrixSvg } from "@/components/QrMatrixSvg";
import { CameraQrScannerModal } from "@/components/CameraQrScannerModal";
import { CertificateModal } from "@/components/CertificateModal";
import {
  IconArrowLeft,
  IconAward,
  IconCalendar,
  IconCamera,
  IconCheckCircle,
  IconClock,
  IconMail,
  IconMapPin,
} from "@/components/ui/Icons";

export default function PersonalTicketPassPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);

  const [ticket, setTicket] = useState<EventRegistration | null>(null);
  const [event, setEvent] = useState<BureauEvent | null>(null);
  const [rawTokenHint, setRawTokenHint] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [pinInput, setPinInput] = useState("");
  const [presenceBusy, setPresenceBusy] = useState(false);
  const [presenceStatus, setPresenceStatus] = useState<{
    tone: "positive" | "negative";
    text: string;
  } | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);

  const [ratingSpeaker, setRatingSpeaker] = useState(5);
  const [ratingMaterial, setRatingMaterial] = useState(5);
  const [ratingVenue, setRatingVenue] = useState(5);
  const [comment, setComment] = useState("");
  const [evalBusy, setEvalBusy] = useState(false);
  const [evalFeedback, setEvalFeedback] = useState<{
    tone: "positive" | "negative";
    text: string;
  } | null>(null);

  const [emailBusy, setEmailBusy] = useState(false);
  const [emailNotice, setEmailNotice] = useState<{
    tone: "positive" | "warning" | "negative";
    text: string;
  } | null>(null);
  const [certModalOpen, setCertModalOpen] = useState(false);

  const loadTicket = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await apiFetchJson<{
      ok: boolean;
      ticket: EventRegistration;
      event: BureauEvent | null;
    }>(`/api/public/tickets/${encodeURIComponent(code)}`);

    if (!res.ok || !res.data?.ticket) {
      setErrorMsg(res.message || "Pass tiket tidak ditemukan.");
      setTicket(null);
      setEvent(null);
    } else {
      setTicket(res.data.ticket);
      setEvent(res.data.event);
      if (typeof window !== "undefined") {
        const publicCode = res.data.ticket.ticketPublicCode || code;
        const cached = sessionStorage.getItem(`kwu_ticket_raw_${publicCode}`);
        if (cached) setRawTokenHint(cached);
      }
    }
    setLoading(false);
  }, [code]);

  useEffect(() => {
    loadTicket();
  }, [loadTicket]);

  const activePhase: "IN" | "OUT" | null = ticket
    ? !ticket.checkInAt
      ? "IN"
      : !ticket.checkOutAt
      ? "OUT"
      : null
    : null;

  const submitPresence = async (codeOrPayload: string) => {
    if (!ticket || !event || !activePhase) return;
    setPresenceBusy(true);
    setPresenceStatus(null);
    const res = await apiFetchJson<{ ok: boolean; message: string }>(
      "/api/presence/verify",
      {
        method: "POST",
        body: JSON.stringify({
          nim: ticket.participantNim,
          eventId: event.id,
          eventSlug: event.slug,
          registrationId: ticket.id,
          phase: activePhase,
          codeOrPayload: codeOrPayload.trim(),
          deviceFingerprint: getDeviceFingerprint(),
        }),
      }
    );
    setPresenceBusy(false);

    if (!res.ok) {
      setPresenceStatus({
        tone: "negative",
        text: res.message || "Verifikasi presensi gagal.",
      });
      return;
    }

    setPinInput("");
    setPresenceStatus({
      tone: "positive",
      text: res.message || "Presensi berhasil dicatat.",
    });
    await loadTicket();
  };

  const handleEvaluate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticket) return;
    setEvalFeedback(null);

    if (comment.trim().length < 5) {
      setEvalFeedback({
        tone: "negative",
        text: "Tuliskan masukan atau intisari kegiatan minimal 5 karakter.",
      });
      return;
    }

    setEvalBusy(true);
    const res = await apiFetchJson<{ ok: boolean; message: string }>(
      "/api/public/evaluate",
      {
        method: "POST",
        body: JSON.stringify({
          ticketPublicCode: ticket.ticketPublicCode || code,
          registrationId: ticket.id,
          nim: ticket.participantNim,
          ratingSpeaker,
          ratingMaterial,
          ratingVenue,
          comment: comment.trim(),
        }),
      }
    );
    setEvalBusy(false);

    if (!res.ok) {
      setEvalFeedback({
        tone: "negative",
        text: res.message || "Gagal menyimpan evaluasi dan menerbitkan sertifikat.",
      });
      return;
    }

    setEvalFeedback({
      tone: "positive",
      text: res.message || "Evaluasi tersimpan dan E-Sertifikat berhasil diterbitkan.",
    });
    await loadTicket();
  };

  const handleResendTicket = async () => {
    if (!ticket) return;
    setEmailBusy(true);
    setEmailNotice(null);
    const res = await apiFetchJson<{
      ok?: boolean;
      success?: boolean;
      simulated?: boolean;
      message?: string;
    }>("/api/send-ticket", {
      method: "POST",
      body: JSON.stringify({
        ticketPublicCode: ticket.ticketPublicCode || code,
        ticketRawToken: rawTokenHint || undefined,
      }),
    });
    setEmailBusy(false);
    if (res.ok) {
      if (res.data?.simulated) {
        setEmailNotice({
          tone: "warning",
          text:
            res.data.message ||
            "Mode simulasi aktif: email tidak dikirim. Gunakan kode QR pada halaman ini langsung di lokasi acara.",
        });
      } else {
        setEmailNotice({
          tone: "positive",
          text:
            res.data?.message ||
            `Salinan E-Tiket berhasil dikirim ke ${ticket.participantEmail}.`,
        });
      }
    } else {
      setEmailNotice({
        tone: "negative",
        text:
          res.message ||
          "Pengiriman ulang email tiket belum dapat diproses saat ini.",
      });
    }
  };

  if (loading) {
    return (
      <PublicLayout>
        <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
          <div className="surface-solid flex items-center gap-3 p-6 text-sm font-semibold text-[#003366]">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#003366] border-t-transparent" />
            Memuat pass E-Tiket Anda...
          </div>
        </div>
      </PublicLayout>
    );
  }

  if (!ticket || !event) {
    return (
      <PublicLayout>
        <div className="mx-auto max-w-xl px-4 py-12 sm:px-6">
          <div className="surface-solid p-8 text-center space-y-4">
            <h1 className="text-xl font-extrabold text-[#131822]">
              Pass Tiket Tidak Ditemukan
            </h1>
            <p className="text-sm text-[#475569]">
              {errorMsg || "Periksa kembali kode tiket yang Anda masukkan."}
            </p>
            <Link href="/tiket" className="btn-primary">
              <IconArrowLeft size={16} />
              <span>Cari Tiket Lagi</span>
            </Link>
          </div>
        </div>
      </PublicLayout>
    );
  }

  const qrPayload = rawTokenHint || ticket.ticketPublicCode || ticket.id;
  const steps = [
    { label: "Terdaftar", done: true },
    { label: "Check-In", done: Boolean(ticket.checkInAt) },
    { label: "Check-Out", done: Boolean(ticket.checkOutAt) },
    { label: "E-Sertifikat", done: Boolean(ticket.certificate) },
  ];

  return (
    <PublicLayout>
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 no-print">
          <Link
            href="/acara"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#003366] hover:underline"
          >
            <IconArrowLeft size={16} />
            <span>Katalog Acara</span>
          </Link>
          <span className="pill pill-brand font-mono-num">
            {ticket.ticketPublicCode || code}
          </span>
        </div>

        {/* 4-Step Progress Stepper */}
        <section
          aria-label="Tahapan kehadiran peserta"
          className="surface-solid p-5"
        >
          <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {steps.map((step, index) => (
              <li
                key={step.label}
                className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-xs font-bold ${
                  step.done
                    ? "border-[#6EE7B7] bg-[#DCFAE5] text-[#04250E]"
                    : "border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]"
                }`}
              >
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono-num text-xs ${
                    step.done
                      ? "bg-[#047857] text-white"
                      : "bg-[#E2E8F0] text-[#475569]"
                  }`}
                >
                  {step.done ? "✓" : index + 1}
                </span>
                <span>{step.label}</span>
              </li>
            ))}
          </ol>
        </section>

        {/* Solid High-Contrast QR Ticket Card */}
        <section className="surface-solid overflow-hidden">
          <div className="bg-gradient-to-r from-[#003366] to-[#0056A3] px-6 py-5 text-white">
            <div className="text-xs font-semibold text-white/80">
              E-Tiket Resmi Peserta
            </div>
            <h1 className="mt-1 text-xl font-extrabold sm:text-2xl">
              {event.title}
            </h1>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-white/90">
              <span className="inline-flex items-center gap-1.5">
                <IconCalendar size={14} />
                {formatIndonesianDate(event.eventDate)}
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono-num">
                <IconClock size={14} />
                {event.startTime} - {event.endTime} WIB
              </span>
              <span className="inline-flex items-center gap-1.5">
                <IconMapPin size={14} />
                {event.locationName}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 p-6 md:grid-cols-12 items-center">
            <div className="md:col-span-5 flex flex-col items-center justify-center rounded-2xl border border-[#CBD5E1] bg-white p-5">
              <QrMatrixSvg value={qrPayload} size={190} />
              <div className="mt-3 font-mono-num text-sm font-extrabold tracking-wide text-[#003366]">
                {ticket.ticketPublicCode}
              </div>
              <p className="mt-1 text-center text-xs text-[#64748B]">
                Tunjukkan kode QR ini kepada petugas gerbang saat registrasi ulang.
              </p>
            </div>

            <div className="md:col-span-7 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <div className="text-xs text-[#64748B]">Nama Peserta</div>
                  <div className="mt-0.5 text-sm font-bold text-[#131822]">
                    {ticket.participantName}
                  </div>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <div className="text-xs text-[#64748B]">NIM</div>
                  <div className="mt-0.5 font-mono-num text-sm font-bold text-[#131822]">
                    {ticket.participantNim}
                  </div>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <div className="text-xs text-[#64748B]">Presensi Masuk (Check-In)</div>
                  <div className="mt-0.5 font-mono-num text-sm font-bold text-[#04250E]">
                    {ticket.checkInAt ? formatTimeShort(ticket.checkInAt) : "Belum tercatat"}
                  </div>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                  <div className="text-xs text-[#64748B]">Presensi Keluar (Check-Out)</div>
                  <div className="mt-0.5 font-mono-num text-sm font-bold text-[#04250E]">
                    {ticket.checkOutAt ? formatTimeShort(ticket.checkOutAt) : "Belum tercatat"}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleResendTicket}
                  disabled={emailBusy}
                  className="btn-glass text-xs"
                >
                  <IconMail size={15} />
                  <span>{emailBusy ? "Mengirim..." : "Kirim Salinan ke Email"}</span>
                </button>
                {ticket.certificate && (
                  <button
                    type="button"
                    onClick={() => setCertModalOpen(true)}
                    className="btn-primary text-xs"
                  >
                    <IconAward size={15} />
                    <span>Lihat & Cetak E-Sertifikat</span>
                  </button>
                )}
              </div>

              {emailNotice && (
                <p
                  role="status"
                  className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold ${
                    emailNotice.tone === "positive"
                      ? "border-[#6EE7B7] bg-[#DCFAE5] text-[#04250E]"
                      : emailNotice.tone === "warning"
                      ? "border-[#FCD34D] bg-[#FEF3C7] text-[#92400E]"
                      : "border-[#FCA5A5] bg-[#FFEDEA] text-[#831C1E]"
                  }`}
                >
                  {emailNotice.text}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Self Attendance Verification or Gatekeeper Notice */}
        {activePhase &&
          ((activePhase === "IN" ? event.checkinMode : event.checkoutMode) ===
          "GATEKEEPER" ? (
            <section className="surface-solid p-6 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-extrabold text-[#131822]">
                  {activePhase === "IN"
                    ? "Presensi Masuk Melalui Petugas Gerbang"
                    : "Presensi Keluar Melalui Petugas Gerbang"}
                </h2>
                <span className="pill pill-brand">Pemindaian Panitia</span>
              </div>
              <p className="text-sm text-[#475569]">
                Tahap {activePhase === "IN" ? "Check-In" : "Check-Out"} pada kegiatan ini menggunakan pemindaian langsung oleh petugas gerbang. Tunjukkan kode QR E-Tiket di atas kepada panitia di lokasi.
              </p>
            </section>
          ) : (
            <section className="surface-solid p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-extrabold text-[#131822]">
                    {activePhase === "IN"
                      ? "Presensi Masuk Mandiri (Check-In)"
                      : "Presensi Keluar Mandiri (Check-Out)"}
                  </h2>
                  <p className="text-sm text-[#475569]">
                    Pindai kode QR pada layar proyektor ruangan atau masukkan 6 digit PIN dinamis yang sedang tampil.
                  </p>
                </div>
                <span
                  className={`pill ${
                    (activePhase === "IN" ? event.isCheckinOpen : event.isCheckoutOpen)
                      ? "pill-positive"
                      : "pill-warning"
                  }`}
                >
                  {(activePhase === "IN" ? event.isCheckinOpen : event.isCheckoutOpen)
                    ? "Gerbang Dibuka"
                    : "Menunggu Gerbang Dibuka"}
                </span>
              </div>

              {presenceStatus && (
                <div
                  role="status"
                  className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
                    presenceStatus.tone === "positive"
                      ? "border-[#6EE7B7] bg-[#DCFAE5] text-[#04250E]"
                      : "border-[#FCA5A5] bg-[#FFEDEA] text-[#831C1E]"
                  }`}
                >
                  {presenceStatus.text}
                </div>
              )}

              <div className="flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setCameraOpen(true)}
                  className="btn-glass shrink-0"
                >
                  <IconCamera size={16} />
                  <span>Pindai QR Proyektor</span>
                </button>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (pinInput.trim()) submitPresence(pinInput);
                  }}
                  className="flex flex-1 gap-2"
                >
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={pinInput}
                    onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ""))}
                    placeholder="Masukkan 6 digit PIN layar"
                    aria-label="Kode PIN 6 digit proyektor"
                    className="field font-mono-num tracking-widest flex-1"
                  />
                  <button
                    type="submit"
                    disabled={presenceBusy || pinInput.length < 6}
                    className="btn-primary shrink-0"
                  >
                    {presenceBusy ? "Memverifikasi..." : "Konfirmasi"}
                  </button>
                </form>
              </div>
            </section>
          ))}

        {/* Evaluation & Certificate Issuance (Only after Check-In + Check-Out complete) */}
        {ticket.checkInAt && ticket.checkOutAt && !ticket.certificate && (
          <section className="surface-solid p-6 space-y-5">
            <div>
              <span className="pill pill-positive">Presensi Lengkap</span>
              <h2 className="mt-2 text-lg font-extrabold text-[#131822]">
                Isi Evaluasi untuk Menerbitkan E-Sertifikat
              </h2>
              <p className="mt-1 text-sm text-[#475569]">
                Berikan penilaian objektif Anda terhadap pelaksanaan kegiatan ini. Setelah terkirim, E-Sertifikat resmi langsung diterbitkan.
              </p>
            </div>

            {evalFeedback && (
              <div
                role="status"
                className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
                  evalFeedback.tone === "positive"
                    ? "border-[#6EE7B7] bg-[#DCFAE5] text-[#04250E]"
                    : "border-[#FCA5A5] bg-[#FFEDEA] text-[#831C1E]"
                }`}
              >
                {evalFeedback.text}
              </div>
            )}

            <form onSubmit={handleEvaluate} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                {[
                  {
                    label: "Kualitas Narasumber",
                    val: ratingSpeaker,
                    set: setRatingSpeaker,
                  },
                  {
                    label: "Relevansi Materi",
                    val: ratingMaterial,
                    set: setRatingMaterial,
                  },
                  {
                    label: "Fasilitas & Penyelenggaraan",
                    val: ratingVenue,
                    set: setRatingVenue,
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                  >
                    <div className="text-xs font-bold text-[#1E293B]">
                      {item.label}
                    </div>
                    <div className="mt-2 flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => item.set(star)}
                          aria-label={`Nilai ${star} dari 5 untuk ${item.label}`}
                          aria-pressed={item.val === star}
                          className={`flex h-10 w-10 items-center justify-center rounded-lg border font-mono-num text-sm font-bold ${
                            star <= item.val
                              ? "border-[#003366] bg-[#003366] text-white"
                              : "border-[#CBD5E1] bg-white text-[#64748B]"
                          }`}
                        >
                          {star}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <label
                  htmlFor="eval-comment"
                  className="mb-1.5 block text-xs font-bold text-[#1E293B]"
                >
                  Intisari Materi & Masukan Kegiatan <span className="text-[#B91C1C]">*</span>
                </label>
                <textarea
                  id="eval-comment"
                  required
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Tuliskan hal paling bermanfaat yang Anda pelajari serta saran untuk kegiatan berikutnya..."
                  className="field"
                />
              </div>

              <button
                type="submit"
                disabled={evalBusy}
                className="btn-primary w-full sm:w-auto"
              >
                <IconCheckCircle size={16} />
                <span>
                  {evalBusy ? "Menerbitkan Sertifikat..." : "Kirim Evaluasi & Terbitkan E-Sertifikat"}
                </span>
              </button>
            </form>
          </section>
        )}

        {/* Certificate Ready Card */}
        {ticket.certificate && (
          <section className="surface-solid border-[#6EE7B7] bg-[#F0FDF4] p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#047857]">
                <IconAward size={16} />
                <span>E-Sertifikat Resmi Telah Terbit</span>
              </div>
              <div className="mt-1 font-mono-num text-base font-extrabold text-[#131822]">
                {ticket.certificate.certificateNumber}
              </div>
              <div className="text-xs text-[#475569]">
                Kode Verifikasi:{" "}
                <strong className="font-mono-num text-[#003366]">
                  {ticket.certificate.verificationCode}
                </strong>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setCertModalOpen(true)}
                className="btn-primary"
              >
                Buka & Cetak Sertifikat
              </button>
              <Link
                href={`/verify/${encodeURIComponent(ticket.certificate.verificationCode)}`}
                className="btn-glass"
              >
                Halaman Verifikasi
              </Link>
            </div>
          </section>
        )}
      </div>

      <CameraQrScannerModal
        isOpen={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onScanSuccess={(scanned) => submitPresence(scanned)}
        title="Pindai QR Layar Proyektor"
        subtitle="Arahkan kamera ke kode QR dinamis yang ditampilkan panitia di layar ruangan."
      />

      {certModalOpen && (
        <CertificateModal
          registration={ticket}
          event={event}
          onClose={() => setCertModalOpen(false)}
        />
      )}
    </PublicLayout>
  );
}
