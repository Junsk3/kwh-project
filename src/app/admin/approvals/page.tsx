"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AppUser, CommitteeDuty, UserRole } from "@/lib/types";
import {
  approvePendingUser,
  fetchAdminApprovals,
  rejectPendingUser,
} from "@/lib/db-service";
import {
  formatApprovalStatus,
  formatIndonesianDateTime,
  formatRoleLabel,
} from "@/lib/ui-labels";
import { useWorkspaceSession } from "@/components/layouts/SessionContext";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { LiquidSwitch } from "@/components/ui/LiquidSwitch";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  IconCheck,
  IconRefresh,
  IconUserCheck,
  IconX,
} from "@/components/ui/Icons";

interface ApprovalItem extends AppUser {
  internProfile?: {
    nim?: string;
    phone_wa?: string;
    study_program_id?: string;
    work_unit?: string;
    default_duty?: CommitteeDuty;
    cohort_period?: string;
  } | null;
}

export default function AdminApprovalsPage() {
  const { refreshSession } = useWorkspaceSession();
  const [statusTab, setStatusTab] = useState<"PENDING" | "APPROVED" | "REJECTED" | "ALL">(
    "PENDING"
  );
  const [items, setItems] = useState<ApprovalItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [selectedUser, setSelectedUser] = useState<ApprovalItem | null>(null);
  const [finalRole, setFinalRole] = useState<Exclude<UserRole, "SUPER_ADMIN">>("STAFF");
  const [nipOrNim, setNipOrNim] = useState("");
  const [title, setTitle] = useState("");
  const [signatureLabel, setSignatureLabel] = useState("");
  const [defaultDuty, setDefaultDuty] = useState<CommitteeDuty>("GATE_SCANNER");
  const [cohortPeriod, setCohortPeriod] = useState("");
  const [canSignCertificate, setCanSignCertificate] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");

  const [processing, setProcessing] = useState(false);
  const [banner, setBanner] = useState<{ tone: "positive" | "negative"; text: string } | null>(
    null
  );

  const selectForInspection = useCallback((user: ApprovalItem | null) => {
    setSelectedUser(user);
    if (!user) return;
    const initialRole: Exclude<UserRole, "SUPER_ADMIN"> =
      user.role === "ADMIN" || user.role === "STAFF" || user.role === "INTERN"
        ? user.role
        : "STAFF";
    setFinalRole(initialRole);
    setNipOrNim(user.nipOrNim || user.internProfile?.nim || "");
    setTitle(user.title || "");
    setSignatureLabel(user.signatureLabel || "");
    setDefaultDuty(user.internProfile?.default_duty || "GATE_SCANNER");
    setCohortPeriod(user.internProfile?.cohort_period || "");
    setCanSignCertificate(
      user.canSignCertificate || initialRole === "ADMIN"
    );
    setRejectionReason(user.rejectionReason || "");
  }, []);

  const loadApprovals = useCallback(async () => {
    setLoading(true);
    const res = await fetchAdminApprovals({
      status: statusTab === "ALL" ? "ALL" : statusTab,
      page,
      limit: 20,
    });
    if (res.ok && res.data?.data) {
      const nextItems = res.data.data.items as ApprovalItem[];
      setItems(nextItems);
      setTotal(res.data.data.total);
      setTotalPages(res.data.data.totalPages);
      if (nextItems.length > 0) {
        selectForInspection(nextItems[0]);
      } else {
        selectForInspection(null);
      }
    } else {
      setItems([]);
      setTotal(0);
      setTotalPages(1);
      selectForInspection(null);
      setBanner({
        tone: "negative",
        text: res.message || "Gagal memuat antrean persetujuan akun.",
      });
    }
    setLoading(false);
  }, [statusTab, page, selectForInspection]);

  useEffect(() => {
    loadApprovals();
  }, [loadApprovals]);

  const handleApprove = async () => {
    if (!selectedUser) return;
    if (finalRole === "INTERN" && !nipOrNim.trim()) {
      setBanner({
        tone: "negative",
        text: "NIM wajib diisi sebelum menyetujui akun Mahasiswa Magang.",
      });
      return;
    }

    setProcessing(true);
    setBanner(null);
    const res = await approvePendingUser(selectedUser.id, {
      role: finalRole,
      nipOrNim: nipOrNim.trim() || undefined,
      title: title.trim() || undefined,
      signatureLabel: signatureLabel.trim() || undefined,
      canSignCertificate,
      ...(finalRole === "INTERN"
        ? {
            defaultDuty,
            cohortPeriod: cohortPeriod.trim() || undefined,
          }
        : {}),
    });
    setProcessing(false);

    if (!res.ok) {
      setBanner({
        tone: "negative",
        text: res.message || "Gagal menyetujui pengajuan akun.",
      });
      return;
    }

    setBanner({
      tone: "positive",
      text:
        selectedUser.approvalStatus === "APPROVED"
          ? `Hak akses ${selectedUser.fullName} berhasil diperbarui sebagai ${formatRoleLabel(finalRole)}.`
          : `Akun ${selectedUser.fullName} berhasil disetujui sebagai ${formatRoleLabel(finalRole)}.`,
    });
    await Promise.all([loadApprovals(), refreshSession()]);
  };

  const handleReject = async () => {
    if (!selectedUser) return;
    if (rejectionReason.trim().length < 5) {
      setBanner({
        tone: "negative",
        text: "Tuliskan alasan penolakan minimal 5 karakter agar tercatat jelas pada riwayat.",
      });
      return;
    }

    if (
      selectedUser.approvalStatus === "APPROVED" &&
      !window.confirm(
        `Akun ${selectedUser.fullName} saat ini berstatus aktif. Cabut persetujuan dan nonaktifkan akun ini?`
      )
    ) {
      return;
    }

    setProcessing(true);
    setBanner(null);
    const res = await rejectPendingUser(selectedUser.id, rejectionReason.trim());
    setProcessing(false);

    if (!res.ok) {
      setBanner({
        tone: "negative",
        text: res.message || "Gagal menolak pengajuan akun.",
      });
      return;
    }

    setBanner({
      tone: "positive",
      text: `Pengajuan akun ${selectedUser.fullName} telah ditolak.`,
    });
    await Promise.all([loadApprovals(), refreshSession()]);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#131822]">
            Antrean Persetujuan Akun Internal
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Tinjau pendaftaran akun baru dari staf, pimpinan, maupun mahasiswa magang. Tetapkan peran final dan wewenang tanda tangan sertifikat sebelum mengaktifkan akun.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <SegmentedControl
            ariaLabel="Filter status persetujuan"
            value={statusTab}
            onChange={(nextTab) => {
              setStatusTab(nextTab);
              setPage(1);
            }}
            options={[
              { value: "PENDING", label: "Menunggu" },
              { value: "APPROVED", label: "Disetujui" },
              { value: "REJECTED", label: "Ditolak" },
              { value: "ALL", label: "Semua" },
            ]}
          />
          <button
            type="button"
            onClick={loadApprovals}
            aria-label="Segarkan antrean"
            className="btn-glass !px-3.5"
          >
            <IconRefresh size={16} />
          </button>
        </div>
      </div>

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

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* Queue Table */}
        <section className="surface-solid overflow-hidden xl:col-span-7">
          <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
            <h2 className="text-base font-extrabold text-[#131822]">
              Daftar Pengajuan ({total})
            </h2>
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm font-semibold text-[#003366]">
              Memuat antrean persetujuan...
            </div>
          ) : items.length === 0 ? (
            <div className="p-8">
              <EmptyState
                icon={<IconUserCheck size={24} />}
                title="Tidak Ada Pengajuan pada Tab Ini"
                description="Semua pengajuan akun pada kategori ini sudah selesai ditinjau."
              />
            </div>
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {items.map((item) => {
                const statusInfo = formatApprovalStatus(item.approvalStatus);
                const active = selectedUser?.id === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectForInspection(item)}
                    className={`w-full px-5 py-4 text-left transition-colors flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between ${
                      active ? "bg-[#EBF3FC]/75" : "hover:bg-[#F8FAFC]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-sm text-[#131822]">
                          {item.fullName}
                        </span>
                        <span className="pill pill-brand">
                          {formatRoleLabel(item.role)}
                        </span>
                      </div>
                      <div className="mt-1 truncate text-xs text-[#475569]">
                        {item.email || item.usernameOrNim}
                        {item.nipOrNim ? ` · ${item.nipOrNim}` : ""}
                      </div>
                      <div className="mt-0.5 text-xs text-[#64748B]">
                        Diajukan: {formatIndonesianDateTime(item.createdAt)}
                      </div>
                    </div>

                    <div className="shrink-0">
                      <span className={`pill ${statusInfo.pillClass}`}>
                        {statusInfo.label}
                      </span>
                    </div>
                  </button>
                );
              })}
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

        {/* Right Inspector Drawer */}
        <aside className="surface-solid p-6 xl:col-span-5 xl:sticky xl:top-6 space-y-5">
          {!selectedUser ? (
            <div className="py-10 text-center text-sm text-[#64748B]">
              Pilih salah satu pengajuan di sebelah kiri untuk meninjau detail dan mengambil keputusan persetujuan.
            </div>
          ) : (
            <>
              <div className="border-b border-[#E2E8F0] pb-4">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`pill ${
                      formatApprovalStatus(selectedUser.approvalStatus).pillClass
                    }`}
                  >
                    {formatApprovalStatus(selectedUser.approvalStatus).label}
                  </span>
                  <span className="text-xs text-[#64748B]">
                    {formatIndonesianDateTime(selectedUser.createdAt)}
                  </span>
                </div>
                <h2 className="mt-2.5 text-lg font-extrabold text-[#131822]">
                  {selectedUser.fullName}
                </h2>
                <p className="text-xs text-[#475569]">
                  {selectedUser.email}
                  {selectedUser.internProfile?.phone_wa
                    ? ` · WA ${selectedUser.internProfile.phone_wa}`
                    : ""}
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="appr-role"
                    className="mb-1.5 block text-xs font-bold text-[#1E293B]"
                  >
                    Tetapkan Peran Akhir
                  </label>
                  <select
                    id="appr-role"
                    value={finalRole}
                    onChange={(e) => {
                      const next = e.target.value as Exclude<UserRole, "SUPER_ADMIN">;
                      setFinalRole(next);
                      if (next === "ADMIN") setCanSignCertificate(true);
                    }}
                    className="field"
                  >
                    <option value="INTERN">Mahasiswa Magang</option>
                    <option value="STAFF">Staf Operasional</option>
                    <option value="ADMIN">Pimpinan / Admin Biro</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="appr-id"
                    className="mb-1.5 block text-xs font-bold text-[#1E293B]"
                  >
                    {finalRole === "INTERN" ? "NIM Mahasiswa (Wajib)" : "NIP / NIDN"}
                  </label>
                  <input
                    id="appr-id"
                    type="text"
                    value={nipOrNim}
                    onChange={(e) => setNipOrNim(e.target.value)}
                    placeholder={
                      finalRole === "INTERN"
                        ? "Contoh: 41522010012"
                        : "Contoh: 198001012008011002"
                    }
                    className="field font-mono-num"
                  />
                </div>

                <div>
                  <label
                    htmlFor="appr-title"
                    className="mb-1.5 block text-xs font-bold text-[#1E293B]"
                  >
                    Jabatan Resmi pada E-Sertifikat
                  </label>
                  <input
                    id="appr-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Contoh: Kepala Biro Kewirausahaan UMB"
                    className="field"
                  />
                </div>

                <div>
                  <label
                    htmlFor="appr-sig-label"
                    className="mb-1.5 block text-xs font-bold text-[#1E293B]"
                  >
                    Label Tanda Tangan (Opsional)
                  </label>
                  <input
                    id="appr-sig-label"
                    type="text"
                    value={signatureLabel}
                    onChange={(e) => setSignatureLabel(e.target.value)}
                    placeholder="Contoh: Kepala Biro Pengelolaan Kewirausahaan"
                    className="field"
                  />
                </div>

                {finalRole === "INTERN" && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="appr-duty"
                        className="mb-1.5 block text-xs font-bold text-[#1E293B]"
                      >
                        Tugas Lapangan Bawaan
                      </label>
                      <select
                        id="appr-duty"
                        value={defaultDuty}
                        onChange={(e) =>
                          setDefaultDuty(e.target.value as CommitteeDuty)
                        }
                        className="field"
                      >
                        <option value="GATE_SCANNER">Petugas Pindai Gerbang</option>
                        <option value="OTS_DESK">Meja Pendaftaran OTS</option>
                        <option value="PROJECTOR_OP">Operator Layar Panggung</option>
                        <option value="LOGISTICS">Tim Logistik Acara</option>
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="appr-cohort"
                        className="mb-1.5 block text-xs font-bold text-[#1E293B]"
                      >
                        Periode Magang
                      </label>
                      <input
                        id="appr-cohort"
                        type="text"
                        value={cohortPeriod}
                        onChange={(e) => setCohortPeriod(e.target.value)}
                        placeholder="Contoh: Genap 2026"
                        className="field"
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
                  <div>
                    <div className="text-xs font-bold text-[#131822]">
                      Wewenang Penandatangan E-Sertifikat
                    </div>
                    <div className="text-xs text-[#64748B]">
                      Aktifkan jika pejabat ini berhak menandatangani sertifikat kegiatan.
                    </div>
                  </div>
                  <LiquidSwitch
                    checked={canSignCertificate}
                    onChange={setCanSignCertificate}
                    label="Wewenang penandatangan E-Sertifikat"
                  />
                </div>

                <button
                  type="button"
                  disabled={processing}
                  onClick={handleApprove}
                  className="btn-primary w-full"
                >
                  <IconCheck size={16} />
                  <span>
                    {processing
                      ? "Memproses..."
                      : selectedUser.approvalStatus === "APPROVED"
                      ? "Perbarui Hak Akses"
                      : "Setujui & Aktifkan Akun"}
                  </span>
                </button>

                <div className="border-t border-[#E2E8F0] pt-4 space-y-3">
                  <label
                    htmlFor="appr-reject-note"
                    className="block text-xs font-bold text-[#1E293B]"
                  >
                    Alasan Penolakan (Jika Menolak / Mencabut Akun)
                  </label>
                  <textarea
                    id="appr-reject-note"
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="Jelaskan alasan penolakan agar pemohon mengetahui kekurangannya..."
                    className="field !min-h-[76px]"
                  />
                  <button
                    type="button"
                    disabled={processing}
                    onClick={handleReject}
                    className="btn-danger w-full"
                  >
                    <IconX size={16} />
                    <span>
                      {selectedUser.approvalStatus === "APPROVED"
                        ? "Cabut Persetujuan & Nonaktifkan"
                        : "Tolak Pengajuan"}
                    </span>
                  </button>
                </div>
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
