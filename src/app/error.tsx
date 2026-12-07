"use client";

import React, { useEffect } from "react";
import Link from "next/link";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Application error boundary triggered:", error);
  }, [error]);

  return (
    <div className="min-h-dvh flex items-center justify-center p-4">
      <div className="surface-solid max-w-lg w-full p-8 text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-[#FFEDEA] text-[#B91C1C] border border-[#FCA5A5] flex items-center justify-center font-extrabold text-2xl mx-auto">
          !
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-extrabold text-[#131822] tracking-tight">
            Terjadi Kendala pada Sistem
          </h1>
          <p className="text-sm text-[#475569] leading-relaxed">
            Sistem mendeteksi kendala sementara saat memuat data atau antarmuka. Anda dapat mencoba memuat ulang atau kembali ke halaman utama.
          </p>
          {error.message && (
            <div className="p-3 bg-[#FFF5F5] border border-[#FECACA] rounded-xl font-mono-num text-xs text-[#831C1E] text-left overflow-x-auto max-h-32">
              {error.message}
            </div>
          )}
        </div>
        <div className="pt-2 flex flex-col sm:flex-row gap-2.5 justify-center">
          <button
            type="button"
            onClick={() => reset()}
            className="btn-primary"
          >
            Muat Ulang Halaman
          </button>
          <Link href="/acara" className="btn-glass">
            Kembali ke Katalog Acara
          </Link>
        </div>
      </div>
    </div>
  );
}
