"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetchJson } from "@/lib/db-service";
import { TicketLookupItem } from "@/lib/types";
import { formatIndonesianDate } from "@/lib/ui-labels";
import { PublicLayout } from "@/components/layouts/PublicLayout";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { IconArrowRight, IconSearch, IconTicket } from "@/components/ui/Icons";

export default function TicketLookupPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"CODE" | "NIM_EMAIL">("CODE");
  const [ticketCode, setTicketCode] = useState("");
  const [nim, setNim] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [matchedTickets, setMatchedTickets] = useState<TicketLookupItem[]>([]);

  const handleModeChange = (nextMode: "CODE" | "NIM_EMAIL") => {
    setMode(nextMode);
    setErrorMsg(null);
    setMatchedTickets([]);
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setMatchedTickets([]);

    const payload =
      mode === "CODE"
        ? { ticketPublicCode: ticketCode.trim() }
        : { nim: nim.trim(), email: email.trim() };

    if (mode === "CODE" && !ticketCode.trim()) {
      setErrorMsg("Masukkan kode tiket Anda terlebih dahulu.");
      return;
    }
    if (mode === "NIM_EMAIL" && (!nim.trim() || !email.trim())) {
      setErrorMsg("Masukkan NIM dan alamat email yang digunakan saat mendaftar.");
      return;
    }

    setLoading(true);
    const res = await apiFetchJson<{
      ok: boolean;
      ticket?: TicketLookupItem;
      tickets?: TicketLookupItem[];
    }>("/api/public/tickets/lookup", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    setLoading(false);

    const list =
      res.ok && Array.isArray(res.data?.tickets) && res.data.tickets.length > 0
        ? res.data.tickets
        : res.ok && res.data?.ticket
        ? [res.data.ticket]
        : [];

    if (list.length === 0) {
      setErrorMsg(
        res.message ||
          "Tiket tidak ditemukan. Periksa kembali kode tiket atau kombinasi NIM dan email Anda."
      );
      return;
    }

    if (list.length === 1) {
      const resolvedCode = list[0].ticketPublicCode || list[0].id;
      router.push(`/tiket/${encodeURIComponent(resolvedCode)}`);
      return;
    }

    setMatchedTickets(list);
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-xl px-4 py-12 sm:px-6 space-y-5">
        <section className="surface-solid p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-2">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#EBF3FC] text-[#003366]">
              <IconTicket size={24} />
            </div>
            <h1 className="text-2xl font-extrabold text-[#131822]">
              Cek E-Tiket & Presensi Peserta
            </h1>
            <p className="text-sm text-[#475569]">
              Buka halaman pass tiket Anda untuk menampilkan QR kehadiran, melakukan presensi mandiri, atau mengunduh E-Sertifikat.
            </p>
          </div>

          <div className="flex justify-center">
            <SegmentedControl
              ariaLabel="Metode pencarian tiket"
              value={mode}
              onChange={handleModeChange}
              options={[
                { value: "CODE", label: "Pakai Kode Tiket" },
                { value: "NIM_EMAIL", label: "Pakai NIM & Email" },
              ]}
            />
          </div>

          <form onSubmit={handleLookup} className="space-y-4">
            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-[#FCA5A5] bg-[#FFEDEA] px-4 py-3 text-xs font-semibold text-[#831C1E]"
              >
                {errorMsg}
              </div>
            )}

            {mode === "CODE" ? (
              <div>
                <label
                  htmlFor="lookup-code"
                  className="mb-1.5 block text-xs font-bold text-[#1E293B]"
                >
                  Kode Tiket Resmi
                </label>
                <input
                  id="lookup-code"
                  type="text"
                  value={ticketCode}
                  onChange={(e) => setTicketCode(e.target.value)}
                  placeholder="Contoh: TKT-A1B2C3D4"
                  className="field font-mono-num uppercase"
                />
              </div>
            ) : (
              <>
                <div>
                  <label
                    htmlFor="lookup-nim"
                    className="mb-1.5 block text-xs font-bold text-[#1E293B]"
                  >
                    Nomor Induk Mahasiswa (NIM)
                  </label>
                  <input
                    id="lookup-nim"
                    type="text"
                    value={nim}
                    onChange={(e) => setNim(e.target.value)}
                    placeholder="Masukkan NIM pendaftaran"
                    className="field font-mono-num"
                  />
                </div>
                <div>
                  <label
                    htmlFor="lookup-email"
                    className="mb-1.5 block text-xs font-bold text-[#1E293B]"
                  >
                    Email Pendaftaran
                  </label>
                  <input
                    id="lookup-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@student.mercubuana.ac.id"
                    className="field"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full"
            >
              <IconSearch size={16} />
              <span>{loading ? "Mencari Tiket..." : "Buka Pass Tiket Saya"}</span>
            </button>
          </form>
        </section>

        {matchedTickets.length > 1 && (
          <section className="surface-solid p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-base font-extrabold text-[#131822]">
                Ditemukan {matchedTickets.length} Pass Kegiatan
              </h2>
              <p className="text-xs text-[#475569]">
                Pilih kegiatan di bawah untuk membuka halaman E-Tiket dan E-Sertifikat Anda.
              </p>
            </div>
            <div className="space-y-2.5">
              {matchedTickets.map((item) => {
                const resolvedCode = item.ticketPublicCode || item.id;
                return (
                  <Link
                    key={item.id}
                    href={`/tiket/${encodeURIComponent(resolvedCode)}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 transition-colors hover:border-[#0056A3] hover:bg-white"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="truncate text-sm font-bold text-[#131822]">
                        {item.eventTitle || "Kegiatan Kewirausahaan UMB"}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                        {item.eventDate && (
                          <span>{formatIndonesianDate(item.eventDate)}</span>
                        )}
                        <span className="font-mono-num font-bold text-[#003366]">
                          {resolvedCode}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {item.checkInAt && (
                          <span className="pill pill-positive">Check-In</span>
                        )}
                        {item.checkOutAt && (
                          <span className="pill pill-positive">Check-Out</span>
                        )}
                        {item.certificate && (
                          <span className="pill pill-brand">Sertifikat Terbit</span>
                        )}
                      </div>
                    </div>
                    <IconArrowRight size={18} className="shrink-0 text-[#003366]" />
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </PublicLayout>
  );
}
