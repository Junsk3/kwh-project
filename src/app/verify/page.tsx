"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { apiFetchJson } from "@/lib/db-service";
import { PublicLayout } from "@/components/layouts/PublicLayout";
import { CameraQrScannerModal } from "@/components/CameraQrScannerModal";
import { IconAward, IconCamera, IconSearch } from "@/components/ui/Icons";

function extractVerifyCode(raw: string): string {
  const trimmed = raw.trim();
  const urlMatch = trimmed.match(/\/verify\/([^/?#]+)/i);
  if (urlMatch?.[1]) {
    try {
      return decodeURIComponent(urlMatch[1]);
    } catch {
      return urlMatch[1];
    }
  }
  if (trimmed.toUpperCase().startsWith("UMB-CERT|")) {
    return trimmed.split("|")[1]?.trim() || trimmed;
  }
  return trimmed;
}

export default function VerifyIndexPage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);

  const resolveAndNavigate = async (rawValue: string) => {
    const cleaned = extractVerifyCode(rawValue);
    if (!cleaned) return;
    setLoading(true);
    setErrorMsg(null);

    const res = await apiFetchJson<{
      ok: boolean;
      data?: { certificate?: { verificationCode?: string } };
    }>(`/api/certificates/verify?code=${encodeURIComponent(cleaned)}`);

    setLoading(false);

    if (!res.ok || !res.data?.data?.certificate?.verificationCode) {
      setErrorMsg(
        res.message ||
          "Sertifikat tidak ditemukan. Pastikan kode verifikasi, nomor sertifikat, atau NIM yang dimasukkan sudah benar."
      );
      return;
    }

    const verificationCode = res.data.data.certificate.verificationCode;
    router.push(`/verify/${encodeURIComponent(verificationCode)}`);
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    await resolveAndNavigate(code);
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-xl px-4 py-12 sm:px-6">
        <section className="surface-solid p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-2">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EBF3FC] text-[#003366]">
              <IconAward size={24} />
            </div>
            <h1 className="text-2xl font-extrabold text-[#131822]">
              Verifikasi Keaslian E-Sertifikat
            </h1>
            <p className="text-sm text-[#475569]">
              Masukkan kode verifikasi, nomor dokumen sertifikat, atau NIM peserta untuk memeriksa keabsahan sertifikat resmi Biro Kewirausahaan Universitas Mercu Buana.
            </p>
          </div>

          <form onSubmit={handleVerify} className="space-y-4">
            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-[#FCA5A5] bg-[#FFEDEA] px-4 py-3 text-xs font-semibold text-[#831C1E]"
              >
                {errorMsg}
              </div>
            )}

            <div>
              <label
                htmlFor="verify-input"
                className="mb-1.5 block text-xs font-bold text-[#1E293B]"
              >
                Kode Verifikasi / Nomor Sertifikat / NIM
              </label>
              <input
                id="verify-input"
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="Contoh: UMB-VER-2026-XXXXXX atau SERT/KWU-UMB/2026/001"
                className="field font-mono-num"
              />
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button type="submit" disabled={loading} className="btn-primary flex-1">
                <IconSearch size={16} />
                <span>{loading ? "Memeriksa..." : "Periksa Keaslian"}</span>
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => setCameraOpen(true)}
                className="btn-glass shrink-0"
              >
                <IconCamera size={16} />
                <span>Pindai QR Sertifikat</span>
              </button>
            </div>
          </form>
        </section>
      </div>

      <CameraQrScannerModal
        isOpen={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onScanSuccess={(scanned) => {
          setCode(scanned);
          void resolveAndNavigate(scanned);
        }}
        title="Pindai QR E-Sertifikat"
        subtitle="Arahkan kamera ke kode QR di bagian bawah sertifikat."
      />
    </PublicLayout>
  );
}
