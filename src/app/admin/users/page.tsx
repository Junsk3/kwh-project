"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppUser, PaginatedResponse, UserRole } from "@/lib/types";
import { apiFetchJson } from "@/lib/db-service";
import {
  formatApprovalStatus,
  formatIndonesianDateTime,
  formatRoleLabel,
} from "@/lib/ui-labels";
import { useWorkspaceSession } from "@/components/layouts/SessionContext";
import { LiquidSwitch } from "@/components/ui/LiquidSwitch";
import { ModalShell } from "@/components/ui/ModalShell";
import {
  IconEdit,
  IconLogout,
  IconRefresh,
  IconSearch,
  IconUsers,
} from "@/components/ui/Icons";

export default function AdminUsersDirectoryPage() {
  const { session } = useWorkspaceSession();
  const [users, setUsers] = useState<AppUser[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [roleFilter, setRoleFilter] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [activeQuery, setActiveQuery] = useState("");
  const [loading, setLoading] = useState(true);

  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [editRole, setEditRole] = useState<Exclude<UserRole, "SUPER_ADMIN">>("STAFF");
  const [editNip, setEditNip] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [editSignatureLabel, setEditSignatureLabel] = useState("");
  const [editCanSign, setEditCanSign] = useState(false);
  const [editIsActive, setEditIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: "positive" | "negative"; text: string } | null>(
    null
  );

  const loadUsers = useCallback(async () => {
    setLoading(true);
    const qs = new URLSearchParams({ page: String(page), limit: "25" });
    if (roleFilter) qs.set("role", roleFilter);
    if (activeQuery) qs.set("q", activeQuery);

    const res = await apiFetchJson<{ ok: boolean; data: PaginatedResponse<AppUser> }>(
      `/api/admin/users?${qs.toString()}`
    );
    if (res.ok && res.data?.data) {
      setUsers(res.data.data.items);
      setTotal(res.data.data.total);
      setTotalPages(res.data.data.totalPages);
    } else {
      setBanner({
        tone: "negative",
        text: res.message || "Gagal memuat direktori pengguna internal.",
      });
    }
    setLoading(false);
  }, [page, roleFilter, activeQuery]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const openEditModal = (user: AppUser) => {
    setEditingUser(user);
    setModalError(null);
    setEditRole(
      user.role === "ADMIN" || user.role === "STAFF" || user.role === "INTERN"
        ? user.role
        : "STAFF"
    );
    setEditNip(user.nipOrNim || "");
    setEditTitle(user.title || "");
    setEditSignatureLabel(user.signatureLabel || "");
    setEditCanSign(Boolean(user.canSignCertificate));
    setEditIsActive(Boolean(user.isActive));
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setSaving(true);
    setModalError(null);
    setBanner(null);

    const payload: Record<string, unknown> = {
      userId: editingUser.id,
      nipOrNim: editNip.trim(),
      title: editTitle.trim(),
      signatureLabel: editSignatureLabel.trim(),
      canSignCertificate: editCanSign,
    };

    if (editingUser.role !== "SUPER_ADMIN") {
      payload.role = editRole;
    }
    if (
      editingUser.id !== session?.userId &&
      editingUser.approvalStatus === "APPROVED"
    ) {
      payload.isActive = editIsActive;
    }

    const res = await apiFetchJson<{ ok: boolean; message?: string }>(
      "/api/admin/users",
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      }
    );
    setSaving(false);

    if (!res.ok) {
      setModalError(res.message || "Gagal memperbarui data akun.");
      return;
    }

    setEditingUser(null);
    setBanner({
      tone: "positive",
      text: `Data pengguna ${editingUser.fullName} berhasil diperbarui.`,
    });
    await loadUsers();
  };

  const handleRevokeSessions = async (user: AppUser) => {
    if (
      !window.confirm(
        `Putus seluruh sesi aktif milik ${user.fullName}? Pengguna ini harus masuk ulang di semua perangkatnya.`
      )
    ) {
      return;
    }
    setBanner(null);
    const res = await apiFetchJson<{ ok: boolean; message?: string }>(
      "/api/admin/users",
      {
        method: "PATCH",
        body: JSON.stringify({ userId: user.id, revokeSessions: true }),
      }
    );
    if (res.ok) {
      setBanner({
        tone: "positive",
        text: `Seluruh sesi masuk aktif milik ${user.fullName} telah diputus.`,
      });
    } else {
      setBanner({
        tone: "negative",
        text: res.message || "Gagal memutus sesi pengguna.",
      });
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#131822]">
            Manajemen Pengguna Internal
          </h1>
          <p className="mt-1 text-sm text-[#475569]">
            Kelola daftar seluruh akun internal, jabatan pada E-Sertifikat, status aktif, serta pemutusan sesi perangkat.
          </p>
        </div>

        <button type="button" onClick={loadUsers} className="btn-glass shrink-0">
          <IconRefresh size={16} />
          <span>Muat Ulang</span>
        </button>
      </div>

      {/* Filter Bar */}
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
            placeholder="Cari nama, email, atau NIP/NIM..."
            className="field !pl-10"
          />
        </div>
        <select
          aria-label="Filter peran pengguna"
          value={roleFilter}
          onChange={(e) => {
            setRoleFilter(e.target.value);
            setPage(1);
          }}
          className="field sm:w-52"
        >
          <option value="">Semua Peran</option>
          <option value="SUPER_ADMIN">Administrator Utama</option>
          <option value="ADMIN">Pimpinan / Admin Biro</option>
          <option value="STAFF">Staf Operasional</option>
          <option value="INTERN">Mahasiswa Magang</option>
        </select>
        <button type="submit" className="btn-primary shrink-0">
          Cari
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

      <section className="surface-solid overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
          <h2 className="text-base font-extrabold text-[#131822]">
            Direktori Akun ({total})
          </h2>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm font-semibold text-[#003366]">
            Memuat daftar pengguna...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[800px] text-left text-sm">
              <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-bold uppercase text-[#475569]">
                <tr>
                  <th className="px-4 py-3.5">Pengguna</th>
                  <th className="px-4 py-3.5">Peran & Jabatan</th>
                  <th className="px-4 py-3.5">Penandatangan</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Masuk Terakhir</th>
                  <th className="px-4 py-3.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {users.map((u) => {
                  const appr = formatApprovalStatus(u.approvalStatus);
                  const isSelf = u.id === session?.userId;
                  return (
                    <tr key={u.id} className="hover:bg-[#F8FAFC]">
                      <td className="px-4 py-3.5">
                        <div className="font-bold text-[#131822]">
                          {u.fullName}
                          {isSelf && (
                            <span className="ml-1.5 text-xs font-semibold text-[#0056A3]">
                              (Anda)
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-[#64748B]">
                          {u.email || u.usernameOrNim}
                          {u.nipOrNim ? ` · ${u.nipOrNim}` : ""}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="pill pill-brand">{formatRoleLabel(u.role)}</span>
                        {u.title && (
                          <div className="mt-1 text-xs text-[#475569]">{u.title}</div>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        {u.canSignCertificate ? (
                          <span className="pill pill-positive">Berwenang</span>
                        ) : (
                          <span className="text-xs text-[#64748B]">Tidak</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap gap-1.5">
                          <span className={`pill ${appr.pillClass}`}>{appr.label}</span>
                          {!u.isActive && (
                            <span className="pill pill-negative">Nonaktif</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-[#475569] whitespace-nowrap">
                        {u.lastLoginAt ? formatIndonesianDateTime(u.lastLoginAt) : "Belum pernah"}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(u)}
                            className="btn-glass !min-h-[38px] !px-2.5 !text-xs"
                          >
                            <IconEdit size={14} />
                            <span>Ubah</span>
                          </button>
                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() => handleRevokeSessions(u)}
                              title="Putus seluruh sesi aktif perangkat pengguna ini"
                              className="btn-danger !min-h-[38px] !px-2.5 !text-xs"
                            >
                              <IconLogout size={14} />
                              <span>Akhiri Sesi</span>
                            </button>
                          )}
                        </div>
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

      {editingUser && (
        <ModalShell
          onClose={() => setEditingUser(null)}
          maxWidthClass="max-w-lg"
          titleId="edit-user-modal-title"
          badge={
            <span className="pill pill-brand">
              <IconUsers size={13} /> Pembaruan Akun
            </span>
          }
          title={`Ubah Data: ${editingUser.fullName}`}
          subtitle="Perubahan hak akses langsung berlaku untuk sesi pengguna berikutnya."
        >
          <form onSubmit={handleSaveUser} className="space-y-4">
            {modalError && (
              <div
                role="alert"
                className="rounded-xl border border-[#FCA5A5] bg-[#FFEDEA] px-4 py-3 text-xs font-semibold text-[#831C1E]"
              >
                {modalError}
              </div>
            )}

            {editingUser.role !== "SUPER_ADMIN" && (
              <div>
                <label htmlFor="eu-role" className="mb-1 block text-xs font-bold text-[#1E293B]">
                  Peran Pengguna
                </label>
                <select
                  id="eu-role"
                  value={editRole}
                  onChange={(e) =>
                    setEditRole(e.target.value as Exclude<UserRole, "SUPER_ADMIN">)
                  }
                  className="field"
                >
                  <option value="ADMIN">Pimpinan / Admin Biro</option>
                  <option value="STAFF">Staf Operasional</option>
                  <option value="INTERN">Mahasiswa Magang</option>
                </select>
              </div>
            )}

            <div>
              <label htmlFor="eu-nip" className="mb-1 block text-xs font-bold text-[#1E293B]">
                NIP / NIM
              </label>
              <input
                id="eu-nip"
                type="text"
                value={editNip}
                onChange={(e) => setEditNip(e.target.value)}
                className="field font-mono-num"
              />
            </div>

            <div>
              <label htmlFor="eu-title" className="mb-1 block text-xs font-bold text-[#1E293B]">
                Jabatan pada E-Sertifikat
              </label>
              <input
                id="eu-title"
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="field"
              />
            </div>

            <div>
              <label
                htmlFor="eu-sig-label"
                className="mb-1 block text-xs font-bold text-[#1E293B]"
              >
                Label Tanda Tangan / Gelar Resmi (Opsional)
              </label>
              <input
                id="eu-sig-label"
                type="text"
                value={editSignatureLabel}
                onChange={(e) => setEditSignatureLabel(e.target.value)}
                placeholder="Contoh: Kepala Biro Pengelolaan Kewirausahaan"
                className="field"
              />
            </div>

            <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
              <div>
                <div className="text-xs font-bold text-[#131822]">
                  Wewenang Penandatangan E-Sertifikat
                </div>
                <div className="text-xs text-[#64748B]">
                  Izinkan nama pengguna tampil sebagai penandatangan resmi.
                </div>
              </div>
              <LiquidSwitch
                checked={editCanSign}
                onChange={setEditCanSign}
                label="Wewenang penandatangan E-Sertifikat"
              />
            </div>

            {editingUser.id !== session?.userId &&
              editingUser.approvalStatus === "APPROVED" && (
                <div className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
                  <div>
                    <div className="text-xs font-bold text-[#131822]">Status Akun Aktif</div>
                    <div className="text-xs text-[#64748B]">
                      Menonaktifkan akun akan memutus semua sesi masuk aktif pengguna ini.
                    </div>
                  </div>
                  <LiquidSwitch
                    checked={editIsActive}
                    onChange={setEditIsActive}
                    label="Status akun aktif"
                  />
                </div>
              )}

            {editingUser.approvalStatus !== "APPROVED" && (
              <div className="rounded-xl border border-[#FCD34D] bg-[#FFFBEB] px-4 py-3 text-xs text-[#92400E] space-y-2">
                <p className="font-semibold">
                  Akun ini belum disetujui. Pengaktifan akun dilakukan melalui halaman Antrean Approval.
                </p>
                <Link
                  href="/admin/approvals"
                  onClick={() => setEditingUser(null)}
                  className="inline-flex font-bold text-[#003366] hover:underline"
                >
                  Buka Antrean Approval
                </Link>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="btn-glass"
              >
                Batal
              </button>
              <button type="submit" disabled={saving} className="btn-primary">
                {saving ? "Menyimpan..." : "Simpan Perubahan"}
              </button>
            </div>
          </form>
        </ModalShell>
      )}
    </div>
  );
}
