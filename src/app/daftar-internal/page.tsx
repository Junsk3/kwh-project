"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { StudyProgram } from "@/lib/types";
import { apiFetchJson } from "@/lib/db-service";
import { PublicLayout } from "@/components/layouts/PublicLayout";
import {
  IconArrowLeft,
  IconCheckCircle,
  IconUserCheck,
} from "@/components/ui/Icons";

type RequestedInternalRole = "INTERN" | "STAFF" | "ADMIN";

export default function RegisterInternalAccountPage() {
  const [studyPrograms, setStudyPrograms] = useState<StudyProgram[]>([]);
  const [requestedRole, setRequestedRole] = useState<RequestedInternalRole>("INTERN");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [nipOrNim, setNipOrNim] = useState("");
  const [studyProgramId, setStudyProgramId] = useState("");
  const [title, setTitle] = useState("");
  const [phoneWa, setPhoneWa] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [prodiLoadWarning, setProdiLoadWarning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);

  useEffect(() => {
    apiFetchJson<{ ok: boolean; items: StudyProgram[] }>("/api/public/study-programs").then(
      (res) => {
        if (res.ok && res.data?.items) {
          setStudyPrograms(res.data.items);
          setProdiLoadWarning(false);
        } else {
          setProdiLoadWarning(true);
        }
      }
    );
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (password !== confirmPassword) {
      setErrorMsg("Konfirmasi kata sandi tidak cocok dengan kata sandi yang dimasukkan.");
      return;
    }

    if (requestedRole === "INTERN" && !nipOrNim.trim()) {
      setErrorMsg("Nomor Induk Mahasiswa (NIM) wajib diisi untuk mahasiswa magang.");
      return;
    }

    setSubmitting(true);
    const res = await apiFetchJson<{ ok: boolean; message: string }>(
      "/api/auth/register",
      {
        method: "POST",
        body: JSON.stringify({
          requestedRole,
          fullName: fullName.trim(),
          email: email.trim(),
          usernameOrNim:
            requestedRole === "INTERN" && nipOrNim.trim()
              ? nipOrNim.trim()
              : email.trim(),
          nipOrNim: nipOrNim.trim() || undefined,
          studyProgramId: requestedRole === "INTERN" && studyProgramId ? studyProgramId : undefined,
          title: title.trim() || undefined,
          phoneWa: phoneWa.trim() || undefined,
          password,
        }),
      }
    );
    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.message || "Gagal mengirim pengajuan akun. Periksa kembali data Anda.");
      return;
    }

    setSubmittedMessage(
      res.message ||
        "Pengajuan akun berhasil dikirim. Mohon tunggu persetujuan dari Administrator Utama sebelum masuk ke portal."
    );
  };

  return (
    <PublicLayout>
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
        <div className="mb-4">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#003366] hover:underline"
          >
            <IconArrowLeft size={16} />
            <span>Kembali ke Halaman Masuk</span>
          </Link>
        </div>

        <section className="surface-solid p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#EBF3FC] text-[#003366]">
              <IconUserCheck size={22} />
            </div>
            <h1 className="text-2xl font-extrabold text-[#131822]">
              Pengajuan Akun Tim Internal
            </h1>
            <p className="text-sm text-[#475569]">
              Daftarkan diri Anda sebagai Mahasiswa Magang, Staf Operasional, atau Pimpinan Biro Kewirausahaan. Akun akan aktif setelah ditinjau dan disetujui oleh Administrator Utama.
            </p>
          </div>

          {submittedMessage ? (
            <div className="rounded-2xl border border-[#6EE7B7] bg-[#DCFAE5] p-6 space-y-4 text-[#04250E]">
              <div className="flex items-center gap-2 text-base font-extrabold">
                <IconCheckCircle size={20} />
                <span>Pengajuan Akun Diterima</span>
              </div>
              <p className="text-sm leading-relaxed">{submittedMessage}</p>
              <div className="flex flex-wrap gap-2.5 pt-1">
                <Link href="/login" className="btn-primary">
                  Ke Halaman Masuk
                </Link>
                <Link href="/acara" className="btn-glass">
                  Lihat Katalog Acara
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#FCA5A5] bg-[#FFEDEA] px-4 py-3 text-xs font-semibold text-[#831C1E]"
                >
                  {errorMsg}
                </div>
              )}

              <div>
                <span className="mb-2 block text-xs font-bold text-[#1E293B]">
                  Peran yang Diajukan <span className="text-[#B91C1C]">*</span>
                </span>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {[
                    {
                      value: "INTERN" as const,
                      title: "Mahasiswa Magang",
                      desc: "Akses papan tugas, logbook harian, dan posko scanner.",
                    },
                    {
                      value: "STAFF" as const,
                      title: "Staf Operasional",
                      desc: "Kelola acara, delegasi tugas, dan paraf logbook.",
                    },
                    {
                      value: "ADMIN" as const,
                      title: "Pimpinan / Admin",
                      desc: "Pengelolaan penuh acara serta otoritas penandatangan.",
                    },
                  ].map((opt) => {
                    const active = requestedRole === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setRequestedRole(opt.value)}
                        aria-pressed={active}
                        className={`rounded-xl border p-3.5 text-left transition-colors ${
                          active
                            ? "border-[#003366] bg-[#EBF3FC] text-[#003366]"
                            : "border-[#CBD5E1] bg-white text-[#1E293B] hover:border-[#94A3B8]"
                        }`}
                      >
                        <div className="text-sm font-bold">{opt.title}</div>
                        <div className="mt-1 text-xs text-[#475569]">{opt.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="reg-int-name"
                    className="mb-1.5 block text-xs font-bold text-[#1E293B]"
                  >
                    Nama Lengkap <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="reg-int-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Nama lengkap sesuai identitas"
                    className="field"
                  />
                </div>
                <div>
                  <label
                    htmlFor="reg-int-email"
                    className="mb-1.5 block text-xs font-bold text-[#1E293B]"
                  >
                    Email Resmi <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="reg-int-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@mercubuana.ac.id"
                    className="field"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="reg-int-id"
                    className="mb-1.5 block text-xs font-bold text-[#1E293B]"
                  >
                    {requestedRole === "INTERN"
                      ? "Nomor Induk Mahasiswa (NIM)"
                      : "NIP / NIDN (Opsional)"}
                    {requestedRole === "INTERN" && (
                      <span className="text-[#B91C1C]"> *</span>
                    )}
                  </label>
                  <input
                    id="reg-int-id"
                    type="text"
                    required={requestedRole === "INTERN"}
                    value={nipOrNim}
                    onChange={(e) => setNipOrNim(e.target.value)}
                    placeholder={
                      requestedRole === "INTERN"
                        ? "Contoh: 41522010012"
                        : "Contoh: 198501012012011001"
                    }
                    className="field font-mono-num"
                  />
                </div>
                <div>
                  <label
                    htmlFor="reg-int-wa"
                    className="mb-1.5 block text-xs font-bold text-[#1E293B]"
                  >
                    Nomor WhatsApp
                  </label>
                  <input
                    id="reg-int-wa"
                    type="tel"
                    value={phoneWa}
                    onChange={(e) => setPhoneWa(e.target.value)}
                    placeholder="08xxxxxxxxxx"
                    className="field font-mono-num"
                  />
                </div>
              </div>

              {requestedRole === "INTERN" ? (
                <div>
                  <label
                    htmlFor="reg-int-prodi"
                    className="mb-1.5 block text-xs font-bold text-[#1E293B]"
                  >
                    Program Studi
                  </label>
                  <select
                    id="reg-int-prodi"
                    value={studyProgramId}
                    onChange={(e) => setStudyProgramId(e.target.value)}
                    className="field"
                  >
                    <option value="">Pilih program studi...</option>
                    {studyPrograms.map((sp) => (
                      <option key={sp.id} value={sp.id}>
                        {sp.name} ({sp.facultyName})
                      </option>
                    ))}
                  </select>
                  {prodiLoadWarning && (
                    <p className="mt-1 text-xs text-[#92400E]">
                      Daftar program studi gagal dimuat sementara. Anda tetap dapat mengirim pengajuan tanpa memilih program studi.
                    </p>
                  )}
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="reg-int-title"
                    className="mb-1.5 block text-xs font-bold text-[#1E293B]"
                  >
                    Jabatan / Divisi di Biro Kewirausahaan
                  </label>
                  <input
                    id="reg-int-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Contoh: Kepala Biro Kewirausahaan / Staf Acara"
                    className="field"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="reg-int-pw"
                    className="mb-1.5 block text-xs font-bold text-[#1E293B]"
                  >
                    Kata Sandi <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="reg-int-pw"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min. 8 karakter (huruf & angka)"
                    className="field"
                  />
                </div>
                <div>
                  <label
                    htmlFor="reg-int-pw2"
                    className="mb-1.5 block text-xs font-bold text-[#1E293B]"
                  >
                    Konfirmasi Kata Sandi <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="reg-int-pw2"
                    type="password"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi kata sandi Anda"
                    className="field"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="btn-primary w-full"
              >
                {submitting ? "Mengirim Pengajuan..." : "Kirim Pengajuan Akun"}
              </button>
            </form>
          )}
        </section>
      </div>
    </PublicLayout>
  );
}
