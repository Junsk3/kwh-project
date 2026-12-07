"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AuthSession,
  fetchCurrentSession,
  hasRouteAccess,
  saveSession,
} from "@/lib/auth";
import { apiFetchJson } from "@/lib/db-service";
import { getHomePathForRole } from "@/lib/ui-labels";
import { PublicLayout } from "@/components/layouts/PublicLayout";
import { IconArrowRight, IconLock } from "@/components/ui/Icons";

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next") || "";

  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchCurrentSession().then((existing) => {
      if (!active || !existing) return;
      if (existing.mustChangePassword) {
        router.replace("/ganti-sandi");
        return;
      }
      const safeNext =
        nextParam.startsWith("/") &&
        !nextParam.startsWith("//") &&
        hasRouteAccess(existing, nextParam)
          ? nextParam
          : getHomePathForRole(existing.role);
      router.replace(safeNext);
    });
    return () => {
      active = false;
    };
  }, [nextParam, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!identifier.trim() || !password) {
      setErrorMsg("Masukkan email atau NIM serta kata sandi Anda.");
      return;
    }

    setSubmitting(true);
    const res = await apiFetchJson<{ ok: boolean; session: AuthSession; message?: string }>(
      "/api/auth/login",
      {
        method: "POST",
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
          secret: password,
        }),
      }
    );
    setSubmitting(false);

    if (!res.ok || !res.data?.session) {
      setErrorMsg(
        res.message ||
          "Kredensial tidak cocok atau akun Anda belum disetujui oleh administrator."
      );
      return;
    }

    const session = res.data.session;
    saveSession(session);

    if (session.mustChangePassword) {
      router.replace("/ganti-sandi");
      return;
    }

    const target =
      nextParam.startsWith("/") &&
      !nextParam.startsWith("//") &&
      hasRouteAccess(session, nextParam)
        ? nextParam
        : getHomePathForRole(session.role);
    router.replace(target);
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:px-6">
      <section className="surface-solid p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EBF3FC] text-[#003366]">
            <IconLock size={22} />
          </div>
          <h1 className="text-2xl font-extrabold text-[#131822]">
            Masuk Portal Internal
          </h1>
          <p className="text-sm text-[#475569]">
            Akses ruang kerja tim Biro Kewirausahaan Universitas Mercu Buana sesuai peran akun Anda.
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

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="login-identifier"
              className="mb-1.5 block text-xs font-bold text-[#1E293B]"
            >
              Email atau NIM
            </label>
            <input
              id="login-identifier"
              type="text"
              autoComplete="username"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="nama@mercubuana.ac.id atau NIM"
              className="field"
            />
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="mb-1.5 block text-xs font-bold text-[#1E293B]"
            >
              Kata Sandi
            </label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan kata sandi Anda"
              className="field"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn-primary w-full"
          >
            <span>{submitting ? "Memeriksa Akun..." : "Masuk ke Portal"}</span>
            <IconArrowRight size={16} />
          </button>
        </form>

        <div className="border-t border-[#E2E8F0] pt-5 text-center space-y-2">
          <p className="text-xs text-[#475569]">
            Anggota tim baru, staf, atau mahasiswa magang?
          </p>
          <Link href="/daftar-internal" className="btn-glass w-full">
            Ajukan Pendaftaran Akun Internal
          </Link>
        </div>
      </section>
    </div>
  );
}

export default function LoginPage() {
  return (
    <PublicLayout>
      <Suspense
        fallback={
          <div className="mx-auto max-w-md px-4 py-12">
            <div className="surface-solid p-8 text-center text-sm font-semibold text-[#003366]">
              Menyiapkan halaman masuk...
            </div>
          </div>
        }
      >
        <LoginFormInner />
      </Suspense>
    </PublicLayout>
  );
}
