"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthSession, fetchCurrentSession } from "@/lib/auth";
import { BureauEvent, PaginatedResponse, UserRole } from "@/lib/types";
import { apiFetchJson, fetchPublicEventsCatalog } from "@/lib/db-service";
import {
  formatIndonesianDate,
  formatRoleLabel,
  formatTimeShort,
  getHomePathForRole,
} from "@/lib/ui-labels";
import { CameraQrScannerModal } from "@/components/CameraQrScannerModal";
import { QrMatrixSvg } from "@/components/QrMatrixSvg";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import {
  IconArrowLeft,
  IconCamera,
  IconCheckCircle,
  IconPlus,
  IconProjector,
  IconQr,
  IconRefresh,
  IconSearch,
  IconUsers,
} from "@/components/ui/Icons";

type ScannerTab = "SCAN" | "OTS" | "RECAP" | "PROJECTOR";

interface OtsParticipantRow {
  id: string;
  eventId: string;
  regSource: string;
  ticketPublicCode: string;
  nim: string;
  fullName: string;
  classLabel: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  hasBoundDevice?: boolean;
}

interface ProjectorTokenResponse {
  ok: boolean;
  allowed?: boolean;
  event?: {
    id: string;
    slug: string;
    title: string;
    quota: number;
    registeredCount: number;
    isCheckinOpen: boolean;
    isCheckoutOpen: boolean;
  };
  counts?: {
    checkedIn: number;
    checkedOut: number;
  };
  dynamic?: {
    windowIndex: number;
    secondsRemaining: number;
    code6Digit: string;
    qrPayload: string;
  };
}

