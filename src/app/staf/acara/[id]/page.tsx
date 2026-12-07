"use client";

import React, { use, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  BureauEvent,
  CommitteeDuty,
  EventCommittee,
  EventRegistration,
  InternProfile,
  PaginatedResponse,
} from "@/lib/types";
import { apiFetchJson } from "@/lib/db-service";
import {
  formatCommitteeDuty,
  formatIndonesianDate,
  formatRegSource,
  formatTimeShort,
} from "@/lib/ui-labels";
import { LiquidSwitch } from "@/components/ui/LiquidSwitch";
import { EventManagerModal, SignerOption } from "@/components/EventManagerModal";
import { AiEventAssistantModal } from "@/components/AiEventAssistantModal";
import { CertificateModal } from "@/components/CertificateModal";
import {
  IconArrowLeft,
  IconAward,
  IconEdit,
  IconMail,
  IconPlus,
  IconQr,
  IconSearch,
  IconSparkles,
  IconTrash,
  IconUpload,
  IconUsers,
} from "@/components/ui/Icons";

interface ParsedCsvRow {
  nim: string;
  fullName: string;
  email: string;
  classLabel: string;
  phoneWa: string;
}

function parseDelimitedLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCsvRows(raw: string): ParsedCsvRow[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const rows: ParsedCsvRow[] = [];
  for (const line of lines) {
    const delimiter = line.includes("\t")
      ? "\t"
      : line.includes(";") && !line.includes(",")
      ? ";"
      : ",";
    const cols = parseDelimitedLine(line, delimiter);
    const nim = (cols[0] || "").trim();
    const fullName = (cols[1] || "").trim();
    const email = (cols[2] || "").trim();
    const classLabel = (cols[3] || "Impor Kelas").trim() || "Impor Kelas";
    const phoneWa = (cols[4] || "").trim();

    if (!nim || !fullName || nim.toLowerCase() === "nim") continue;
    rows.push({ nim, fullName, email, classLabel, phoneWa });
  }
  return rows;
}

