"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BureauEvent, PaginatedResponse } from "@/lib/types";
import { apiFetchJson } from "@/lib/db-service";
import { formatIndonesianDate } from "@/lib/ui-labels";
import { useWorkspaceSession } from "@/components/layouts/SessionContext";
import {
  EventManagerModal,
  SignerOption,
} from "@/components/EventManagerModal";
import { AiEventAssistantModal } from "@/components/AiEventAssistantModal";
import { LiquidSwitch } from "@/components/ui/LiquidSwitch";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  IconArrowRight,
  IconCalendar,
  IconEdit,
  IconExternalLink,
  IconPlus,
  IconSearch,
  IconSparkles,
  IconTrash,
} from "@/components/ui/Icons";

export default function StaffEventsPage() {
  const { session } = useWorkspaceSession();
  const [events, setEvents] = useState<BureauEvent[]>([]);
  const [signers, setSigners] = useState<SignerOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState("");
  const [activeQuery, setActiveQuery] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<BureauEvent | null>(null);
  const [aiDraft, setAiDraft] = useState<{ title?: string; description?: string } | null>(
    null
  );
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiDefaultEventId, setAiDefaultEventId] = useState("");
  const [aiDefaultMode, setAiDefaultMode] = useState<"COPYWRITER" | "EVALUATION_SUMMARY">(
    "COPYWRITER"
  );

  const [busyEventId, setBusyEventId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: "positive" | "negative"; text: string } | null>(
    null
  );

  const loadEvents = useCallback(async () => {
    setLoading(true);
    const qs = new URLSearchParams({ page: String(page), limit: "15" });
    if (activeQuery) qs.set("q", activeQuery);
    const [evRes, dirRes] = await Promise.all([
      apiFetchJson<{ ok: boolean; data: PaginatedResponse<BureauEvent> }>(
        `/api/staf/events?${qs.toString()}`
      ),
      apiFetchJson<{ ok: boolean; signers: SignerOption[] }>("/api/staf/directory"),
    ]);

    if (evRes.ok && evRes.data?.data) {
      setEvents(evRes.data.data.items);
      setTotalPages(evRes.data.data.totalPages);
    } else {
      setBanner({
        tone: "negative",
        text: evRes.message || "Gagal memuat daftar kegiatan biro.",
      });
    }
    if (dirRes.ok && dirRes.data?.signers) {
      setSigners(dirRes.data.signers);
    }
    setLoading(false);
  }, [page, activeQuery]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents]);

  const handleToggleGate = async (
    eventId: string,
    field: "isRegistrationOpen" | "isCheckinOpen" | "isCheckoutOpen",
    nextValue: boolean
  ) => {
    setBusyEventId(eventId);
    setBanner(null);
    const res = await apiFetchJson<{ ok: boolean; event?: BureauEvent; message?: string }>(
      `/api/staf/events/${encodeURIComponent(eventId)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ [field]: nextValue }),
      }
    );
    setBusyEventId(null);

    if (!res.ok || !res.data?.event) {
      setBanner({
        tone: "negative",
        text: res.message || "Gagal memperbarui status gerbang acara.",
      });
      return;
    }

    setEvents((prev) =>
      prev.map((ev) => (ev.id === eventId ? res.data!.event! : ev))
    );
  };

  const handleDeleteEvent = async (ev: BureauEvent) => {
    if (!window.confirm(`Hapus kegiatan "${ev.title}"? Tindakan ini tidak dapat dibatalkan.`)) {
      return;
    }
    setBusyEventId(ev.id);
    setBanner(null);
    const res = await apiFetchJson<{ ok: boolean; message?: string }>(
      `/api/staf/events/${encodeURIComponent(ev.id)}`,
      { method: "DELETE" }
    );
    setBusyEventId(null);

    if (!res.ok) {
      setBanner({
        tone: "negative",
        text: res.message || "Gagal menghapus kegiatan.",
      });
      return;
    }
    setBanner({ tone: "positive", text: res.message || "Kegiatan berhasil dihapus." });
    await loadEvents();
  };

  const canDelete = session?.role === "SUPER_ADMIN" || session?.role === "ADMIN";

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#131822]">
            Manajemen Acara Biro
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Terbitkan kegiatan baru, atur gerbang presensi masuk/keluar, dan gunakan Asisten AI untuk publikasi serta ringkasan evaluasi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setAiDefaultMode("COPYWRITER");
              setAiDefaultEventId(events[0]?.id || "");
              setAiModalOpen(true);
            }}
            className="btn-glass"
          >
            <IconSparkles size={16} />
            <span>Asisten AI</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingEvent(null);
              setAiDraft(null);
              setEventModalOpen(true);
            }}
            className="btn-primary"
          >
            <IconPlus size={16} />
            <span>Buat Kegiatan Baru</span>
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setActiveQuery(searchInput.trim());
        }}
        className="surface-solid flex flex-col gap-3 p-4 sm:flex-row"
      >
        <div className="relative flex-1">
          <IconSearch
            size={16}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B]"
          />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Cari judul kegiatan, narasumber, atau lokasi..."
            className="field !pl-10"
          />
        </div>
        <button type="submit" className="btn-primary shrink-0">
          Cari Acara
        </button>
      </form>

      {banner && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-xs font-semibold ${
            banner.tone === "positive"
              ? "border-[#6EE7B7] bg-[#DCFAE5] text-[#04250E]"
              : "border-[#FCA5A5] bg-[#FFEDEA] text-[#831C1E]"
          }`}
        >
          {banner.text}
        </div>
      )}

      {loading ? (
        <div className="surface-solid p-8 text-center text-sm font-semibold text-[#003366]">
          Memuat daftar kegiatan biro...
        </div>
      ) : events.length === 0 ? (
        <div className="surface-solid p-8">
          <EmptyState
            icon={<IconCalendar size={24} />}
            title="Belum Ada Kegiatan"
            description="Terbitkan kegiatan pertama Anda untuk membuka pendaftaran peserta dan sistem presensi QR."
            action={
              <button
                type="button"
                onClick={() => {
                  setEditingEvent(null);
                  setAiDraft(null);
                  setEventModalOpen(true);
                }}
                className="btn-primary"
              >
                <IconPlus size={16} />
                <span>Buat Kegiatan Baru</span>
              </button>
            }
          />
        </div>
      ) : (
        <div className="space-y-4">
          {events.map((ev) => (
            <article key={ev.id} className="surface-solid p-5 sm:p-6 space-y-4">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="pill pill-brand">{ev.category || "Seminar"}</span>
                    <span className="pill pill-neutral">{ev.format || "Offline"}</span>
                    <span className="pill pill-positive">Gratis</span>
                    <span className="font-mono-num text-xs font-semibold text-[#475569]">
                      {ev.registeredCount ?? 0} / {ev.quota} peserta
                    </span>
                  </div>
                  <h2 className="text-lg font-extrabold text-[#131822]">{ev.title}</h2>
                  <p className="text-xs text-[#475569]">
                    {formatIndonesianDate(ev.eventDate)} · {ev.startTime} - {ev.endTime} WIB ·{" "}
                    {ev.locationName} · Narasumber: <strong className="text-[#1E293B]">{ev.speakerName}</strong>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <Link
                    href={`/acara/${encodeURIComponent(ev.slug)}`}
                    target="_blank"
                    className="btn-glass !min-h-[40px] !px-3 !text-xs"
                  >
                    <IconExternalLink size={14} />
                    <span>Halaman Publik</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingEvent(ev);
                      setAiDraft(null);
                      setEventModalOpen(true);
                    }}
                    className="btn-glass !min-h-[40px] !px-3 !text-xs"
                  >
                    <IconEdit size={14} />
                    <span>Ubah</span>
                  </button>
                  {canDelete && (ev.registeredCount ?? 0) === 0 && (
                    <button
                      type="button"
                      disabled={busyEventId === ev.id}
                      onClick={() => handleDeleteEvent(ev)}
                      aria-label={`Hapus kegiatan ${ev.title}`}
                      className="btn-danger !min-h-[40px] !px-3 !text-xs"
                    >
                      <IconTrash size={14} />
                    </button>
                  )}
                  <Link
                    href={`/staf/acara/${encodeURIComponent(ev.id)}`}
                    className="btn-primary !min-h-[40px] !px-3.5 !text-xs"
                  >
                    <span>Kelola Peserta</span>
                    <IconArrowRight size={14} />
                  </Link>
                </div>
              </div>

              {/* Gate Switches Row */}
              <div className="grid grid-cols-1 gap-3 border-t border-[#E2E8F0] pt-4 sm:grid-cols-3">
                <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
                  <div>
                    <div className="text-xs font-bold text-[#131822]">Pendaftaran Publik</div>
                    <div className="text-xs text-[#64748B]">
                      {ev.isRegistrationOpen ? "Dibuka" : "Ditutup"}
                    </div>
                  </div>
                  <LiquidSwitch
                    checked={Boolean(ev.isRegistrationOpen)}
                    disabled={busyEventId === ev.id}
                    onChange={(val) => handleToggleGate(ev.id, "isRegistrationOpen", val)}
                    label={`Pendaftaran publik untuk ${ev.title}`}
                  />
                </div>

                <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
                  <div>
                    <div className="text-xs font-bold text-[#131822]">Gerbang Check-In</div>
                    <div className="text-xs text-[#64748B]">
                      {ev.isCheckinOpen ? "Dibuka" : "Terkunci"}
                    </div>
                  </div>
                  <LiquidSwitch
                    checked={Boolean(ev.isCheckinOpen)}
                    disabled={busyEventId === ev.id}
                    onChange={(val) => handleToggleGate(ev.id, "isCheckinOpen", val)}
                    label={`Gerbang Check-In untuk ${ev.title}`}
                  />
                </div>

                <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3.5 py-2.5">
                  <div>
                    <div className="text-xs font-bold text-[#131822]">Gerbang Check-Out</div>
                    <div className="text-xs text-[#64748B]">
                      {ev.isCheckoutOpen ? "Dibuka" : "Terkunci"}
                    </div>
                  </div>
                  <LiquidSwitch
                    checked={Boolean(ev.isCheckoutOpen)}
                    disabled={busyEventId === ev.id}
                    onChange={(val) => handleToggleGate(ev.id, "isCheckoutOpen", val)}
                    label={`Gerbang Check-Out untuk ${ev.title}`}
                  />
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="btn-glass"
          >
            Sebelumnya
          </button>
          <span className="font-mono-num text-sm font-semibold text-[#475569]">
            Halaman {page} dari {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="btn-glass"
          >
            Berikutnya
          </button>
        </div>
      )}

      <EventManagerModal
        isOpen={eventModalOpen}
        onClose={() => setEventModalOpen(false)}
        editingEvent={editingEvent}
        signers={signers}
        initialDraft={aiDraft}
        onSaved={() => {
          setBanner({
            tone: "positive",
            text: editingEvent
              ? "Perubahan kegiatan berhasil disimpan."
              : "Kegiatan baru berhasil diterbitkan ke katalog.",
          });
          loadEvents();
        }}
      />

      <AiEventAssistantModal
        isOpen={aiModalOpen}
        onClose={() => setAiModalOpen(false)}
        events={events}
        defaultEventId={aiDefaultEventId}
        defaultMode={aiDefaultMode}
        onApplyCopy={({ title, description }) => {
          setEditingEvent(null);
          setAiDraft({ title, description });
          setEventModalOpen(true);
        }}
      />
    </div>
  );
}