export function ScannerAndProjectorView() {
  const router = useRouter();
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);

  const [events, setEvents] = useState<BureauEvent[]>([]);
  const [eventsError, setEventsError] = useState<string | null>(null);
  const [selectedEventId, setSelectedEventId] = useState("");
  const [activeTab, setActiveTab] = useState<ScannerTab>("SCAN");
  const activeTabRef = useRef<ScannerTab>("SCAN");
  activeTabRef.current = activeTab;

  const [scanPhase, setScanPhase] = useState<"IN" | "OUT">("IN");

  const [manualInput, setManualInput] = useState("");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [scanBusy, setScanBusy] = useState(false);
  const [scanBanner, setScanBanner] = useState<{
    tone: "positive" | "negative";
    text: string;
  } | null>(null);

  // OTS form
  const [otsNim, setOtsNim] = useState("");
  const [otsName, setOtsName] = useState("");
  const [otsEmail, setOtsEmail] = useState("");
  const [otsPhone, setOtsPhone] = useState("");
  const [otsClass, setOtsClass] = useState("");
  const [otsBusy, setOtsBusy] = useState(false);
  const [otsBanner, setOtsBanner] = useState<{
    tone: "positive" | "negative";
    text: string;
  } | null>(null);

  // Recap list (explicit search trigger + pagination)
  const [recapSearchInput, setRecapSearchInput] = useState("");
  const [activeRecapQuery, setActiveRecapQuery] = useState("");
  const [recapPage, setRecapPage] = useState(1);
  const [recapTotalPages, setRecapTotalPages] = useState(1);
  const [recapItems, setRecapItems] = useState<OtsParticipantRow[]>([]);
  const [recapTotal, setRecapTotal] = useState(0);
  const [recapLoading, setRecapLoading] = useState(false);
  const [recapBanner, setRecapBanner] = useState<{
    tone: "positive" | "negative";
    text: string;
  } | null>(null);
  const [recapActionId, setRecapActionId] = useState<string | null>(null);

  // Projector state (strictly server-driven)
  const [canUseProjector, setCanUseProjector] = useState(false);
  const [projectorState, setProjectorState] = useState<ProjectorTokenResponse | null>(null);
  const [projectorCountdown, setProjectorCountdown] = useState(20);
  const [projectorError, setProjectorError] = useState<string | null>(null);

  const loadEventsList = useCallback(async (role: UserRole, preferredId?: string) => {
    setEventsError(null);
    let items: BureauEvent[] | null = null;
    let errMsg: string | null = null;

    if (role !== "INTERN") {
      const stafRes = await apiFetchJson<{
        ok: boolean;
        data?: PaginatedResponse<BureauEvent>;
      }>("/api/staf/events?limit=50");
      if (stafRes.ok && stafRes.data?.data?.items) {
        items = stafRes.data.data.items;
      } else {
        errMsg = stafRes.message || "Gagal memuat daftar kegiatan.";
      }
    } else {
      const pubRes = await fetchPublicEventsCatalog({ limit: 50 });
      if (pubRes.ok && pubRes.data?.items) {
        items = pubRes.data.items;
      } else {
        errMsg = pubRes.message || "Gagal memuat daftar kegiatan.";
      }
    }

    if (items) {
      setEvents(items);
      setSelectedEventId((curr) => {
        if (preferredId && items!.some((e) => e.id === preferredId)) {
          return preferredId;
        }
        if (curr && items!.some((e) => e.id === curr)) {
          return curr;
        }
        return items![0]?.id || "";
      });
    } else if (errMsg) {
      setEventsError(errMsg);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      const current = await fetchCurrentSession();
      if (!active) return;
      if (!current) {
        router.replace("/login?next=/scanner");
        return;
      }
      if (current.mustChangePassword) {
        router.replace("/ganti-sandi");
        return;
      }
      setSession(current);
      setCanUseProjector(current.role !== "INTERN");

      const urlEventId =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("eventId") || undefined
          : undefined;
      await loadEventsList(current.role, urlEventId);
      if (!active) return;
      setLoadingSession(false);
    }
    init();
    return () => {
      active = false;
    };
  }, [router, loadEventsList]);

  const handleSelectEvent = (nextEventId: string) => {
    setSelectedEventId(nextEventId);
    setScanBanner(null);
    setOtsBanner(null);
    setRecapBanner(null);
    setProjectorError(null);
    setProjectorState(null);
    setRecapSearchInput("");
    setActiveRecapQuery("");
    setRecapPage(1);
  };

  const loadRecap = useCallback(async () => {
    if (!selectedEventId) return;
    setRecapLoading(true);
    const qs = new URLSearchParams({
      eventId: selectedEventId,
      page: String(recapPage),
      limit: "25",
    });
    if (activeRecapQuery) qs.set("q", activeRecapQuery);
    const res = await apiFetchJson<{
      ok: boolean;
      data: PaginatedResponse<OtsParticipantRow>;
    }>(`/api/scanner/ots?${qs.toString()}`);
    if (res.ok && res.data?.data) {
      setRecapItems(res.data.data.items);
      setRecapTotal(res.data.data.total);
      setRecapTotalPages(res.data.data.totalPages);
    } else {
      setRecapBanner({
        tone: "negative",
        text: res.message || "Gagal memuat rekap kehadiran peserta.",
      });
    }
    setRecapLoading(false);
  }, [selectedEventId, recapPage, activeRecapQuery]);

  useEffect(() => {
    if (activeTab === "RECAP" && selectedEventId) {
      loadRecap();
    }
  }, [activeTab, selectedEventId, loadRecap]);

  // Fetch or silently probe projector permission & dynamic token
  const fetchProjectorToken = useCallback(
    async (silentProbe = false) => {
      if (!selectedEventId || !session) return;
      const probeParam = silentProbe && session.role === "INTERN" ? "&probe=1" : "";
      const res = await apiFetchJson<ProjectorTokenResponse>(
        `/api/projector/token?eventId=${encodeURIComponent(selectedEventId)}${probeParam}`
      );

      if (res.ok && res.data?.allowed === false) {
        setCanUseProjector(false);
        setProjectorState(null);
        setProjectorError(null);
        if (activeTabRef.current === "PROJECTOR") setActiveTab("SCAN");
        return;
      }

      if (res.ok && res.data?.dynamic && res.data?.event) {
        setCanUseProjector(true);
        setProjectorState(res.data);
        setProjectorCountdown(res.data.dynamic.secondsRemaining);
        setProjectorError(null);
        // Keep top gate pills synced with live server status
        const liveEv = res.data.event;
        setEvents((prev) =>
          prev.map((ev) =>
            ev.id === liveEv.id
              ? {
                  ...ev,
                  isCheckinOpen: liveEv.isCheckinOpen,
                  isCheckoutOpen: liveEv.isCheckoutOpen,
                  registeredCount: liveEv.registeredCount,
                }
              : ev
          )
        );
      } else if (res.status === 403 && session.role === "INTERN") {
        setCanUseProjector(false);
        setProjectorState(null);
        setProjectorError(null);
        if (activeTabRef.current === "PROJECTOR") setActiveTab("SCAN");
      } else {
        setProjectorError(res.message || "Gagal memuat token layar proyektor.");
      }
    },
    [selectedEventId, session]
  );

  useEffect(() => {
    if (!selectedEventId || !session) return;
    fetchProjectorToken(true);
  }, [selectedEventId, session, fetchProjectorToken]);

  useEffect(() => {
    if (activeTab !== "PROJECTOR" || !selectedEventId) return;
    const poll = setInterval(() => {
      fetchProjectorToken(false);
    }, 5000);
    const tick = setInterval(() => {
      setProjectorCountdown((c) => {
        if (c <= 1) {
          void fetchProjectorToken(false);
          return 20;
        }
        return c - 1;
      });
    }, 1000);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [activeTab, selectedEventId, fetchProjectorToken]);

  const handleScanCode = async (rawCode: string) => {
    if (!selectedEventId || !rawCode.trim()) return;
    setScanBusy(true);
    setScanBanner(null);
    const res = await apiFetchJson<{ ok: boolean; message: string }>(
      "/api/scanner/scan",
      {
        method: "POST",
        body: JSON.stringify({
          eventId: selectedEventId,
          phase: scanPhase,
          qrPayload: rawCode.trim(),
        }),
      }
    );
    setScanBusy(false);

    if (!res.ok) {
      setScanBanner({
        tone: "negative",
        text: res.message || "Gagal mencatat presensi peserta.",
      });
      return;
    }

    setManualInput("");
    setScanBanner({
      tone: "positive",
      text: res.message || "Presensi peserta berhasil tercatat.",
    });
  };

  const handleOtsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId) return;
    setOtsBusy(true);
    setOtsBanner(null);
    const res = await apiFetchJson<{ ok: boolean; message: string }>(
      "/api/scanner/ots",
      {
        method: "POST",
        body: JSON.stringify({
          eventId: selectedEventId,
          nim: otsNim.trim(),
          fullName: otsName.trim(),
          email: otsEmail.trim() || undefined,
          phoneWa: otsPhone.trim() || undefined,
          classLabel: otsClass.trim() || undefined,
        }),
      }
    );
    setOtsBusy(false);

    if (!res.ok) {
      setOtsBanner({
        tone: "negative",
        text: res.message || "Gagal mendaftarkan peserta OTS.",
      });
      return;
    }

    setOtsNim("");
    setOtsName("");
    setOtsEmail("");
    setOtsPhone("");
    setOtsClass("");
    setOtsBanner({
      tone: "positive",
      text: res.message || "Peserta OTS berhasil didaftarkan dan langsung Check-In.",
    });
  };

  const handleQuickAttendance = async (row: OtsParticipantRow, phase: "IN" | "OUT") => {
    setRecapActionId(row.id);
    setRecapBanner(null);
    const res = await apiFetchJson<{ ok: boolean; message?: string }>("/api/scanner/scan", {
      method: "POST",
      body: JSON.stringify({
        registrationId: row.id,
        eventId: selectedEventId,
        phase,
        method: "OTS_MANUAL",
      }),
    });
    setRecapActionId(null);
    if (!res.ok) {
      setRecapBanner({
        tone: "negative",
        text: res.message || `Gagal mencatat ${phase === "IN" ? "Check-In" : "Check-Out"}.`,
      });
      return;
    }
    setRecapBanner({
      tone: "positive",
      text: res.message || "Status presensi peserta berhasil dicatat.",
    });
    await loadRecap();
  };

  const handleResetDeviceLock = async (row: OtsParticipantRow) => {
    setRecapActionId(row.id);
    setRecapBanner(null);
    const res = await apiFetchJson<{ ok: boolean; message?: string }>("/api/scanner/ots", {
      method: "PATCH",
      body: JSON.stringify({
        registrationId: row.id,
        reason: "Reset perangkat oleh petugas posko",
      }),
    });
    setRecapActionId(null);
    if (!res.ok) {
      setRecapBanner({
        tone: "negative",
        text: res.message || "Gagal mereset kunci perangkat.",
      });
      return;
    }
    setRecapBanner({
      tone: "positive",
      text: res.message || `Kunci perangkat ${row.fullName} berhasil direset.`,
    });
    await loadRecap();
  };

  if (loadingSession) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6">
        <div className="surface-solid px-6 py-4 text-sm font-semibold text-[#003366]">
          Memuat posko scanner lapangan...
        </div>
      </div>
    );
  }

  const selectedEvent = events.find((e) => e.id === selectedEventId) || null;
  const backHref = session ? getHomePathForRole(session.role) : "/login";

  const tabs: { key: ScannerTab; label: string; icon: React.ComponentType<{ size?: number }> }[] = [
    { key: "SCAN", label: "Scan Tiket", icon: IconQr },
    { key: "OTS", label: "OTS Walk-In", icon: IconPlus },
    { key: "RECAP", label: "Rekap Hadir", icon: IconUsers },
    ...(canUseProjector
      ? [{ key: "PROJECTOR" as const, label: "Proyektor", icon: IconProjector }]
      : []),
  ];

  return (
    <div className="min-h-dvh pb-24 lg:pb-10">
      {/* Top Frosted Glass Header */}
      <header className="sticky top-0 z-30 border-b border-white/80 bg-white/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href={backHref}
              aria-label="Kembali ke ruang kerja"
              className="btn-glass !min-h-[42px] !px-3 shrink-0"
            >
              <IconArrowLeft size={16} />
            </Link>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-extrabold text-[#003366] sm:text-base">
                Posko Presensi Lapangan
              </h1>
              <p className="truncate text-xs text-[#475569]">
                Petugas Aktif: <strong className="text-[#131822]">{session?.fullName}</strong> (
                {formatRoleLabel(session?.role)})
              </p>
            </div>
          </div>

          <div className="hidden lg:flex items-center gap-2">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={active ? "btn-primary !text-xs" : "btn-glass !text-xs"}
                >
                  <Icon size={15} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-5 sm:px-6 space-y-5">
        {eventsError && (
          <div
            role="alert"
            className="rounded-xl border border-[#FCA5A5] bg-[#FFEDEA] px-4 py-3 text-xs font-semibold text-[#831C1E]"
          >
            {eventsError}
          </div>
        )}

        {/* Event Selector Bar */}
        <section className="surface-solid p-4 sm:p-5 space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex-1">
              <label
                htmlFor="scanner-event-select"
                className="mb-1 block text-xs font-bold text-[#1E293B]"
              >
                Pilih Kegiatan yang Sedang Berlangsung
              </label>
              <select
                id="scanner-event-select"
                value={selectedEventId}
                onChange={(e) => handleSelectEvent(e.target.value)}
                className="field"
              >
                {events.length === 0 && (
                  <option value="">Belum ada kegiatan aktif</option>
                )}
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} ({formatIndonesianDate(ev.eventDate)})
                  </option>
                ))}
              </select>
            </div>

            {selectedEvent && session && (
              <div className="flex flex-wrap items-center gap-2 pt-1 sm:pt-5">
                <span
                  className={`pill ${
                    selectedEvent.isCheckinOpen ? "pill-positive" : "pill-neutral"
                  }`}
                >
                  Check-In: {selectedEvent.isCheckinOpen ? "Dibuka" : "Terkunci"}
                </span>
                <span
                  className={`pill ${
                    selectedEvent.isCheckoutOpen ? "pill-positive" : "pill-neutral"
                  }`}
                >
                  Check-Out: {selectedEvent.isCheckoutOpen ? "Dibuka" : "Terkunci"}
                </span>
                <button
                  type="button"
                  onClick={() => loadEventsList(session.role, selectedEventId)}
                  aria-label="Segarkan status gerbang acara"
                  title="Segarkan status gerbang"
                  className="btn-glass !min-h-[38px] !px-2.5"
                >
                  <IconRefresh size={15} />
                </button>
              </div>
            )}
          </div>
        </section>

        {/* TAB 1: SCAN TIKET */}
        {activeTab === "SCAN" && (
          <section className="surface-solid p-5 sm:p-6 space-y-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-[#131822]">
                  Pemindai E-Tiket Gerbang
                </h2>
                <p className="text-xs text-[#475569]">
                  Pilih tahap presensi, lalu pindai QR E-Tiket peserta atau ketik kode tiket / NIM.
                </p>
              </div>
              <SegmentedControl
                ariaLabel="Tahap pemindaian"
                value={scanPhase}
                onChange={setScanPhase}
                options={[
                  { value: "IN", label: "Gerbang Masuk (Check-In)" },
                  { value: "OUT", label: "Gerbang Keluar (Check-Out)" },
                ]}
              />
            </div>

            {scanBanner && (
              <div
                role="status"
                className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
                  scanBanner.tone === "positive"
                    ? "border-[#6EE7B7] bg-[#DCFAE5] text-[#04250E]"
                    : "border-[#FCA5A5] bg-[#FFEDEA] text-[#831C1E]"
                }`}
              >
                {scanBanner.text}
              </div>
            )}

            <button
              type="button"
              disabled={!selectedEventId || scanBusy}
              onClick={() => setCameraOpen(true)}
              className="btn-primary w-full !min-h-[54px] text-base"
            >
              <IconCamera size={20} />
              <span>Buka Kamera Pemindai QR</span>
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleScanCode(manualInput);
              }}
              className="flex flex-col gap-2.5 sm:flex-row"
            >
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="Ketik Kode Tiket (TKT-...) atau NIM peserta..."
                aria-label="Kode tiket atau NIM peserta"
                className="field font-mono-num flex-1"
              />
              <button
                type="submit"
                disabled={!selectedEventId || scanBusy || !manualInput.trim()}
                className="btn-glass shrink-0"
              >
                <IconCheckCircle size={16} />
                <span>{scanBusy ? "Memproses..." : "Catat Presensi"}</span>
              </button>
            </form>
          </section>
        )}

        {/* TAB 2: OTS WALK-IN */}
        {activeTab === "OTS" && (
          <section className="surface-solid p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="text-lg font-extrabold text-[#131822]">
                Pendaftaran di Lokasi (OTS Walk-In)
              </h2>
              <p className="text-xs text-[#475569]">
                Daftarkan peserta yang hadir langsung di lokasi acara. Peserta otomatis tercatat Check-In setelah tersimpan.
              </p>
            </div>

            {otsBanner && (
              <div
                role="status"
                className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
                  otsBanner.tone === "positive"
                    ? "border-[#6EE7B7] bg-[#DCFAE5] text-[#04250E]"
                    : "border-[#FCA5A5] bg-[#FFEDEA] text-[#831C1E]"
                }`}
              >
                {otsBanner.text}
              </div>
            )}

            <form onSubmit={handleOtsSubmit} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="ots-nim" className="mb-1.5 block text-xs font-bold text-[#1E293B]">
                    NIM <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="ots-nim"
                    type="text"
                    required
                    value={otsNim}
                    onChange={(e) => setOtsNim(e.target.value)}
                    placeholder="Contoh: 41522010012"
                    className="field font-mono-num"
                  />
                </div>
                <div>
                  <label htmlFor="ots-name" className="mb-1.5 block text-xs font-bold text-[#1E293B]">
                    Nama Lengkap <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="ots-name"
                    type="text"
                    required
                    value={otsName}
                    onChange={(e) => setOtsName(e.target.value)}
                    placeholder="Nama peserta sesuai KTM"
                    className="field"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label htmlFor="ots-email" className="mb-1.5 block text-xs font-bold text-[#1E293B]">
                    Email (Opsional)
                  </label>
                  <input
                    id="ots-email"
                    type="email"
                    value={otsEmail}
                    onChange={(e) => setOtsEmail(e.target.value)}
                    placeholder="Otomatis email kampus jika kosong"
                    className="field"
                  />
                </div>
                <div>
                  <label htmlFor="ots-wa" className="mb-1.5 block text-xs font-bold text-[#1E293B]">
                    WhatsApp (Opsional)
                  </label>
                  <input
                    id="ots-wa"
                    type="tel"
                    value={otsPhone}
                    onChange={(e) => setOtsPhone(e.target.value)}
                    placeholder="08xxxxxxxxxx"
                    className="field font-mono-num"
                  />
                </div>
                <div>
                  <label htmlFor="ots-class" className="mb-1.5 block text-xs font-bold text-[#1E293B]">
                    Program Studi / Kelas
                  </label>
                  <input
                    id="ots-class"
                    type="text"
                    value={otsClass}
                    onChange={(e) => setOtsClass(e.target.value)}
                    placeholder="Contoh: Manajemen S-1"
                    className="field"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={!selectedEventId || otsBusy}
                className="btn-primary w-full sm:w-auto"
              >
                <IconPlus size={16} />
                <span>{otsBusy ? "Menyimpan..." : "Daftarkan & Check-In Peserta"}</span>
              </button>
            </form>
          </section>
        )}

        {/* TAB 3: RECAP */}
        {activeTab === "RECAP" && (
          <section className="surface-solid overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-[#E2E8F0] p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-extrabold text-[#131822]">
                  Daftar Kehadiran Peserta ({recapTotal})
                </h2>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setRecapPage(1);
                  setActiveRecapQuery(recapSearchInput.trim());
                }}
                className="flex gap-2"
              >
                <div className="relative">
                  <IconSearch
                    size={15}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]"
                  />
                  <input
                    type="search"
                    value={recapSearchInput}
                    onChange={(e) => setRecapSearchInput(e.target.value)}
                    placeholder="Cari nama, NIM, email, kode..."
                    className="field !pl-9 !min-h-[40px]"
                  />
                </div>
                <button type="submit" className="btn-glass !min-h-[40px]">
                  Cari
                </button>
              </form>
            </div>

            {recapBanner && (
              <div className="px-5 pt-4">
                <div
                  role="status"
                  className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
                    recapBanner.tone === "positive"
                      ? "border-[#6EE7B7] bg-[#DCFAE5] text-[#04250E]"
                      : "border-[#FCA5A5] bg-[#FFEDEA] text-[#831C1E]"
                  }`}
                >
                  {recapBanner.text}
                </div>
              </div>
            )}

            {recapLoading ? (
              <div className="p-8 text-center text-sm text-[#003366]">
                Memuat daftar peserta...
              </div>
            ) : recapItems.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#64748B]">
                Belum ada data peserta pada kegiatan ini.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] text-left text-sm">
                  <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-bold uppercase text-[#475569]">
                    <tr>
                      <th className="px-4 py-3">Peserta</th>
                      <th className="px-4 py-3">Kode Tiket</th>
                      <th className="px-4 py-3">Check-In</th>
                      <th className="px-4 py-3">Check-Out</th>
                      <th className="px-4 py-3 text-right">Aksi Posko</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {recapItems.map((row) => (
                      <tr key={row.id} className="hover:bg-[#F8FAFC]">
                        <td className="px-4 py-3">
                          <div className="font-bold text-[#131822]">{row.fullName}</div>
                          <div className="font-mono-num text-xs text-[#64748B]">
                            {row.nim} {row.classLabel ? `· ${row.classLabel}` : ""}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono-num text-xs font-bold text-[#003366]">
                          {row.ticketPublicCode}
                        </td>
                        <td className="px-4 py-3">
                          {row.checkInAt ? (
                            <span className="pill pill-positive font-mono-num">
                              {formatTimeShort(row.checkInAt)}
                            </span>
                          ) : (
                            <span className="pill pill-neutral">Belum</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {row.checkOutAt ? (
                            <span className="pill pill-positive font-mono-num">
                              {formatTimeShort(row.checkOutAt)}
                            </span>
                          ) : (
                            <span className="pill pill-neutral">Belum</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {!row.checkInAt && (
                              <button
                                type="button"
                                disabled={recapActionId === row.id}
                                onClick={() => handleQuickAttendance(row, "IN")}
                                className="btn-primary !min-h-[36px] !px-2.5 !text-xs"
                              >
                                Check-In
                              </button>
                            )}
                            {row.checkInAt && !row.checkOutAt && (
                              <button
                                type="button"
                                disabled={recapActionId === row.id}
                                onClick={() => handleQuickAttendance(row, "OUT")}
                                className="btn-primary !min-h-[36px] !px-2.5 !text-xs"
                              >
                                Check-Out
                              </button>
                            )}
                            {row.hasBoundDevice && (
                              <button
                                type="button"
                                disabled={recapActionId === row.id}
                                onClick={() => handleResetDeviceLock(row)}
                                className="btn-glass !min-h-[36px] !px-2.5 !text-xs"
                              >
                                Reset Perangkat
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {recapTotalPages > 1 && (
              <div className="flex items-center justify-center gap-3 border-t border-[#E2E8F0] p-4">
                <button
                  type="button"
                  disabled={recapPage <= 1}
                  onClick={() => setRecapPage((p) => Math.max(1, p - 1))}
                  className="btn-glass !min-h-[38px] !text-xs"
                >
                  Sebelumnya
                </button>
                <span className="font-mono-num text-xs font-semibold text-[#475569]">
                  Halaman {recapPage} dari {recapTotalPages}
                </span>
                <button
                  type="button"
                  disabled={recapPage >= recapTotalPages}
                  onClick={() => setRecapPage((p) => Math.min(recapTotalPages, p + 1))}
                  className="btn-glass !min-h-[38px] !text-xs"
                >
                  Berikutnya
                </button>
              </div>
            )}
          </section>
        )}

        {/* TAB 4: PROJECTOR */}
        {activeTab === "PROJECTOR" && canUseProjector && (
          <section className="projector-stage p-6 sm:p-10 text-center space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-left">
              <div>
                <div className="text-xs font-bold uppercase tracking-widest text-[#9CC3E6]">
                  Layar Presensi Proyektor Auditorium
                </div>
                <h2 className="mt-1 text-xl font-extrabold text-white sm:text-2xl">
                  {projectorState?.event?.title || selectedEvent?.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => fetchProjectorToken(false)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3.5 text-xs font-semibold text-white hover:bg-white/20"
              >
                <IconRefresh size={15} />
                <span>Segarkan Token</span>
              </button>
            </div>

            {projectorError ? (
              <div className="rounded-xl border border-red-400/40 bg-red-950/60 p-4 text-sm text-red-200">
                {projectorError}
              </div>
            ) : projectorState?.dynamic && projectorState?.event && projectorState?.counts ? (
              <div className="grid grid-cols-1 gap-8 md:grid-cols-2 items-center">
                <div className="mx-auto rounded-2xl bg-white p-5 shadow-xl">
                  <QrMatrixSvg value={projectorState.dynamic.qrPayload} size={240} />
                </div>

                <div className="space-y-5 text-left">
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-[#9CC3E6]">
                      PIN Presensi 6 Digit
                    </div>
                    <div className="mt-2 font-mono-num text-5xl font-extrabold tracking-[0.22em] text-white sm:text-6xl">
                      {projectorState.dynamic.code6Digit}
                    </div>
                    <p className="mt-2 text-xs text-white/80">
                      Kode berganti otomatis setiap 20 detik (tersisa{" "}
                      <strong className="font-mono-num text-[#9CC3E6]">
                        {projectorCountdown} detik
                      </strong>
                      ).
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-3 pt-2">
                    <div className="rounded-xl border border-white/15 bg-white/10 p-3">
                      <div className="text-xs text-white/75">Terdaftar</div>
                      <div className="mt-1 font-mono-num text-xl font-extrabold text-white">
                        {projectorState.event.registeredCount}
                      </div>
                    </div>
                    <div className="rounded-xl border border-white/15 bg-white/10 p-3">
                      <div className="text-xs text-white/75">Check-In</div>
                      <div className="mt-1 font-mono-num text-xl font-extrabold text-[#6EE7B7]">
                        {projectorState.counts.checkedIn}
                      </div>
                    </div>
                    <div className="rounded-xl border border-white/15 bg-white/10 p-3">
                      <div className="text-xs text-white/75">Check-Out</div>
                      <div className="mt-1 font-mono-num text-xl font-extrabold text-[#93C5FD]">
                        {projectorState.counts.checkedOut}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="py-12 text-sm text-white/80">
                Menyiapkan kode QR dinamis proyektor...
              </div>
            )}
          </section>
        )}
      </main>

      {/* Mobile Translucent Bottom Tab Bar (>= 48px tap targets) */}
      <nav
        aria-label="Navigasi Posko Lapangan"
        className="mobile-tab-bar lg:hidden"
      >
        <div
          className="mx-auto grid max-w-lg"
          style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-[56px] flex-col items-center justify-center gap-1 px-2 py-2 text-xs font-bold transition-colors ${
                  active ? "text-[#003366] bg-[#EBF3FC]/70" : "text-[#475569]"
                }`}
              >
                <Icon size={18} />
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <CameraQrScannerModal
        isOpen={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onScanSuccess={(scanned) => handleScanCode(scanned)}
        title={
          scanPhase === "IN"
            ? "Pindai QR Tiket (Check-In)"
            : "Pindai QR Tiket (Check-Out)"
        }
        subtitle="Arahkan kamera ke kode QR E-Tiket milik peserta."
      />
    </div>
  );
}
