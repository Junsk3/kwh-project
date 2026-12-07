"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { BureauEvent } from "@/lib/types";
import { fetchPublicEventsCatalog } from "@/lib/db-service";
import { formatIndonesianDate } from "@/lib/ui-labels";
import { PublicLayout } from "@/components/layouts/PublicLayout";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  IconArrowRight,
  IconCalendar,
  IconClock,
  IconMapPin,
  IconSearch,
  IconTicket,
  IconUser,
} from "@/components/ui/Icons";

const CATEGORIES = ["Semua", "Seminar", "Workshop", "Pelatihan", "Lomba", "Expo", "Meetup"];
const FORMATS = ["Semua", "Offline", "Online", "Hybrid"];

export default function PublicEventsCatalogPage() {
  const [events, setEvents] = useState<BureauEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchInput, setSearchInput] = useState("");
  const [activeQuery, setActiveQuery] = useState("");
  const [category, setCategory] = useState("Semua");
  const [format, setFormat] = useState("Semua");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await fetchPublicEventsCatalog({
      q: activeQuery || undefined,
      category,
      format,
      page,
      limit: 9,
    });
    if (!res.ok || !res.data) {
      setErrorMsg(res.message || "Gagal memuat daftar kegiatan.");
      setEvents([]);
    } else {
      setEvents(res.data.items);
      setTotalPages(res.data.totalPages);
      setTotal(res.data.total);
    }
    setLoading(false);
  }, [activeQuery, category, format, page]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setActiveQuery(searchInput.trim());
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
        {/* Clean Institutional Hero */}
        <section className="surface-solid p-6 sm:p-8 lg:p-10">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#93C5FD] bg-[#EBF3FC] px-3.5 py-1 text-xs font-bold text-[#003366]">
                Biro Pengelolaan Kewirausahaan · Universitas Mercu Buana
              </div>
              <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-[#131822] sm:text-3xl lg:text-4xl">
                Katalog Kegiatan Kewirausahaan
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-[#475569] sm:text-base">
                Temukan seminar, workshop, pelatihan bisnis, dan expo resmi kampus. Seluruh kegiatan terbuka gratis untuk mahasiswa dengan e-tiket dan e-sertifikat terverifikasi.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Link href="/tiket" className="btn-glass">
                <IconTicket size={16} />
                <span>Cek E-Tiket Saya</span>
              </Link>
              <Link href="/verify" className="btn-glass">
                <span>Verifikasi Sertifikat</span>
              </Link>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="mt-6 border-t border-[#E2E8F0] pt-6 space-y-4">
            <form
              onSubmit={handleSearchSubmit}
              className="flex flex-col gap-3 sm:flex-row"
            >
              <div className="relative flex-1">
                <IconSearch
                  size={16}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B]"
                />
                <input
                  id="catalog-search"
                  name="q"
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Cari judul kegiatan, narasumber, atau lokasi ruangan..."
                  aria-label="Cari kegiatan kewirausahaan"
                  className="field !pl-10"
                />
              </div>
              <select
                id="catalog-format"
                name="format"
                value={format}
                onChange={(e) => {
                  setFormat(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter format pelaksanaan"
                className="field sm:w-44 shrink-0"
              >
                {FORMATS.map((f) => (
                  <option key={f} value={f}>
                    {f === "Semua" ? "Semua Format" : `Format: ${f}`}
                  </option>
                ))}
              </select>
              <button type="submit" className="btn-primary shrink-0">
                Cari Kegiatan
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter kategori">
              {CATEGORIES.map((cat) => {
                const selected = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setCategory(cat);
                      setPage(1);
                    }}
                    aria-pressed={selected}
                    className={`min-h-[44px] rounded-full px-4 text-xs font-semibold transition-colors ${
                      selected
                        ? "bg-[#003366] text-white"
                        : "border border-[#CBD5E1] bg-[#F8FAFC] text-[#3F4A5A] hover:border-[#003366] hover:text-[#003366]"
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Results Info */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#475569]">
          <span>
            Menampilkan <strong className="text-[#131822]">{events.length}</strong> dari{" "}
            <strong className="text-[#131822]">{total}</strong> kegiatan tersedia
          </span>
          {(activeQuery || category !== "Semua" || format !== "Semua") && (
            <button
              type="button"
              onClick={() => {
                setSearchInput("");
                setActiveQuery("");
                setCategory("Semua");
                setFormat("Semua");
                setPage(1);
              }}
              className="text-xs font-semibold text-[#0056A3] hover:underline"
            >
              Atur ulang pencarian
            </button>
          )}
        </div>

        {/* Catalog Grid */}
        {loading ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="surface-solid h-72 animate-pulse p-6 space-y-4"
              >
                <div className="h-5 w-24 rounded-full bg-[#E2E8F0]" />
                <div className="h-6 w-4/5 rounded bg-[#E2E8F0]" />
                <div className="h-4 w-full rounded bg-[#F1F5F9]" />
                <div className="h-4 w-2/3 rounded bg-[#F1F5F9]" />
              </div>
            ))}
          </div>
        ) : errorMsg ? (
          <div className="surface-solid border-[#FCA5A5] bg-[#FFEDEA] p-6 text-sm text-[#831C1E]">
            {errorMsg}
          </div>
        ) : events.length === 0 ? (
          <div className="surface-solid p-8">
            <EmptyState
              icon={<IconCalendar size={24} />}
              title="Belum Ada Kegiatan yang Sesuai"
              description="Belum ada jadwal kegiatan yang cocok dengan filter pencarian saat ini. Silakan periksa kembali secara berkala untuk agenda terbaru Biro Kewirausahaan."
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {events.map((ev) => {
              const registered = ev.registeredCount ?? 0;
              const quota = Math.max(1, ev.quota);
              const remaining = ev.remainingQuota ?? Math.max(0, quota - registered);
              const pct = Math.min(100, Math.round((registered / quota) * 100));
              const isFull = remaining <= 0 || ev.isRegistrationOpen === false;

              return (
                <article
                  key={ev.id}
                  className="surface-solid flex flex-col justify-between p-6 transition-shadow hover:shadow-md"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="pill pill-brand">{ev.category || "Seminar"}</span>
                        <span className="pill pill-neutral">{ev.format || "Offline"}</span>
                      </div>
                      <span className="pill pill-positive">Gratis</span>
                    </div>

                    <h2 className="mt-3.5 text-lg font-extrabold leading-snug text-[#131822]">
                      {ev.title}
                    </h2>

                    {ev.description && (
                      <p className="mt-2 line-clamp-2 text-sm text-[#475569]">
                        {ev.description}
                      </p>
                    )}

                    <dl className="mt-4 space-y-2 text-xs text-[#3F4A5A]">
                      <div className="flex items-center gap-2">
                        <IconCalendar size={15} className="shrink-0 text-[#0056A3]" />
                        <dt className="sr-only">Tanggal</dt>
                        <dd className="font-semibold text-[#1E293B]">
                          {formatIndonesianDate(ev.eventDate)}
                        </dd>
                      </div>
                      <div className="flex items-center gap-2">
                        <IconClock size={15} className="shrink-0 text-[#0056A3]" />
                        <dt className="sr-only">Waktu</dt>
                        <dd className="font-mono-num">
                          {ev.startTime} - {ev.endTime} WIB
                        </dd>
                      </div>
                      <div className="flex items-center gap-2">
                        <IconMapPin size={15} className="shrink-0 text-[#0056A3]" />
                        <dt className="sr-only">Lokasi</dt>
                        <dd className="truncate">{ev.locationName}</dd>
                      </div>
                      <div className="flex items-center gap-2">
                        <IconUser size={15} className="shrink-0 text-[#0056A3]" />
                        <dt className="sr-only">Narasumber</dt>
                        <dd className="truncate">
                          {ev.speakerName}
                          {ev.speakerRole ? ` · ${ev.speakerRole}` : ""}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="mt-5 border-t border-[#E2E8F0] pt-4 space-y-3">
                    <div>
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="text-[#475569]">Kuota Peserta</span>
                        <span className="font-mono-num text-[#003366]">
                          {registered} / {ev.quota} ({remaining} kursi tersisa)
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                        <div
                          className={`h-full rounded-full ${
                            isFull ? "bg-[#B91C1C]" : "bg-[#0056A3]"
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <Link
                      href={`/acara/${encodeURIComponent(ev.slug)}`}
                      className={`${
                        isFull ? "btn-glass" : "btn-primary"
                      } w-full`}
                    >
                      <span>{isFull ? "Lihat Detail Kegiatan" : "Daftar Sekarang"}</span>
                      <IconArrowRight size={15} />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="btn-glass"
            >
              Sebelumnya
            </button>
            <span className="font-mono-num text-sm font-semibold text-[#3F4A5A]">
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
      </div>
    </PublicLayout>
  );
}
