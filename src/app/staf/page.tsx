"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { BureauEvent, InternLogbook, InternTask, PaginatedResponse } from "@/lib/types";
import { apiFetchJson } from "@/lib/db-service";
import { formatIndonesianDate } from "@/lib/ui-labels";
import { useWorkspaceSession } from "@/components/layouts/SessionContext";
import {
  IconArrowRight,
  IconCalendar,
  IconClipboard,
  IconKanban,
  IconQr,
  IconUsers,
} from "@/components/ui/Icons";

export default function StaffOverviewPage() {
  const { session } = useWorkspaceSession();
  const [events, setEvents] = useState<BureauEvent[]>([]);
  const [totalEvents, setTotalEvents] = useState(0);
  const [totalTasks, setTotalTasks] = useState(0);
  const [reviewTasks, setReviewTasks] = useState(0);
  const [pendingLogbooks, setPendingLogbooks] = useState(0);
  const [activeInterns, setActiveInterns] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setLoadError(null);
      const [evRes, taskRes, lbRes, dirRes] = await Promise.all([
        apiFetchJson<{ ok: boolean; data: PaginatedResponse<BureauEvent> }>(
          "/api/staf/events?limit=5"
        ),
        apiFetchJson<{ ok: boolean; data: PaginatedResponse<InternTask> }>(
          "/api/magang/tasks?limit=100"
        ),
        apiFetchJson<{ ok: boolean; data: PaginatedResponse<InternLogbook> }>(
          "/api/magang/logbooks?reviewStatus=PENDING&limit=1"
        ),
        apiFetchJson<{ ok: boolean; interns: unknown[] }>("/api/staf/directory"),
      ]);
      if (!active) return;

      const failedMessages: string[] = [];
      if (evRes.ok && evRes.data?.data) {
        setEvents(evRes.data.data.items);
        setTotalEvents(evRes.data.data.total);
      } else {
        failedMessages.push("kegiatan");
      }
      if (taskRes.ok && taskRes.data?.data) {
        setTotalTasks(taskRes.data.data.total);
        setReviewTasks(
          taskRes.data.data.items.filter((t) => t.status === "IN_REVIEW").length
        );
      } else {
        failedMessages.push("tugas");
      }
      if (lbRes.ok && lbRes.data?.data) {
        setPendingLogbooks(lbRes.data.data.total);
      } else {
        failedMessages.push("logbook");
      }
      if (dirRes.ok && dirRes.data?.interns) {
        setActiveInterns(dirRes.data.interns.length);
      } else {
        failedMessages.push("direktori magang");
      }
      if (failedMessages.length > 0) {
        setLoadError(
          `Sebagian data operasional (${failedMessages.join(", ")}) gagal dimuat. Muat ulang halaman untuk mencoba lagi.`
        );
      }
      setLoading(false);
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#131822]">
            Ringkasan Operasional Biro
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Selamat bertugas, <strong className="text-[#131822]">{session?.fullName}</strong>. Pantau jadwal acara, progres tugas magang, dan antrean paraf logbook hari ini.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/staf/acara" className="btn-primary">
            <IconCalendar size={16} />
            <span>Kelola Kegiatan</span>
          </Link>
          <Link href="/scanner" className="btn-glass">
            <IconQr size={16} />
            <span>Buka Posko & Proyektor</span>
          </Link>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-[#FCA5A5] bg-[#FFEDEA] px-4 py-3 text-xs font-semibold text-[#831C1E]"
        >
          {loadError}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link href="/staf/acara" className="surface-solid p-5 hover:border-[#0056A3] transition-colors">
          <div className="flex items-center justify-between text-xs font-bold text-[#64748B]">
            <span>Total Kegiatan Biro</span>
            <IconCalendar size={16} className="text-[#0056A3]" />
          </div>
          <div className="mt-2 font-mono-num text-3xl font-extrabold text-[#131822]">
            {loading ? "..." : totalEvents}
          </div>
          <div className="mt-1 text-xs text-[#475569]">Semua acara terbuka gratis</div>
        </Link>

        <Link href="/staf/tugas" className="surface-solid p-5 hover:border-[#0056A3] transition-colors">
          <div className="flex items-center justify-between text-xs font-bold text-[#64748B]">
            <span>Tugas Menunggu Review</span>
            <IconKanban size={16} className="text-[#B45309]" />
          </div>
          <div className="mt-2 font-mono-num text-3xl font-extrabold text-[#B45309]">
            {loading ? "..." : reviewTasks}
          </div>
          <div className="mt-1 text-xs text-[#475569]">
            Dari total {totalTasks} tugas tim magang
          </div>
        </Link>

        <Link href="/staf/logbook" className="surface-solid p-5 hover:border-[#0056A3] transition-colors">
          <div className="flex items-center justify-between text-xs font-bold text-[#64748B]">
            <span>Logbook Belum Diparaf</span>
            <IconClipboard size={16} className="text-[#003366]" />
          </div>
          <div className="mt-2 font-mono-num text-3xl font-extrabold text-[#003366]">
            {loading ? "..." : pendingLogbooks}
          </div>
          <div className="mt-1 text-xs text-[#475569]">Siap ditinjau & diparaf massal</div>
        </Link>

        <div className="surface-solid p-5">
          <div className="flex items-center justify-between text-xs font-bold text-[#64748B]">
            <span>Mahasiswa Magang Aktif</span>
            <IconUsers size={16} className="text-[#047857]" />
          </div>
          <div className="mt-2 font-mono-num text-3xl font-extrabold text-[#047857]">
            {loading ? "..." : activeInterns}
          </div>
          <div className="mt-1 text-xs text-[#475569]">Terverifikasi oleh admin utama</div>
        </div>
      </div>

      {/* Recent Events */}
      <section className="surface-solid overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
          <h2 className="text-base font-extrabold text-[#131822]">
            Agenda Kegiatan Terbaru
          </h2>
          <Link
            href="/staf/acara"
            className="inline-flex items-center gap-1 text-xs font-bold text-[#0056A3] hover:underline"
          >
            <span>Lihat Semua</span>
            <IconArrowRight size={14} />
          </Link>
        </div>

        {loading ? (
          <div className="p-6 text-sm text-[#475569]">Memuat daftar acara...</div>
        ) : events.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm text-[#475569]">
              Belum ada kegiatan yang diterbitkan. Mulai buat agenda pertama Biro Kewirausahaan.
            </p>
            <Link href="/staf/acara" className="btn-primary">
              Terbitkan Kegiatan Pertama
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {events.map((ev) => (
              <div
                key={ev.id}
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between hover:bg-[#F8FAFC]"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="pill pill-brand">{ev.category || "Seminar"}</span>
                    <span className="text-xs font-semibold text-[#64748B]">
                      {formatIndonesianDate(ev.eventDate)} · {ev.startTime} - {ev.endTime} WIB
                    </span>
                  </div>
                  <div className="mt-1 truncate text-sm font-bold text-[#131822]">
                    {ev.title}
                  </div>
                  <div className="text-xs text-[#475569]">
                    {ev.locationName} · {ev.registeredCount ?? 0} / {ev.quota} peserta
                  </div>
                </div>
                <Link
                  href={`/staf/acara/${encodeURIComponent(ev.id)}`}
                  className="btn-glass !text-xs shrink-0"
                >
                  <span>Kelola Peserta & Gerbang</span>
                  <IconArrowRight size={14} />
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