export default function StaffEventDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);

  const [event, setEvent] = useState<BureauEvent | null>(null);
  const [signers, setSigners] = useState<SignerOption[]>([]);
  const [interns, setInterns] = useState<InternProfile[]>([]);
  const [committees, setCommittees] = useState<EventCommittee[]>([]);
  const [committeeInternId, setCommitteeInternId] = useState("");
  const [committeeDuty, setCommitteeDuty] = useState<CommitteeDuty>("GATE_SCANNER");
  const [committeeShiftNote, setCommitteeShiftNote] = useState("");
  const [committeeBusy, setCommitteeBusy] = useState(false);

  const [registrations, setRegistrations] = useState<EventRegistration[]>([]);
  const [totalRegs, setTotalRegs] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [searchInput, setSearchInput] = useState("");
  const [activeQuery, setActiveQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState("ALL");

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingRegs, setLoadingRegs] = useState(true);
  const [gateBusy, setGateBusy] = useState(false);
  const [sendingCertId, setSendingCertId] = useState<string | null>(null);

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [certPreviewReg, setCertPreviewReg] = useState<EventRegistration | null>(null);

  const [csvText, setCsvText] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const csvFileInputRef = useRef<HTMLInputElement | null>(null);

  const [banner, setBanner] = useState<{
    tone: "positive" | "warning" | "negative";
    text: string;
  } | null>(null);

  const parsedCsvPreview = useMemo(() => parseCsvRows(csvText), [csvText]);

  const loadCommittees = useCallback(async () => {
    const res = await apiFetchJson<{ ok: boolean; items?: EventCommittee[] }>(
      `/api/staf/events/${encodeURIComponent(id)}/committees`
    );
    if (res.ok && res.data?.items) {
      setCommittees(res.data.items);
    }
  }, [id]);

  const loadEvent = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const [evRes, dirRes, commRes] = await Promise.all([
      apiFetchJson<{ ok: boolean; event: BureauEvent }>(
        `/api/staf/events/${encodeURIComponent(id)}`
      ),
      apiFetchJson<{
        ok: boolean;
        signers: SignerOption[];
        interns?: InternProfile[];
      }>("/api/staf/directory"),
      apiFetchJson<{ ok: boolean; items?: EventCommittee[] }>(
        `/api/staf/events/${encodeURIComponent(id)}/committees`
      ),
    ]);

    if (evRes.ok && evRes.data?.event) {
      setEvent(evRes.data.event);
    } else {
      setEvent(null);
      setLoadError(evRes.message || "Gagal memuat detail kegiatan.");
    }

    if (dirRes.ok && dirRes.data) {
      setSigners(dirRes.data.signers || []);
      const internList = dirRes.data.interns || [];
      setInterns(internList);
      setCommitteeInternId((curr) => curr || internList[0]?.id || "");
    }

    if (commRes.ok && commRes.data?.items) {
      setCommittees(commRes.data.items);
    }

    setLoading(false);
  }, [id]);

  const loadRegistrations = useCallback(async () => {
    setLoadingRegs(true);
    const qs = new URLSearchParams({ page: String(page), limit: "25" });
    if (activeQuery) qs.set("q", activeQuery);
    if (sourceFilter !== "ALL") qs.set("regSource", sourceFilter);
    const res = await apiFetchJson<{
      ok: boolean;
      data: PaginatedResponse<EventRegistration>;
    }>(`/api/staf/events/${encodeURIComponent(id)}/registrations?${qs.toString()}`);

    if (res.ok && res.data?.data) {
      setRegistrations(res.data.data.items);
      setTotalRegs(res.data.data.total);
      setTotalPages(res.data.data.totalPages);
    } else {
      setBanner({
        tone: "negative",
        text: res.message || "Gagal memuat daftar peserta kegiatan.",
      });
    }
    setLoadingRegs(false);
  }, [id, page, activeQuery, sourceFilter]);

  useEffect(() => {
    loadEvent();
  }, [loadEvent]);

  useEffect(() => {
    loadRegistrations();
  }, [loadRegistrations]);

  const handleToggleGate = async (
    field: "isRegistrationOpen" | "isCheckinOpen" | "isCheckoutOpen",
    nextVal: boolean
  ) => {
    if (!event) return;
    setGateBusy(true);
    setBanner(null);
    const res = await apiFetchJson<{ ok: boolean; event?: BureauEvent; message?: string }>(
      `/api/staf/events/${encodeURIComponent(event.id)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ [field]: nextVal }),
      }
    );
    setGateBusy(false);
    if (res.ok && res.data?.event) {
      setEvent(res.data.event);
    } else {
      setBanner({ tone: "negative", text: res.message || "Gagal memperbarui gerbang." });
    }
  };

  const handleAssignCommittee = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event || !committeeInternId) return;
    setCommitteeBusy(true);
    setBanner(null);
    const res = await apiFetchJson<{ ok: boolean; message?: string }>(
      `/api/staf/events/${encodeURIComponent(event.id)}/committees`,
      {
        method: "POST",
        body: JSON.stringify({
          internId: committeeInternId,
          dutyRole: committeeDuty,
          shiftNote: committeeShiftNote.trim() || undefined,
        }),
      }
    );
    setCommitteeBusy(false);

    if (!res.ok) {
      setBanner({
        tone: "negative",
        text: res.message || "Gagal menyimpan penugasan panitia magang.",
      });
      return;
    }

    setCommitteeShiftNote("");
    setBanner({
      tone: "positive",
      text: res.message || "Penugasan panitia magang berhasil disimpan.",
    });
    await loadCommittees();
  };

  const handleRemoveCommittee = async (internId: string, internName?: string) => {
    if (!event) return;
    setCommitteeBusy(true);
    setBanner(null);
    const res = await apiFetchJson<{ ok: boolean; message?: string }>(
      `/api/staf/events/${encodeURIComponent(event.id)}/committees?internId=${encodeURIComponent(
        internId
      )}`,
      { method: "DELETE" }
    );
    setCommitteeBusy(false);

    if (!res.ok) {
      setBanner({
        tone: "negative",
        text: res.message || "Gagal menghapus penugasan panitia.",
      });
      return;
    }

    setBanner({
      tone: "positive",
      text: `Penugasan ${internName || "panitia magang"} berhasil dihapus.`,
    });
    await loadCommittees();
  };

  const handleCsvFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      setCsvText(content);
      setBanner({
        tone: "positive",
        text: `Berkas "${file.name}" dimuat. Periksa jumlah baris lalu klik Mulai Impor Peserta.`,
      });
    } catch {
      setBanner({
        tone: "negative",
        text: "Gagal membaca berkas CSV yang dipilih.",
      });
    } finally {
      if (csvFileInputRef.current) csvFileInputRef.current.value = "";
    }
  };

  const handleBulkImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event) return;
    const rows = parsedCsvPreview;

    if (rows.length === 0) {
      setBanner({
        tone: "negative",
        text: "Format tidak valid. Masukkan minimal 1 baris dengan format: NIM, Nama Lengkap, Email, Kelas, WhatsApp (opsional).",
      });
      return;
    }

    setImporting(true);
    setBanner(null);
    const res = await apiFetchJson<{ ok: boolean; message: string }>(
      `/api/staf/events/${encodeURIComponent(event.id)}/bulk-import`,
      {
        method: "POST",
        body: JSON.stringify({ rows }),
      }
    );
    setImporting(false);

    if (!res.ok) {
      setBanner({ tone: "negative", text: res.message || "Impor peserta gagal." });
      return;
    }

    setCsvText("");
    setImportOpen(false);
    setBanner({ tone: "positive", text: res.message || "Impor peserta selesai." });
    await Promise.all([loadEvent(), loadRegistrations()]);
  };

  const handleResendTicket = async (reg: EventRegistration) => {
    setBanner(null);
    const res = await apiFetchJson<{
      ok?: boolean;
      success?: boolean;
      simulated?: boolean;
      message?: string;
    }>("/api/send-ticket", {
      method: "POST",
      body: JSON.stringify({
        registrationId: reg.id,
        ticketPublicCode: reg.ticketPublicCode,
      }),
    });
    if (res.ok) {
      if (res.data?.simulated) {
        setBanner({
          tone: "warning",
          text:
            res.data.message ||
            `Mode simulasi aktif: email E-Tiket untuk ${reg.participantName} tidak dikirim karena layanan email belum dikonfigurasi.`,
        });
      } else {
        setBanner({
          tone: "positive",
          text:
            res.data?.message ||
            `Salinan E-Tiket untuk ${reg.participantName} berhasil dikirim ke ${reg.participantEmail}.`,
        });
      }
    } else {
      setBanner({
        tone: "negative",
        text: res.message || "Pengiriman ulang E-Tiket gagal diproses.",
      });
    }
  };

  const handleSendCertificateEmail = async (reg: EventRegistration) => {
    if (!reg.certificate) return;
    setSendingCertId(reg.id);
    setBanner(null);
    const res = await apiFetchJson<{
      ok?: boolean;
      success?: boolean;
      simulated?: boolean;
      message?: string;
    }>("/api/send-certificate", {
      method: "POST",
      body: JSON.stringify({ registrationId: reg.id }),
    });
    setSendingCertId(null);

    if (res.ok) {
      if (res.data?.simulated) {
        setBanner({
          tone: "warning",
          text:
            res.data.message ||
            `Mode simulasi aktif: E-Sertifikat untuk ${reg.participantName} belum dikirim ke email.`,
        });
      } else {
        setBanner({
          tone: "positive",
          text:
            res.data?.message ||
            `E-Sertifikat untuk ${reg.participantName} berhasil dikirim ke ${reg.participantEmail}.`,
        });
        await loadRegistrations();
      }
    } else {
      setBanner({
        tone: "negative",
        text: res.message || "Gagal mengirim E-Sertifikat ke email peserta.",
      });
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl">
        <div className="surface-solid p-8 text-center text-sm font-semibold text-[#003366]">
          Memuat detail kegiatan...
        </div>
      </div>
    );
  }

  if (!event) {
    return (
      <div className="mx-auto max-w-3xl">
        <div className="surface-solid p-8 text-center space-y-4">
          <h1 className="text-xl font-extrabold text-[#131822]">
            Kegiatan Tidak Ditemukan
          </h1>
          {loadError && <p className="text-sm text-[#831C1E]">{loadError}</p>}
          <Link href="/staf/acara" className="btn-primary">
            Kembali ke Daftar Kegiatan
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/staf/acara"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#003366] hover:underline"
        >
          <IconArrowLeft size={16} />
          <span>Kembali ke Manajemen Acara</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/scanner?eventId=${encodeURIComponent(event.id)}`}
            className="btn-glass !text-xs"
          >
            <IconQr size={15} />
            <span>Posko & Proyektor</span>
          </Link>
          <button
            type="button"
            onClick={() => setAiModalOpen(true)}
            className="btn-glass !text-xs"
          >
            <IconSparkles size={15} />
            <span>Ringkas Evaluasi AI</span>
          </button>
          <button
            type="button"
            onClick={() => setImportOpen((p) => !p)}
            className="btn-glass !text-xs"
          >
            <IconUpload size={15} />
            <span>Impor Peserta CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setEditModalOpen(true)}
            className="btn-primary !text-xs"
          >
            <IconEdit size={15} />
            <span>Ubah Acara</span>
          </button>
        </div>
      </div>

      {/* Event Summary & Gates */}
      <section className="surface-solid p-6 space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="pill pill-brand">{event.category || "Seminar"}</span>
          <span className="pill pill-neutral">{event.format || "Offline"}</span>
          <span className="pill pill-positive">Gratis</span>
          {event.classFasttrackCode && (
            <span className="pill pill-brand font-mono-num">
              Kode Kelas: {event.classFasttrackCode}
            </span>
          )}
        </div>
        <div>
          <h1 className="text-2xl font-extrabold text-[#131822]">{event.title}</h1>
          <p className="mt-1 text-sm text-[#475569]">
            {formatIndonesianDate(event.eventDate)} · {event.startTime} - {event.endTime} WIB ·{" "}
            {event.locationName} · Kuota:{" "}
            <strong className="font-mono-num text-[#131822]">
              {event.registeredCount ?? 0} / {event.quota}
            </strong>
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[
            {
              key: "isRegistrationOpen" as const,
              title: "Pendaftaran Publik",
              val: Boolean(event.isRegistrationOpen),
            },
            {
              key: "isCheckinOpen" as const,
              title: "Gerbang Check-In",
              val: Boolean(event.isCheckinOpen),
            },
            {
              key: "isCheckoutOpen" as const,
              title: "Gerbang Check-Out",
              val: Boolean(event.isCheckoutOpen),
            },
          ].map((gate) => (
            <div
              key={gate.key}
              className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3"
            >
              <div>
                <div className="text-xs font-bold text-[#131822]">{gate.title}</div>
                <div className="text-xs text-[#64748B]">
                  {gate.val ? "Sedang Dibuka" : "Sedang Ditutup"}
                </div>
              </div>
              <LiquidSwitch
                checked={gate.val}
                disabled={gateBusy}
                onChange={(v) => handleToggleGate(gate.key, v)}
                label={gate.title}
              />
            </div>
          ))}
        </div>
      </section>

      {banner && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
            banner.tone === "positive"
              ? "border-[#6EE7B7] bg-[#DCFAE5] text-[#04250E]"
              : banner.tone === "warning"
              ? "border-[#FCD34D] bg-[#FEF3C7] text-[#92400E]"
              : "border-[#FCA5A5] bg-[#FFEDEA] text-[#831C1E]"
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* Event Committee Assignment (Tim Magang Lapangan) */}
      <section className="surface-solid p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold text-[#131822]">
              <IconUsers size={18} className="text-[#003366]" />
              <span>Panitia Lapangan (Tim Magang)</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#475569]">
              Tugaskan mahasiswa magang untuk posko gerbang, meja OTS, logistik, atau berikan hak{" "}
              <strong>Operator Layar Panggung</strong> agar dapat membuka layar QR proyektor.
            </p>
          </div>
          <span className="pill pill-neutral font-mono-num">
            {committees.length} ditugaskan
          </span>
        </div>

        <form
          onSubmit={handleAssignCommittee}
          className="grid grid-cols-1 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 lg:grid-cols-12 lg:items-end"
        >
          <div className="lg:col-span-4">
            <label
              htmlFor="comm-intern"
              className="mb-1 block text-xs font-bold text-[#1E293B]"
            >
              Mahasiswa Magang
            </label>
            <select
              id="comm-intern"
              value={committeeInternId}
              onChange={(e) => setCommitteeInternId(e.target.value)}
              disabled={interns.length === 0 || committeeBusy}
              className="field"
            >
              {interns.length === 0 && (
                <option value="">Belum ada akun mahasiswa magang aktif</option>
              )}
              {interns.map((intern) => (
                <option key={intern.id} value={intern.id}>
                  {intern.fullName} ({intern.nim})
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3">
            <label
              htmlFor="comm-duty"
              className="mb-1 block text-xs font-bold text-[#1E293B]"
            >
              Peran Tugas Lapangan
            </label>
            <select
              id="comm-duty"
              value={committeeDuty}
              onChange={(e) => setCommitteeDuty(e.target.value as CommitteeDuty)}
              disabled={committeeBusy}
              className="field"
            >
              <option value="GATE_SCANNER">Petugas Pindai Gerbang</option>
              <option value="OTS_DESK">Meja Pendaftaran OTS</option>
              <option value="PROJECTOR_OP">Operator Layar Panggung (Akses Proyektor)</option>
              <option value="LOGISTICS">Tim Logistik Acara</option>
            </select>
          </div>

          <div className="lg:col-span-3">
            <label
              htmlFor="comm-shift"
              className="mb-1 block text-xs font-bold text-[#1E293B]"
            >
              Catatan Shift (Opsional)
            </label>
            <input
              id="comm-shift"
              type="text"
              value={committeeShiftNote}
              onChange={(e) => setCommitteeShiftNote(e.target.value)}
              placeholder="Contoh: Pintu Utara 08.00 - 12.00"
              className="field"
            />
          </div>

          <div className="lg:col-span-2">
            <button
              type="submit"
              disabled={!committeeInternId || committeeBusy}
              className="btn-primary w-full !text-xs"
            >
              <IconPlus size={15} />
              <span>{committeeBusy ? "Menyimpan..." : "Simpan"}</span>
            </button>
          </div>
        </form>

        {committees.length === 0 ? (
          <p className="text-xs text-[#64748B]">
            Belum ada panitia magang yang ditugaskan khusus pada kegiatan ini.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {committees.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-2 rounded-xl border border-[#E2E8F0] bg-white p-3.5"
              >
                <div className="min-w-0 space-y-1">
                  <div className="truncate text-sm font-bold text-[#131822]">
                    {item.internName || "Mahasiswa Magang"}
                  </div>
                  <div className="font-mono-num text-xs text-[#64748B]">
                    {item.internNim || "-"}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span
                      className={`pill ${
                        item.dutyRole === "PROJECTOR_OP" ? "pill-positive" : "pill-brand"
                      }`}
                    >
                      {formatCommitteeDuty(item.dutyRole)}
                    </span>
                  </div>
                  {item.shiftNote && (
                    <p className="text-xs text-[#475569]">{item.shiftNote}</p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={committeeBusy}
                  onClick={() => handleRemoveCommittee(item.internId, item.internName)}
                  aria-label={`Hapus penugasan ${item.internName || "panitia"}`}
                  className="btn-danger !min-h-[34px] !px-2 shrink-0"
                >
                  <IconTrash size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Collapsible CSV Bulk Import */}
      {importOpen && (
        <section className="surface-solid p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-[#131822]">
                Impor Massal Daftar Peserta (CSV / Tempel Tabel)
              </h2>
              <p className="mt-1 text-xs text-[#475569]">
                Unggah berkas <strong>.csv</strong> atau tempel satu peserta per baris dengan urutan kolom:{" "}
                <strong>NIM, Nama Lengkap, Email, Kelas, WhatsApp (opsional)</strong>. Maksimal 500 baris per impor.
              </p>
            </div>
            <div>
              <input
                ref={csvFileInputRef}
                type="file"
                accept=".csv,.txt,text/csv,text/plain"
                onChange={handleCsvFileSelect}
                className="hidden"
                aria-label="Unggah berkas CSV peserta"
              />
              <button
                type="button"
                onClick={() => csvFileInputRef.current?.click()}
                className="btn-glass !text-xs"
              >
                <IconUpload size={14} />
                <span>Pilih Berkas .CSV</span>
              </button>
            </div>
          </div>

          <form onSubmit={handleBulkImport} className="space-y-3">
            <textarea
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={
                "41522010012, Budi Santoso, budi@student.mercubuana.ac.id, Manajemen R1, 081234567890\n41522010013, Siti Rahma, siti@student.mercubuana.ac.id, Akuntansi R2, 081298765432"
              }
              className="field font-mono-num min-h-[120px] text-xs"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#475569]">
                Terdeteksi{" "}
                <strong className="font-mono-num text-[#003366]">
                  {parsedCsvPreview.length}
                </strong>{" "}
                baris peserta valid siap impor.
              </span>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="btn-glass"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={importing || parsedCsvPreview.length === 0}
                  className="btn-primary"
                >
                  <IconUpload size={15} />
                  <span>{importing ? "Mengimpor..." : "Mulai Impor Peserta"}</span>
                </button>
              </div>
            </div>
          </form>
        </section>
      )}

      {/* Registrations Table */}
      <section className="surface-solid overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[#E2E8F0] p-5 lg:flex-row lg:items-center lg:justify-between">
          <h2 className="text-base font-extrabold text-[#131822]">
            Daftar Peserta Terdaftar ({totalRegs})
          </h2>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPage(1);
              setActiveQuery(searchInput.trim());
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <div className="relative">
              <IconSearch
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]"
              />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Cari nama, NIM, email, kode..."
                className="field !pl-9 !min-h-[40px] w-60"
              />
            </div>
            <select
              aria-label="Filter jalur pendaftaran"
              value={sourceFilter}
              onChange={(e) => {
                setSourceFilter(e.target.value);
                setPage(1);
              }}
              className="field !min-h-[40px] w-44"
            >
              <option value="ALL">Semua Jalur</option>
              <option value="SELF_REG">Pendaftaran Mandiri</option>
              <option value="CLASS_CODE">Jalur Kelas</option>
              <option value="BULK_IMPORT">Impor Massal</option>
              <option value="OTS_WALKIN">OTS Walk-In</option>
            </select>
            <button type="submit" className="btn-primary !min-h-[40px] !text-xs">
              Filter
            </button>
          </form>
        </div>

        {loadingRegs ? (
          <div className="p-8 text-center text-sm text-[#003366]">
            Memuat data peserta...
          </div>
        ) : registrations.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#64748B]">
            Belum ada peserta yang terdaftar pada kegiatan ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[840px] text-left text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-bold uppercase text-[#475569]">
                <tr>
                  <th className="px-4 py-3.5">Peserta</th>
                  <th className="px-4 py-3.5">Kode & Jalur</th>
                  <th className="px-4 py-3.5">Check-In</th>
                  <th className="px-4 py-3.5">Check-Out</th>
                  <th className="px-4 py-3.5">Sertifikat</th>
                  <th className="px-4 py-3.5 text-right">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {registrations.map((reg) => (
                  <tr key={reg.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-4 py-3.5">
                      <div className="font-bold text-[#131822]">{reg.participantName}</div>
                      <div className="font-mono-num text-xs text-[#64748B]">
                        {reg.participantNim} · {reg.participantClass || "-"}
                      </div>
                      <div className="text-xs text-[#64748B]">{reg.participantEmail}</div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="font-mono-num text-xs font-bold text-[#003366]">
                        {reg.ticketPublicCode || "-"}
                      </div>
                      <div className="text-xs text-[#64748B]">
                        {formatRegSource(reg.regSource)}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      {reg.checkInAt ? (
                        <span className="pill pill-positive font-mono-num">
                          {formatTimeShort(reg.checkInAt)}
                        </span>
                      ) : (
                        <span className="pill pill-neutral">Belum</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      {reg.checkOutAt ? (
                        <span className="pill pill-positive font-mono-num">
                          {formatTimeShort(reg.checkOutAt)}
                        </span>
                      ) : (
                        <span className="pill pill-neutral">Belum</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {reg.certificate ? (
                          <>
                            <span className="pill pill-positive">Terbit</span>
                            <span
                              className={`pill ${
                                reg.certificate.emailSentAt
                                  ? "pill-brand"
                                  : "pill-neutral"
                              }`}
                            >
                              {reg.certificate.emailSentAt
                                ? "Email Terkirim"
                                : "Belum Dikirim"}
                            </span>
                          </>
                        ) : (
                          <span className="pill pill-neutral">Belum Terbit</span>
                        )}
                      </div>
                      {reg.feedback && (
                        <div className="mt-1 text-xs text-[#475569]">
                          Evaluasi:{" "}
                          <strong className="font-mono-num text-[#003366]">
                            {(
                              (reg.feedback.ratingSpeaker +
                                reg.feedback.ratingMaterial +
                                reg.feedback.ratingVenue) /
                              3
                            ).toFixed(1)}
                            /5
                          </strong>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleResendTicket(reg)}
                          title="Kirim ulang E-Tiket ke email peserta"
                          className="btn-glass !min-h-[38px] !px-2.5 !text-xs"
                        >
                          <IconMail size={14} />
                          <span>Tiket</span>
                        </button>
                        {reg.certificate && (
                          <>
                            <button
                              type="button"
                              disabled={sendingCertId === reg.id}
                              onClick={() => handleSendCertificateEmail(reg)}
                              title="Kirim E-Sertifikat ke email peserta"
                              className="btn-glass !min-h-[38px] !px-2.5 !text-xs"
                            >
                              <IconMail size={14} />
                              <span>
                                {sendingCertId === reg.id ? "Mengirim..." : "Kirim Sertifikat"}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setCertPreviewReg(reg)}
                              className="btn-primary !min-h-[38px] !px-2.5 !text-xs"
                            >
                              <IconAward size={14} />
                              <span>Lihat</span>
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-3 border-t border-[#E2E8F0] p-4">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="btn-glass !min-h-[38px] !text-xs"
            >
              Sebelumnya
            </button>
            <span className="font-mono-num text-xs font-semibold text-[#475569]">
              Halaman {page} dari {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="btn-glass !min-h-[38px] !text-xs"
            >
              Berikutnya
            </button>
          </div>
        )}
      </section>

      <EventManagerModal
        isOpen={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        editingEvent={event}
        signers={signers}
        onSaved={(updated) => {
          setEvent(updated);
          setBanner({ tone: "positive", text: "Konfigurasi kegiatan berhasil diperbarui." });
        }}
      />

      <AiEventAssistantModal
        isOpen={aiModalOpen}
        onClose={() => setAiModalOpen(false)}
        events={[event]}
        defaultEventId={event.id}
        defaultMode="EVALUATION_SUMMARY"
      />

      {certPreviewReg && (
        <CertificateModal
          registration={certPreviewReg}
          event={event}
          onClose={() => setCertPreviewReg(null)}
        />
      )}
    </div>
  );
}
