"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { InternLogbook, InternProfile, PaginatedResponse } from "@/lib/types";
import { apiFetchJson } from "@/lib/db-service";
import {
  formatDayType,
  formatIndonesianDate,
  formatLogbookStatus,
} from "@/lib/ui-labels";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  IconCheck,
  IconClipboard,
  IconDownload,
  IconExternalLink,
  IconRefresh,
} from "@/components/ui/Icons";

export default function StaffLogbookReviewPage() {
  const [logs, setLogs] = useState<InternLogbook[]>([]);
  const [totalLogs, setTotalLogs] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [interns, setInterns] = useState<InternProfile[]>([]);
  const [internFilter, setInternFilter] = useState("");
  const [monthFilter, setMonthFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("PENDING");

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [mentorNote, setMentorNote] = useState("");
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [banner, setBanner] = useState<{ tone: "positive" | "negative"; text: string } | null>(
    null
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    const qs = new URLSearchParams({ page: String(page), limit: "25" });
    if (internFilter) qs.set("internId", internFilter);
    if (monthFilter) qs.set("month", monthFilter);
    if (statusFilter && statusFilter !== "ALL") qs.set("reviewStatus", statusFilter);

    const [lbRes, dirRes] = await Promise.all([
      apiFetchJson<{ ok: boolean; data: PaginatedResponse<InternLogbook> }>(
        `/api/magang/logbooks?${qs.toString()}`
      ),
      apiFetchJson<{ ok: boolean; interns: InternProfile[] }>("/api/staf/directory"),
    ]);

    if (lbRes.ok && lbRes.data?.data) {
      setLogs(lbRes.data.data.items);
      setTotalLogs(lbRes.data.data.total);
      setTotalPages(lbRes.data.data.totalPages);
      setSelectedIds([]);
    } else {
      setBanner({
        tone: "negative",
        text: lbRes.message || "Gagal memuat catatan logbook mahasiswa magang.",
      });
    }

    if (dirRes.ok && dirRes.data?.interns) {
      setInterns(dirRes.data.interns);
    }
    setLoading(false);
  }, [page, internFilter, monthFilter, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const internMap = useMemo(() => {
    const map: Record<string, InternProfile> = {};
    for (const item of interns) {
      map[item.id] = item;
    }
    return map;
  }, [interns]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === logs.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(logs.map((l) => l.id));
    }
  };

  const handleBatchParaf = async (reviewStatus: "APPROVED" | "REVISION") => {
    if (selectedIds.length === 0) return;
    setProcessing(true);
    setBanner(null);

    const res = await apiFetchJson<{ ok: boolean; message?: string }>(
      "/api/staf/logbooks/paraf",
      {
        method: "POST",
        body: JSON.stringify({
          logbookIds: selectedIds,
          reviewStatus,
          mentorNote: mentorNote.trim() || undefined,
        }),
      }
    );
    setProcessing(false);

    if (!res.ok) {
      setBanner({
        tone: "negative",
        text: res.message || "Gagal memperbarui status paraf logbook.",
      });
      return;
    }

    setMentorNote("");
    setBanner({
      tone: "positive",
      text:
        reviewStatus === "APPROVED"
          ? `${selectedIds.length} catatan logbook berhasil disetujui dan diparaf.`
          : `${selectedIds.length} catatan logbook dikembalikan untuk revisi.`,
    });
    await loadData();
  };

  const handleExportExcel = async () => {
    if (!internFilter) {
      setBanner({
        tone: "negative",
        text: "Pilih satu mahasiswa magang pada filter terlebih dahulu untuk mengunduh logbook Excel.",
      });
      return;
    }

    setExporting(true);
    setBanner(null);
    try {
      const qs = new URLSearchParams({ internId: internFilter });
      if (monthFilter) qs.set("month", monthFilter);

      const res = await fetch(`/api/magang/logbooks/export?${qs.toString()}`, {
        method: "GET",
        credentials: "same-origin",
      });

      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setBanner({
          tone: "negative",
          text: json?.message || "Gagal menyiapkan berkas Excel logbook.",
        });
        return;
      }

      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") || "";
      const match = disposition.match(/filename="([^"]+)"/i);
      const selectedIntern = internMap[internFilter];
      const fallbackName = `Logbook_${selectedIntern?.nim || "Magang"}_${monthFilter || "Semua"}.xlsx`;
      const filename = match?.[1] || fallbackName;

      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);

      setBanner({
        tone: "positive",
        text: `Berkas ${filename} berhasil diunduh.`,
      });
    } catch {
      setBanner({
        tone: "negative",
        text: "Koneksi terputus saat mengunduh berkas Excel.",
      });
    } finally {
      setExporting(false);
    }
  };

  const handleOpenProof = async (storagePath: string) => {
    const res = await apiFetchJson<{ ok: boolean; signedUrl: string }>(
      `/api/storage/upload-url?path=${encodeURIComponent(storagePath)}`
    );
    if (res.ok && res.data?.signedUrl) {
      window.open(res.data.signedUrl, "_blank", "noopener,noreferrer");
    } else {
      setBanner({
        tone: "negative",
        text: res.message || "Berkas bukti tidak dapat dibuka saat ini.",
      });
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#131822]">
            Verifikasi & Paraf Logbook Magang
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Tinjau aktivitas harian mahasiswa magang, periksa berkas dokumentasi, berikan paraf persetujuan, atau unduh rekap resmi dalam format Excel.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={!internFilter || exporting}
            onClick={handleExportExcel}
            title={
              internFilter
                ? "Unduh logbook mahasiswa terpilih dalam format Excel (.xlsx)"
                : "Pilih mahasiswa magang pada filter untuk mengunduh Excel"
            }
            className="btn-glass"
          >
            <IconDownload size={16} />
            <span>{exporting ? "Menyiapkan..." : "Unduh Excel (.xlsx)"}</span>
          </button>
          <button
            type="button"
            onClick={loadData}
            className="btn-glass"
          >
            <IconRefresh size={16} />
            <span>Muat Ulang</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <section className="surface-solid space-y-3 p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="rev-intern" className="mb-1 block text-xs font-bold text-[#1E293B]">
              Mahasiswa Magang
            </label>
            <select
              id="rev-intern"
              value={internFilter}
              onChange={(e) => {
                setInternFilter(e.target.value);
                setPage(1);
              }}
              className="field"
            >
              <option value="">Semua Mahasiswa Magang</option>
              {interns.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.fullName} ({i.nim})
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label htmlFor="rev-month" className="block text-xs font-bold text-[#1E293B]">
                Filter Bulan (Opsional)
              </label>
              {monthFilter && (
                <button
                  type="button"
                  onClick={() => {
                    setMonthFilter("");
                    setPage(1);
                  }}
                  className="text-xs font-semibold text-[#0056A3] hover:underline"
                >
                  Semua Bulan
                </button>
              )}
            </div>
            <input
              id="rev-month"
              type="month"
              value={monthFilter}
              onChange={(e) => {
                setMonthFilter(e.target.value);
                setPage(1);
              }}
              className="field font-mono-num"
            />
          </div>

          <div>
            <label htmlFor="rev-status" className="mb-1 block text-xs font-bold text-[#1E293B]">
              Status Tinjauan
            </label>
            <select
              id="rev-status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="field"
            >
              <option value="PENDING">Menunggu Paraf</option>
              <option value="REVISION">Perlu Revisi</option>
              <option value="APPROVED">Sudah Diparaf</option>
              <option value="ALL">Semua Status</option>
            </select>
          </div>
        </div>
        {!internFilter && (
          <p className="text-xs text-[#64748B]">
            Tip: Pilih satu mahasiswa magang di atas untuk mengaktifkan tombol <strong>Unduh Excel (.xlsx)</strong>.
          </p>
        )}
      </section>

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

      {/* Batch Action Bar */}
      <section className="surface-solid p-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex-1">
          <input
            type="text"
            value={mentorNote}
            onChange={(e) => setMentorNote(e.target.value)}
            placeholder="Catatan pembimbing opsional untuk baris logbook yang dicentang..."
            aria-label="Catatan pembimbing"
            className="field"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-[#475569] px-1">
            {selectedIds.length} dipilih dari {totalLogs} catatan
          </span>
          <button
            type="button"
            disabled={selectedIds.length === 0 || processing}
            onClick={() => handleBatchParaf("REVISION")}
            className="btn-danger"
          >
            Minta Revisi
          </button>
          <button
            type="button"
            disabled={selectedIds.length === 0 || processing}
            onClick={() => handleBatchParaf("APPROVED")}
            className="btn-primary"
          >
            <IconCheck size={16} />
            <span>Paraf Disetujui</span>
          </button>
        </div>
      </section>

      {/* Logbook Table */}
      <section className="surface-solid overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm font-semibold text-[#003366]">
            Memuat catatan logbook...
          </div>
        ) : logs.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={<IconClipboard size={24} />}
              title="Tidak Ada Logbook pada Filter Ini"
              description="Ubah filter bulan, mahasiswa, atau status tinjauan untuk melihat catatan lainnya."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-bold uppercase text-[#475569]">
                <tr>
                  <th className="w-12 px-4 py-3.5">
                    <input
                      type="checkbox"
                      aria-label="Pilih semua logbook"
                      checked={logs.length > 0 && selectedIds.length === logs.length}
                      onChange={toggleSelectAll}
                      className="h-4 w-4 rounded border-[#94A3B8]"
                    />
                  </th>
                  <th className="px-4 py-3.5">Mahasiswa</th>
                  <th className="px-4 py-3.5">Tanggal & Jam</th>
                  <th className="px-4 py-3.5">Uraian Aktivitas</th>
                  <th className="px-4 py-3.5">Bukti</th>
                  <th className="px-4 py-3.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {logs.map((log) => {
                  const intern = internMap[log.internId];
                  const statusInfo = formatLogbookStatus(log.reviewStatus);
                  const checked = selectedIds.includes(log.id);
                  return (
                    <tr
                      key={log.id}
                      className={`align-top ${
                        checked ? "bg-[#EBF3FC]/50" : "hover:bg-[#F8FAFC]"
                      }`}
                    >
                      <td className="px-4 py-3.5">
                        <input
                          type="checkbox"
                          aria-label={`Pilih logbook tanggal ${log.logDate}`}
                          checked={checked}
                          onChange={() => toggleSelect(log.id)}
                          className="h-4 w-4 rounded border-[#94A3B8]"
                        />
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="font-bold text-[#131822]">
                          {log.internName || intern?.fullName || "Mahasiswa Magang"}
                        </div>
                        <div className="font-mono-num text-xs text-[#64748B]">
                          {log.internNim || intern?.nim || "-"}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="font-semibold text-[#131822]">
                          {formatIndonesianDate(log.logDate)}
                        </div>
                        <div className="font-mono-num text-xs text-[#64748B]">
                          {log.timeIn && log.timeOut
                            ? `${log.timeIn} - ${log.timeOut}`
                            : formatDayType(log.dayType)}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 max-w-md">
                        <p className="whitespace-pre-line text-sm text-[#1E293B]">
                          {log.completedActivities}
                        </p>
                        {log.blockers && (
                          <p className="mt-1 text-xs text-[#64748B]">
                            Kendala: {log.blockers}
                          </p>
                        )}
                        {log.mentorNote && (
                          <p className="mt-1.5 text-xs font-medium text-[#003366]">
                            Catatan: {log.mentorNote}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {log.proofStoragePath ? (
                          <button
                            type="button"
                            onClick={() => handleOpenProof(log.proofStoragePath!)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0056A3] hover:underline"
                          >
                            <IconExternalLink size={14} />
                            <span>Buka Berkas</span>
                          </button>
                        ) : (
                          <span className="text-xs text-[#94A3B8]">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className={`pill ${statusInfo.pillClass}`}>
                          {statusInfo.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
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
    </div>
  );
}
