"use client";

import React, { use, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BureauEvent, StudyProgram } from "@/lib/types";
import { apiFetchJson, registerPublicParticipant } from "@/lib/db-service";
import { formatIndonesianDate } from "@/lib/ui-labels";
import { PublicLayout } from "@/components/layouts/PublicLayout";
import {
  IconArrowLeft,
  IconCalendar,
  IconCheckCircle,
  IconClock,
  IconExternalLink,
  IconMapPin,
  IconUser,
} from "@/components/ui/Icons";

export default function EventDetailAndRegisterPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  const router = useRouter();

  const [event, setEvent] = useState<BureauEvent | null>(null);
  const [studyPrograms, setStudyPrograms] = useState<StudyProgram[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFoundMsg, setNotFoundMsg] = useState<string | null>(null);

  const [nim, setNim] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phoneWa, setPhoneWa] = useState("");
  const [studyProgramId, setStudyProgramId] = useState("");
  const [studyProgramName, setStudyProgramName] = useState("");
  const [classRoom, setClassRoom] = useState("");
  const [fastTrackCode, setFastTrackCode] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [registeredTicket, setRegisteredTicket] = useState<{
    code: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      const [evRes, spRes] = await Promise.all([
        apiFetchJson<{ ok: boolean; event: BureauEvent }>(
          `/api/public/events/${encodeURIComponent(slug)}`
        ),
        apiFetchJson<{ ok: boolean; items: StudyProgram[] }>(
          "/api/public/study-programs"
        ),
      ]);
      if (!active) return;
      if (!evRes.ok || !evRes.data?.event) {
        setNotFoundMsg(evRes.message || "Kegiatan tidak ditemukan.");
      } else {
        setEvent(evRes.data.event);
      }
      if (spRes.ok && spRes.data?.items) {
        setStudyPrograms(spRes.data.items);
      }
      setLoading(false);
    }
    load();
    return () => {
      active = false;
    };
  }, [slug]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event) return;
    setFormError(null);

    const combinedClass = [studyProgramName.trim(), classRoom.trim()]
      .filter(Boolean)
      .join(" - ");

    if (!nim.trim() || !fullName.trim() || !email.trim()) {
      setFormError("NIM, nama lengkap, dan alamat email aktif wajib diisi.");
      return;
    }

    setSubmitting(true);
    const res = await registerPublicParticipant({
      eventSlug: event.slug,
      nim: nim.trim(),
      fullName: fullName.trim(),
      email: email.trim(),
      phoneWa: phoneWa.trim() || undefined,
      studyProgramId: studyProgramId || undefined,
      classLabel: combinedClass || undefined,
      fastTrackCode: fastTrackCode.trim() || undefined,
    });
    setSubmitting(false);

    if (!res.ok || !res.data?.registration?.ticketPublicCode) {
      setFormError(res.message || "Pendaftaran gagal diproses. Silakan coba lagi.");
      return;
    }

    const ticketCode = res.data.registration.ticketPublicCode;
    const rawToken = res.data.registration.ticketRawToken;

    if (rawToken && typeof window !== "undefined") {
      try {
        sessionStorage.setItem(`kwu_ticket_raw_${ticketCode}`, rawToken);
      } catch {
        // Non-critical client cache
      }
    }

    // Trigger asynchronous email notification only for newly issued registrations
    if (!res.data.alreadyRegistered) {
      fetch("/api/send-ticket", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticketPublicCode: ticketCode,
          ticketRawToken: rawToken,
        }),
      }).catch(() => {});
    }

    setRegisteredTicket({
      code: ticketCode,
      message: res.data.message || "Pendaftaran berhasil dicatat.",
    });

    router.push(`/tiket/${encodeURIComponent(ticketCode)}`);
  };

  if (loading) {
    return (
      <PublicLayout>
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="surface-solid flex items-center gap-3 p-6 text-sm font-semibold text-[#003366]">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#003366] border-t-transparent" />
            Memuat informasi kegiatan...
          </div>
        </div>
      </PublicLayout>
    );
  }

  if (!event) {
    return (
      <PublicLayout>
        <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="surface-solid p-8 text-center space-y-4">
            <h1 className="text-xl font-extrabold text-[#131822]">
              Kegiatan Tidak Ditemukan
            </h1>
            <p className="text-sm text-[#475569]">
              {notFoundMsg || "Tautan kegiatan yang Anda buka sudah tidak tersedia."}
            </p>
            <Link href="/acara" className="btn-primary">
              <IconArrowLeft size={16} />
              <span>Kembali ke Katalog Acara</span>
            </Link>
          </div>
        </div>
      </PublicLayout>
    );
  }

  const registered = event.registeredCount ?? 0;
  const remaining = event.remainingQuota ?? Math.max(0, event.quota - registered);
  const isClosed = event.isRegistrationOpen === false || remaining <= 0;

  return (
    <PublicLayout>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        <div>
          <Link
            href="/acara"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#003366] hover:underline"
          >
            <IconArrowLeft size={16} />
            <span>Kembali ke Katalog Acara</span>
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
          {/* Left: Event Info */}
          <div className="lg:col-span-7 space-y-6">
            <section className="surface-solid p-6 sm:p-8 space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="pill pill-brand">{event.category || "Seminar"}</span>
                <span className="pill pill-neutral">{event.format || "Offline"}</span>
                <span className="pill pill-positive">Gratis</span>
                {isClosed && (
                  <span className="pill pill-negative">Pendaftaran Ditutup</span>
                )}
              </div>

              <h1 className="text-2xl font-extrabold tracking-tight text-[#131822] sm:text-3xl">
                {event.title}
              </h1>

              <p className="text-sm leading-relaxed text-[#3F4A5A] whitespace-pre-line">
                {event.description ||
                  "Kegiatan resmi pengembangan kewirausahaan mahasiswa Universitas Mercu Buana."}
              </p>

              <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 sm:grid-cols-2">
                <div className="flex items-start gap-3">
                  <IconCalendar size={18} className="mt-0.5 shrink-0 text-[#0056A3]" />
                  <div>
                    <div className="text-xs font-semibold text-[#64748B]">Tanggal Pelaksanaan</div>
                    <div className="text-sm font-bold text-[#131822]">
                      {formatIndonesianDate(event.eventDate)}
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <IconClock size={18} className="mt-0.5 shrink-0 text-[#0056A3]" />
                  <div>
                    <div className="text-xs font-semibold text-[#64748B]">Waktu</div>
                    <div className="font-mono-num text-sm font-bold text-[#131822]">
                      {event.startTime} - {event.endTime} WIB
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <IconMapPin size={18} className="mt-0.5 shrink-0 text-[#0056A3]" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#64748B]">Lokasi</div>
                    <div className="text-sm font-bold text-[#131822]">
                      {event.locationName}
                    </div>
                    {event.mapsUrl && (
                      <a
                        href={event.mapsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#0056A3] hover:underline"
                      >
                        <span>Buka Peta Lokasi</span>
                        <IconExternalLink size={12} />
                      </a>
                    )}
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <IconUser size={18} className="mt-0.5 shrink-0 text-[#0056A3]" />
                  <div>
                    <div className="text-xs font-semibold text-[#64748B]">Narasumber</div>
                    <div className="text-sm font-bold text-[#131822]">
                      {event.speakerName}
                    </div>
                    {event.speakerRole && (
                      <div className="text-xs text-[#475569]">{event.speakerRole}</div>
                    )}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[#CBD5E1] bg-white p-4">
                <div className="flex items-center justify-between text-xs font-semibold text-[#475569]">
                  <span>Ketersediaan Kursi</span>
                  <span className="font-mono-num text-[#003366]">
                    {registered} terdaftar · {remaining} dari {event.quota} kursi tersisa
                  </span>
                </div>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                  <div
                    className={`h-full rounded-full ${
                      isClosed ? "bg-[#B91C1C]" : "bg-[#0056A3]"
                    }`}
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round((registered / Math.max(1, event.quota)) * 100)
                      )}%`,
                    }}
                  />
                </div>
              </div>

              <div className="text-xs text-[#475569]">
                Penyelenggara:{" "}
                <strong className="text-[#131822]">
                  {event.organizerName ||
                    "Biro Pengelolaan Kewirausahaan Universitas Mercu Buana"}
                </strong>
              </div>
            </section>
          </div>

          {/* Right: Registration Form */}
          <div className="lg:col-span-5">
            <section className="surface-solid p-6 sm:p-7">
              <h2 className="text-lg font-extrabold text-[#131822]">
                Formulir Pendaftaran Peserta
              </h2>
              <p className="mt-1 text-sm text-[#475569]">
                Lengkapi data mahasiswa Anda untuk menerima E-Tiket QR resmi dan akses presensi acara.
              </p>

              {registeredTicket ? (
                <div className="mt-5 rounded-xl border border-[#6EE7B7] bg-[#DCFAE5] p-5 space-y-3 text-[#04250E]">
                  <div className="flex items-center gap-2 font-bold">
                    <IconCheckCircle size={18} />
                    <span>Pendaftaran Berhasil</span>
                  </div>
                  <p className="text-sm">{registeredTicket.message}</p>
                  <Link
                    href={`/tiket/${encodeURIComponent(registeredTicket.code)}`}
                    className="btn-primary w-full"
                  >
                    Buka E-Tiket ({registeredTicket.code})
                  </Link>
                </div>
              ) : isClosed ? (
                <div className="mt-5 rounded-xl border border-[#FCA5A5] bg-[#FFEDEA] p-5 text-sm text-[#831C1E]">
                  Mohon maaf, pendaftaran untuk kegiatan ini sedang ditutup atau kuota peserta telah terpenuhi.
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                  {formError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-[#FCA5A5] bg-[#FFEDEA] px-4 py-3 text-xs font-semibold text-[#831C1E]"
                    >
                      {formError}
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="reg-nim"
                      className="mb-1.5 block text-xs font-bold text-[#1E293B]"
                    >
                      Nomor Induk Mahasiswa (NIM) <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      id="reg-nim"
                      type="text"
                      required
                      value={nim}
                      onChange={(e) => setNim(e.target.value)}
                      placeholder="Contoh: 41522010012"
                      className="field font-mono-num"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-fullname"
                      className="mb-1.5 block text-xs font-bold text-[#1E293B]"
                    >
                      Nama Lengkap (Sesuai Sertifikat) <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      id="reg-fullname"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Masukkan nama lengkap Anda"
                      className="field"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-email"
                      className="mb-1.5 block text-xs font-bold text-[#1E293B]"
                    >
                      Alamat Email Aktif <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@student.mercubuana.ac.id"
                      className="field"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-wa"
                      className="mb-1.5 block text-xs font-bold text-[#1E293B]"
                    >
                      Nomor WhatsApp Aktif
                    </label>
                    <input
                      id="reg-wa"
                      type="tel"
                      value={phoneWa}
                      onChange={(e) => setPhoneWa(e.target.value)}
                      placeholder="08xxxxxxxxxx"
                      className="field font-mono-num"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="reg-prodi"
                        className="mb-1.5 block text-xs font-bold text-[#1E293B]"
                      >
                        Program Studi
                      </label>
                      <select
                        id="reg-prodi"
                        value={studyProgramId || studyProgramName}
                        onChange={(e) => {
                          const val = e.target.value;
                          const found = studyPrograms.find((sp) => sp.id === val);
                          if (found) {
                            setStudyProgramId(found.id);
                            setStudyProgramName(found.name);
                          } else {
                            setStudyProgramId("");
                            setStudyProgramName(val);
                          }
                        }}
                        className="field"
                      >
                        <option value="">Pilih program studi...</option>
                        {studyPrograms.map((sp) => (
                          <option key={sp.id} value={sp.id}>
                            {sp.name}
                          </option>
                        ))}
                        <option value="Umum / Lainnya">Umum / Lainnya</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="reg-class"
                        className="mb-1.5 block text-xs font-bold text-[#1E293B]"
                      >
                        Kelas / Angkatan
                      </label>
                      <input
                        id="reg-class"
                        type="text"
                        value={classRoom}
                        onChange={(e) => setClassRoom(e.target.value)}
                        placeholder="Contoh: Reguler 1"
                        className="field"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="reg-fasttrack"
                      className="mb-1.5 block text-xs font-bold text-[#1E293B]"
                    >
                      Kode Undangan Kelas (Opsional)
                    </label>
                    <input
                      id="reg-fasttrack"
                      type="text"
                      value={fastTrackCode}
                      onChange={(e) => setFastTrackCode(e.target.value)}
                      placeholder="Kosongkan jika mendaftar secara mandiri"
                      className="field font-mono-num"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn-primary w-full"
                  >
                    {submitting ? "Memproses Pendaftaran..." : "Daftar & Terbitkan E-Tiket"}
                  </button>

                  <p className="text-center text-xs text-[#64748B]">
                    Sudah mendaftar sebelumnya?{" "}
                    <Link
                      href="/tiket"
                      className="font-semibold text-[#0056A3] hover:underline"
                    >
                      Cek E-Tiket Anda di sini
                    </Link>
                  </p>
                </form>
              )}
            </section>
          </div>
        </div>
      </div>
    </PublicLayout>
  );
}
