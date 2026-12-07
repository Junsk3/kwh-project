"use client";

import React, { useCallback, useEffect, useState } from "react";
import { InternLogbook, PaginatedResponse } from "@/lib/types";
import { apiFetchJson, uploadLogbookProofFile } from "@/lib/db-service";
import { getWibDateString } from "@/lib/api-utils";
import {
  formatDayType,
  formatIndonesianDate,
  formatLogbookStatus,
} from "@/lib/ui-labels";
import { useWorkspaceSession } from "@/components/layouts/SessionContext";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  IconClipboard,
  IconDownload,
  IconEdit,
  IconExternalLink,
  IconPlus,
  IconTrash,
  IconUpload,
} from "@/components/ui/Icons";

export function InternLogbookManager() {
  const { session } = useWorkspaceSession();
  const [logs, setLogs] = useState<InternLogbook[]>([]);
  const [loading, setLoading] = useState(true);
  const [monthFilter, setMonthFilter] = useState(() => getWibDateString().slice(0, 7));
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalLogs, setTotalLogs] = useState(0);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [logDate, setLogDate] = useState(() => getWibDateString());
  const [dayType, setDayType] = useState<"WORK" | "WFH" | "OFF" | "LEAVE">("WORK");
  const [timeIn, setTimeIn] = useState("08:00");
  const [timeOut, setTimeOut] = useState("16:00");
  const [completedActivities, setCompletedActivities] = useState("");
  const [blockers, setBlockers] = useState("");
  const [proofStoragePath, setProofStoragePath] = useState<string | null>(null);
  const [proofLabel, setProofLabel] = useState<string>("");

  const [uploadingProof, setUploadingProof] = useState(false);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const qs = new URLSearchParams({ page: String(page), limit: "31" });
    if (monthFilter && monthFilter !== "ALL") qs.set("month", monthFilter);

    const res = await apiFetchJson<{ ok: boolean; data: PaginatedResponse<InternLogbook> }>(
      `/api/magang/logbooks?${qs.toString()}`
    );
    if (!res.ok || !res.data?.data) {
      setErrorMsg(res.message || "Gagal memuat catatan logbook.");
      setLogs([]);
      setTotalLogs(0);
      setTotalPages(1);
    } else {
      setLogs(res.data.data.items);
      setTotalLogs(res.data.data.total);
      setTotalPages(res.data.data.totalPages);
    }
    setLoading(false);
  }, [monthFilter, page]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const resetForm = () => {
    setEditingId(null);
    setLogDate(getWibDateString());
    setDayType("WORK");
    setTimeIn("08:00");
    setTimeOut("16:00");
    setCompletedActivities("");
    setBlockers("");
    setProofStoragePath(null);
    setProofLabel("");
  };

  const handleUploadProof = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingProof(true);
    setErrorMsg(null);
    const uploadRes = await uploadLogbookProofFile(file, session?.nipOrNim || "intern");
    setUploadingProof(false);

    if (!uploadRes.ok || !uploadRes.storagePath) {
      setErrorMsg(uploadRes.message || "Gagal mengunggah berkas bukti.");
      return;
    }

    setProofStoragePath(uploadRes.storagePath);
    setProofLabel(file.name);
    e.target.value = "";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setNotice(null);

    if (!completedActivities.trim()) {
      setErrorMsg("Uraian kegiatan harian wajib diisi.");
      return;
    }

    setSaving(true);
    const payload = {
      ...(editingId ? { id: editingId } : {}),
      logDate,
      dayType,
      timeIn: dayType === "OFF" || dayType === "LEAVE" ? "" : timeIn,
      timeOut: dayType === "OFF" || dayType === "LEAVE" ? "" : timeOut,
      completedActivities: completedActivities.trim(),
      blockers: blockers.trim(),
      proofStoragePath,
    };

    const res = await apiFetchJson<{ ok: boolean; message?: string }>(
      "/api/magang/logbooks",
      {
        method: editingId ? "PATCH" : "POST",
        body: JSON.stringify(payload),
      }
    );
    setSaving(false);

    if (!res.ok) {
      setErrorMsg(res.message || "Gagal menyimpan catatan logbook.");
      return;
    }

    setNotice(
      res.message ||
        (editingId
          ? "Perubahan logbook berhasil disimpan."
          : "Catatan logbook berhasil ditambahkan.")
    );
    resetForm();
    await loadLogs();
  };

  const startEdit = (log: InternLogbook) => {
    setEditingId(log.id);
    setLogDate(log.logDate);
    setDayType((log.dayType as "WORK" | "WFH" | "OFF" | "LEAVE") || "WORK");
    setTimeIn(log.timeIn || "08:00");
    setTimeOut(log.timeOut || "16:00");
    setCompletedActivities(log.completedActivities);
    setBlockers(log.blockers || "");
    setProofStoragePath(log.proofStoragePath || null);
    setProofLabel(log.proofStoragePath ? "Lampiran tersimpan" : "");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDelete = async (logId: string) => {
    setErrorMsg(null);
    setNotice(null);
    const res = await apiFetchJson<{ ok: boolean; message?: string }>(
      `/api/magang/logbooks?id=${encodeURIComponent(logId)}`,
      { method: "DELETE" }
    );
    if (!res.ok) {
      setErrorMsg(res.message || "Gagal menghapus baris logbook.");
      return;
    }
    setNotice("Baris logbook berhasil dihapus.");
    await loadLogs();
  };

  const handleOpenProof = async (storagePath: string) => {
    setErrorMsg(null);
    const res = await apiFetchJson<{ ok: boolean; signedUrl: string }>(
      `/api/storage/upload-url?path=${encodeURIComponent(storagePath)}`
    );
    if (res.ok && res.data?.signedUrl) {
      window.open(res.data.signedUrl, "_blank", "noopener,noreferrer");
    } else {
      setErrorMsg(res.message || "Berkas bukti tidak dapat dibuka saat ini.");
    }
  };

  const handleExportXlsx = async () => {
    if (!session) return;
    setExporting(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const qs = new URLSearchParams();
      if (monthFilter && monthFilter !== "ALL") qs.set("month", monthFilter);
      const res = await fetch(`/api/magang/logbooks/export?${qs.toString()}`, {
        method: "GET",
        credentials: "include",
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        setErrorMsg(
          errJson?.message || "Gagal menyiapkan berkas Excel (.xlsx) logbook."
        );
        return;
      }

      const blob = await res.blob();
      const cd = res.headers.get("Content-Disposition") || "";
      const match = cd.match(/filename="([^"]+)"/i);
      const fileName = match?.[1] || `Logbook_Magang_${session.nipOrNim || "UMB"}.xlsx`;

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setNotice(`Berkas ${fileName} berhasil diunduh.`);
    } catch {
      setErrorMsg("Koneksi terputus saat mengunduh berkas Excel logbook.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#131822]">
            Logbook Harian Magang
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Catat aktivitas harian Anda beserta bukti dokumentasi agar pembimbing dapat meninjau dan memberikan paraf.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            id="intern-logbook-month"
            name="month"
            type="month"
            aria-label="Filter bulan logbook"
            value={monthFilter === "ALL" ? "" : monthFilter}
            onChange={(e) => {
              setMonthFilter(e.target.value || "ALL");
              setPage(1);
            }}
            className="field !w-auto font-mono-num"
          />
          {monthFilter !== "ALL" && (
            <button
              type="button"
              onClick={() => {
                setMonthFilter("ALL");
                setPage(1);
              }}
              className="btn-glass !text-xs"
            >
              Semua Bulan
            </button>
          )}
          <button
            type="button"
            onClick={handleExportXlsx}
            disabled={exporting || logs.length === 0}
            className="btn-glass"
          >
            <IconDownload size={16} />
            <span>{exporting ? "Menyiapkan..." : "Unduh Excel (.xlsx)"}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-[#FCA5A5] bg-[#FFEDEA] px-4 py-3 text-xs font-semibold text-[#831C1E]"
        >
          {errorMsg}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="rounded-xl border border-[#6EE7B7] bg-[#DCFAE5] px-4 py-3 text-xs font-semibold text-[#04250E]"
        >
          {notice}
        </div>
      )}

      {/* Create / Edit Logbook Form */}
      <section className="surface-solid p-6">
        <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#E2E8F0]">
          <h2 className="text-base font-extrabold text-[#131822]">
            {editingId ? "Perbarui Catatan Logbook" : "Tambah Catatan Aktivitas Baru"}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-semibold text-[#B91C1C] hover:underline"
            >
              Batalkan Edit
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="lb-date" className="mb-1.5 block text-xs font-bold text-[#1E293B]">
                Tanggal Aktivitas
              </label>
              <input
                id="lb-date"
                type="date"
                required
                value={logDate}
                onChange={(e) => setLogDate(e.target.value)}
                className="field font-mono-num"
              />
            </div>

            <div>
              <label htmlFor="lb-type" className="mb-1.5 block text-xs font-bold text-[#1E293B]">
                Status Kehadiran
              </label>
              <select
                id="lb-type"
                value={dayType}
                onChange={(e) =>
                  setDayType(e.target.value as "WORK" | "WFH" | "OFF" | "LEAVE")
                }
                className="field"
              >
                <option value="WORK">Hadir di Kantor</option>
                <option value="WFH">Kerja Jarak Jauh</option>
                <option value="LEAVE">Izin / Sakit</option>
                <option value="OFF">Libur</option>
              </select>
            </div>

            <div>
              <label htmlFor="lb-in" className="mb-1.5 block text-xs font-bold text-[#1E293B]">
                Jam Masuk
              </label>
              <input
                id="lb-in"
                type="time"
                disabled={dayType === "OFF" || dayType === "LEAVE"}
                value={timeIn}
                onChange={(e) => setTimeIn(e.target.value)}
                className="field font-mono-num"
              />
            </div>

            <div>
              <label htmlFor="lb-out" className="mb-1.5 block text-xs font-bold text-[#1E293B]">
                Jam Keluar
              </label>
              <input
                id="lb-out"
                type="time"
                disabled={dayType === "OFF" || dayType === "LEAVE"}
                value={timeOut}
                onChange={(e) => setTimeOut(e.target.value)}
                className="field font-mono-num"
              />
            </div>
          </div>

          <div>
            <label htmlFor="lb-activities" className="mb-1.5 block text-xs font-bold text-[#1E293B]">
              Uraian Kegiatan yang Dikerjakan <span className="text-[#B91C1C]">*</span>
            </label>
            <textarea
              id="lb-activities"
              required
              value={completedActivities}
              onChange={(e) => setCompletedActivities(e.target.value)}
              placeholder="Tuliskan rincian aktivitas magang Anda hari ini..."
              className="field"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="lb-blockers" className="mb-1.5 block text-xs font-bold text-[#1E293B]">
                Kendala / Catatan Tambahan (Opsional)
              </label>
              <input
                id="lb-blockers"
                type="text"
                value={blockers}
                onChange={(e) => setBlockers(e.target.value)}
                placeholder="Kosongkan jika tidak ada kendala"
                className="field"
              />
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-bold text-[#1E293B]">
                Bukti Dokumentasi (JPG, PNG, WebP, atau PDF maks. 5 MB)
              </span>
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="btn-glass cursor-pointer shrink-0">
                  <IconUpload size={15} />
                  <span>{uploadingProof ? "Mengunggah..." : "Pilih Berkas"}</span>
                  <input
                    id="lb-proof-file"
                    name="proofFile"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={handleUploadProof}
                    disabled={uploadingProof}
                    className="hidden"
                  />
                </label>
                <span className="truncate text-xs text-[#475569] max-w-[180px]">
                  {proofLabel || "Belum ada berkas dipilih"}
                </span>
                {proofStoragePath && (
                  <button
                    type="button"
                    onClick={() => {
                      setProofStoragePath(null);
                      setProofLabel("");
                    }}
                    className="text-xs font-semibold text-[#B91C1C] hover:underline"
                  >
                    Hapus Lampiran
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button type="submit" disabled={saving || uploadingProof} className="btn-primary">
              <IconPlus size={16} />
              <span>
                {saving
                  ? "Menyimpan..."
                  : editingId
                  ? "Simpan Perubahan"
                  : "Simpan Catatan Logbook"}
              </span>
            </button>
          </div>
        </form>
      </section>

      {/* Logbook Table */}
      <section className="surface-solid overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
          <h2 className="text-base font-extrabold text-[#131822]">
            Riwayat Logbook ({totalLogs} entri)
          </h2>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm font-semibold text-[#003366]">
            Memuat catatan logbook...
          </div>
        ) : logs.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={<IconClipboard size={24} />}
              title="Belum Ada Catatan pada Periode Ini"
              description="Tambahkan catatan aktivitas harian pertama Anda menggunakan formulir di atas, atau klik Semua Bulan untuk melihat riwayat periode lainnya."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-bold uppercase tracking-wider text-[#475569]">
                <tr>
                  <th className="px-4 py-3.5">Tanggal</th>
                  <th className="px-4 py-3.5">Jam Kerja</th>
                  <th className="px-4 py-3.5">Uraian Kegiatan</th>
                  <th className="px-4 py-3.5">Bukti</th>
                  <th className="px-4 py-3.5">Status Paraf</th>
                  <th className="px-4 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {logs.map((log) => {
                  const statusInfo = formatLogbookStatus(log.reviewStatus);
                  const locked = log.reviewStatus === "APPROVED";
                  return (
                    <tr key={log.id} className="align-top hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="font-bold text-[#131822]">
                          {formatIndonesianDate(log.logDate)}
                        </div>
                        <div className="text-xs text-[#64748B]">
                          {formatDayType(log.dayType)}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 font-mono-num text-xs text-[#334155] whitespace-nowrap">
                        {log.timeIn && log.timeOut ? `${log.timeIn} - ${log.timeOut}` : "-"}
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
                          <div className="mt-2 rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-xs text-[#334155]">
                            <strong>Catatan Pembimbing:</strong> {log.mentorNote}
                          </div>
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
                            <span>Lihat Berkas</span>
                          </button>
                        ) : (
                          <span className="text-xs text-[#94A3B8]">-</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className={`pill ${statusInfo.pillClass}`}>
                          {statusInfo.label}
                        </span>
                        {log.parafBy && (
                          <div className="mt-1 text-xs text-[#64748B]">
                            Oleh: {log.parafBy}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-right">
                        {locked ? (
                          <span className="text-xs font-semibold text-[#64748B]">
                            Terkunci
                          </span>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEdit(log)}
                              aria-label="Ubah logbook"
                              className="btn-glass !min-h-[38px] !px-2.5"
                            >
                              <IconEdit size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(log.id)}
                              aria-label="Hapus logbook"
                              className="btn-danger !min-h-[38px] !px-2.5"
                            >
                              <IconTrash size={15} />
                            </button>
                          </div>
                        )}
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
