"use client";

import React, { use, useEffect, useState } from "react";
import Link from "next/link";
import { apiFetchJson } from "@/lib/db-service";
import { PublicLayout } from "@/components/layouts/PublicLayout";
import { CertificateSheet } from "@/components/CertificateSheet";
import {
  IconArrowLeft,
  IconCheckCircle,
  IconPrinter,
} from "@/components/ui/Icons";

interface VerifiedCertData {
  participantName: string;
  participantNim: string;
  participantClass: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  certificate: {
    certificateNumber: string;
    verificationCode: string;
    signerName: string;
    signerNip: string | null;
    signerTitle: string;
    skpPoints: number;
    issuedAt: string;
  };
  event: {
    title: string;
    eventDate?: string;
    event_date?: string;
    locationName?: string;
    location_name?: string;
    speakerName?: string;
    speaker_name?: string;
    speakerRole?: string;
    speaker_role?: string;
  } | null;
}

export default function VerifyCodeDetailPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = use(params);
  let decodedCode = code;
  try {
    decodedCode = decodeURIComponent(code);
  } catch {
    decodedCode = code;
  }

  const [record, setRecord] = useState<VerifiedCertData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      const res = await apiFetchJson<{ ok: boolean; data: VerifiedCertData }>(
        `/api/certificates/verify?code=${encodeURIComponent(decodedCode)}`
      );
      if (!active) return;
      if (!res.ok || !res.data?.data) {
        setErrorMsg(
          res.message || "Data sertifikat tidak ditemukan atau sudah tidak berlaku."
        );
        setRecord(null);
      } else {
        setRecord(res.data.data);
      }
      setLoading(false);
    }
    load();
    return () => {
      active = false;
    };
  }, [decodedCode]);

  return (
    <PublicLayout>
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 no-print">
          <Link
            href="/verify"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#003366] hover:underline"
          >
            <IconArrowLeft size={16} />
            <span>Verifikasi Kode Lain</span>
          </Link>
          {record && (
            <button
              type="button"
              onClick={() => window.print()}
              className="btn-primary text-xs"
            >
              <IconPrinter size={15} />
              <span>Cetak / Simpan PDF</span>
            </button>
          )}
        </div>

        {loading ? (
          <div className="surface-solid flex items-center gap-3 p-6 text-sm font-semibold text-[#003366]">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#003366] border-t-transparent" />
            Memeriksa keabsahan sertifikat...
          </div>
        ) : !record ? (
          <div className="surface-solid border-[#FCA5A5] p-8 text-center space-y-4">
            <span className="pill pill-negative">Tidak Terverifikasi</span>
            <h1 className="text-xl font-extrabold text-[#131822]">
              Sertifikat Tidak Ditemukan
            </h1>
            <p className="text-sm text-[#475569]">{errorMsg}</p>
            <Link href="/verify" className="btn-primary">
              Coba Kode Lain
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="surface-solid border-[#6EE7B7] bg-[#F0FDF4] p-4 flex flex-wrap items-center justify-between gap-3 no-print">
              <div className="flex items-center gap-2.5 text-sm font-bold text-[#04250E]">
                <IconCheckCircle size={20} className="text-[#047857]" />
                <span>Sertifikat Sah dan Tercatat di Basis Data Biro Kewirausahaan UMB</span>
              </div>
              <span className="pill pill-positive">
                Bobot {record.certificate.skpPoints} SKP
              </span>
            </div>

            <CertificateSheet
              certNumber={record.certificate.certificateNumber}
              verificationCode={record.certificate.verificationCode}
              participantName={record.participantName}
              participantNim={record.participantNim}
              participantClass={record.participantClass}
              eventTitle={record.event?.title || "Kegiatan Kewirausahaan UMB"}
              eventDate={record.event?.eventDate || record.event?.event_date || ""}
              locationName={
                record.event?.locationName ||
                record.event?.location_name ||
                "Universitas Mercu Buana"
              }
              speakerName={
                record.event?.speakerName ||
                record.event?.speaker_name ||
                "Narasumber Biro KWU"
              }
              speakerRole={
                record.event?.speakerRole ||
                record.event?.speaker_role ||
                "Pemateri Kegiatan"
              }
              signerName={record.certificate.signerName}
              signerNip={record.certificate.signerNip}
              signerTitle={record.certificate.signerTitle}
              checkInAt={record.checkInAt}
              checkOutAt={record.checkOutAt}
              issuedAt={record.certificate.issuedAt}
            />
          </div>
        )}
      </div>
    </PublicLayout>
  );
}
