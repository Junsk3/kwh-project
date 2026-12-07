"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthSession, clearSession, fetchCurrentSession } from "@/lib/auth";
import { apiFetchJson } from "@/lib/db-service";
import { getHomePathForRole } from "@/lib/ui-labels";
import {
  IconArrowLeft,
  IconCheckCircle,
  IconKey,
  IconLogout,
  IconShield,
} from "@/components/ui/Icons";

export default function ChangePasswordPage() {
  const router = useRouter();
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [logoutAllBusy, setLogoutAllBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchCurrentSession().then((curr) => {
      if (!curr) {
        router.replace("/login?next=/ganti-sandi");
        return;
      }
      setSession(curr);
      setLoading(false);
    });
  }, [router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (newPassword !== confirmPassword) {
      setErrorMsg("Konfirmasi kata sandi baru tidak cocok.");
      return;
    }

    setSubmitting(true);
    const res = await apiFetchJson<{ ok: boolean; message: string }>(
      "/api/auth/change-password",
      {
        method: "POST",
        body: JSON.stringify({
          currentPassword,
          newPassword,
        }),
      }
    );
    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.message || "Gagal memperbarui kata sandi.");
      return;
    }

    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setSuccessMsg(res.message || "Kata sandi Anda berhasil diperbarui.");
    const refreshed = await fetchCurrentSession();
    if (refreshed) {
      setSession(refreshed);
    }
  };

  const handleLogoutAllDevices = async () => {
    if (
      !window.confirm(
        "Keluar dari semua perangkat? Anda dan perangkat lain yang sedang masuk menggunakan akun ini harus masuk ulang."
      )
    ) {
      return;
    }
    setLogoutAllBusy(true);
    setErrorMsg(null);
    try {
      await clearSession({ allDevices: true });
      router.replace("/login");
    } catch {
      setLogoutAllBusy(false);
      setErrorMsg("Gagal mengakhiri sesi di semua perangkat.");
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center p-6">
        <div className="surface-solid px-6 py-4 text-sm font-semibold text-[#003366]">
          Memeriksa sesi pengguna...
        </div>
      </div>
    );
  }

  const backHref = session ? getHomePathForRole(session.role) : "/login";

  return (
    <div className="min-h-dvh px-4 py-12 sm:px-6">
      <div className="mx-auto max-w-md space-y-5">
        {!session?.mustChangePassword && (
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#003366] hover:underline"
          >
            <IconArrowLeft size={16} />
            <span>Kembali ke Ruang Kerja</span>
          </Link>
        )}

        <section className="surface-solid p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#EBF3FC] text-[#003366]">
              <IconKey size={22} />
            </div>
            <h1 className="text-2xl font-extrabold text-[#131822]">
              Perbarui Kata Sandi
            </h1>
            <p className="text-sm text-[#475569]">
              {session?.mustChangePassword
                ? "Demi keamanan akun, silakan buat kata sandi pribadi baru sebelum melanjutkan ke ruang kerja."
                : "Gunakan minimal 8 karakter dengan kombinasi huruf dan angka agar akun tetap aman."}
            </p>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-[#FCA5A5] bg-[#FFEDEA] px-4 py-3 text-xs font-semibold text-[#831C1E]"
            >
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="rounded-xl border border-[#6EE7B7] bg-[#DCFAE5] p-4 space-y-3 text-xs font-semibold text-[#04250E]"
            >
              <div className="flex items-center gap-2">
                <IconCheckCircle size={16} />
                <span>{successMsg}</span>
              </div>
              <Link href={backHref} className="btn-primary w-full">
                Lanjutkan ke Ruang Kerja
              </Link>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="cp-current"
                className="mb-1.5 block text-xs font-bold text-[#1E293B]"
              >
                Kata Sandi Saat Ini
              </label>
              <input
                id="cp-current"
                type="password"
                autoComplete="current-password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="field"
              />
            </div>

            <div>
              <label
                htmlFor="cp-new"
                className="mb-1.5 block text-xs font-bold text-[#1E293B]"
              >
                Kata Sandi Baru
              </label>
              <input
                id="cp-new"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimal 8 karakter (kombinasi huruf dan angka)"
                className="field"
              />
            </div>

            <div>
              <label
                htmlFor="cp-confirm"
                className="mb-1.5 block text-xs font-bold text-[#1E293B]"
              >
                Ulangi Kata Sandi Baru
              </label>
              <input
                id="cp-confirm"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="field"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary w-full"
            >
              {submitting ? "Menyimpan..." : "Simpan Kata Sandi Baru"}
            </button>
          </form>
        </section>

        <section className="surface-solid p-6 space-y-3">
          <div className="flex items-center gap-2 text-sm font-extrabold text-[#131822]">
            <IconShield size={18} className="text-[#003366]" />
            <span>Keamanan Sesi Perangkat</span>
          </div>
          <p className="text-xs leading-relaxed text-[#475569]">
            Jika Anda pernah masuk menggunakan komputer umum atau perangkat lain, hentikan seluruh sesi aktif akun Anda sekaligus.
          </p>
          <button
            type="button"
            disabled={logoutAllBusy}
            onClick={handleLogoutAllDevices}
            className="btn-danger w-full"
          >
            <IconLogout size={16} />
            <span>
              {logoutAllBusy
                ? "Mengakhiri Semua Sesi..."
                : "Keluar dari Semua Perangkat"}
            </span>
          </button>
        </section>
      </div>
    </div>
  );
}
