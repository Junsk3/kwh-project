"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AuditLog } from "@/lib/types";
import { fetchAdminAuditLogs } from "@/lib/db-service";
import {
  formatAuditAction,
  formatIndonesianDateTime,
  formatRoleLabel,
} from "@/lib/ui-labels";
import { EmptyState } from "@/components/ui/EmptyState";
import { IconHistory, IconRefresh } from "@/components/ui/Icons";

const AUDIT_ACTION_FILTERS = [
  { value: "", label: "Semua Jenis Aktivitas" },
  { value: "AUTH_LOGIN_SUCCESS", label: "Masuk Portal" },
  { value: "AUTH_LOGIN_FAILED", label: "Percobaan Masuk Gagal" },
  { value: "USER_SELF_REGISTER_PENDING", label: "Pengajuan Akun Baru" },
  { value: "ADMIN_USER_APPROVED", label: "Persetujuan Akun" },
  { value: "ADMIN_USER_REJECTED", label: "Penolakan Akun" },
  { value: "ADMIN_USER_UPDATED", label: "Pembaruan Data Pengguna" },
  { value: "AUTH_PASSWORD_CHANGED", label: "Pembaruan Kata Sandi" },
  { value: "AUTH_LOGOUT_ALL_DEVICES", label: "Keluar Semua Perangkat" },
  { value: "EVENT_CREATED", label: "Kegiatan Diterbitkan" },
  { value: "EVENT_UPDATED", label: "Perubahan Kegiatan" },
  { value: "EVENT_BULK_IMPORT", label: "Impor Peserta Massal" },
  { value: "EVENT_COMMITTEE_UPDATED", label: "Penugasan Panitia Acara" },
  { value: "OTS_WALKIN_REGISTERED", label: "Pendaftaran Peserta OTS" },
  { value: "OTS_DEVICE_LOCK_RESET", label: "Reset Kunci Perangkat" },
  { value: "TASK_CREATED", label: "Delegasi Tugas Magang" },
  { value: "LOGBOOK_APPROVED", label: "Paraf Logbook Disetujui" },
  { value: "LOGBOOK_REVISION", label: "Permintaan Revisi Logbook" },
];

function summarizeAuditMetadata(meta: Record<string, unknown>): string {
  if (!meta || Object.keys(meta).length === 0) return "-";
  const parts: string[] = [];
  if (typeof meta.title === "string") parts.push(`Judul: ${meta.title}`);
  if (typeof meta.fullName === "string") parts.push(`Nama: ${meta.fullName}`);
  if (typeof meta.approvedEmail === "string") parts.push(`Email: ${meta.approvedEmail}`);
  if (typeof meta.rejectedEmail === "string") parts.push(`Email: ${meta.rejectedEmail}`);
  if (typeof meta.finalRole === "string")
    parts.push(`Peran: ${formatRoleLabel(meta.finalRole)}`);
  if (typeof meta.reason === "string") parts.push(`Alasan: ${meta.reason}`);
  if (typeof meta.count === "number") parts.push(`Jumlah: ${meta.count}`);
  if (typeof meta.imported === "number") parts.push(`Diimpor: ${meta.imported}`);
  if (parts.length > 0) return parts.join(" · ");
  return Object.entries(meta)
    .slice(0, 3)
    .map(([k, v]) => `${k}: ${String(v)}`)
    .join(" · ");
}

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [actionFilter, setActionFilter] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await fetchAdminAuditLogs({
      action: actionFilter || undefined,
      page,
      limit: 30,
    });
    if (res.ok && res.data?.data) {
      setLogs(res.data.data.items);
      setTotal(res.data.data.total);
      setTotalPages(res.data.data.totalPages);
    } else {
      setErrorMsg(res.message || "Gagal memuat riwayat aktivitas sistem.");
    }
    setLoading(false);
  }, [actionFilter, page]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#131822]">
            Riwayat Aktivitas Keamanan Sistem
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Catatan kronologis persetujuan akun, perubahan hak akses, penerbitan acara, dan paraf logbook di seluruh portal.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Filter jenis aktivitas audit"
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setPage(1);
            }}
            className="field !w-auto min-w-[210px]"
          >
            {AUDIT_ACTION_FILTERS.map((opt) => (
              <option key={opt.value || "ALL"} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <button type="button" onClick={loadLogs} className="btn-glass shrink-0">
            <IconRefresh size={16} />
            <span>Muat Ulang</span>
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

      <section className="surface-solid overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
          <h2 className="text-base font-extrabold text-[#131822]">
            Catatan Aktivitas ({total})
          </h2>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm font-semibold text-[#003366]">
            Memuat riwayat aktivitas...
          </div>
        ) : logs.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={<IconHistory size={24} />}
              title="Belum Ada Riwayat Aktivitas"
              description="Belum ada catatan yang cocok dengan filter aktivitas ini."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-bold uppercase text-[#475569]">
                <tr>
                  <th className="px-4 py-3.5">Waktu</th>
                  <th className="px-4 py-3.5">Pelaku</th>
                  <th className="px-4 py-3.5">Aktivitas</th>
                  <th className="px-4 py-3.5">Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {logs.map((log) => {
                  const actionInfo = formatAuditAction(log.action);
                  return (
                    <tr key={log.id} className="hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3.5 font-mono-num text-xs text-[#475569] whitespace-nowrap">
                        {formatIndonesianDateTime(log.createdAt)}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="font-bold text-[#131822]">
                          {log.actorName || "Sistem"}
                        </div>
                        {log.actorRole && (
                          <div className="text-xs text-[#64748B]">
                            {formatRoleLabel(log.actorRole)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className={`pill ${actionInfo.pillClass}`}>
                          {actionInfo.label}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#334155]">
                        {summarizeAuditMetadata(log.metadata)}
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
