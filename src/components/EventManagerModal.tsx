"use client";

import React, { useEffect, useState } from "react";
import { AttendanceMode, BureauEvent } from "@/lib/types";
import { apiFetchJson } from "@/lib/db-service";
import { getWibDateString } from "@/lib/api-utils";
import { ModalShell } from "@/components/ui/ModalShell";
import { IconCalendar } from "@/components/ui/Icons";

export interface SignerOption {
  id: string;
  fullName: string;
  nipOrNim?: string | null;
  title: string;
}

interface EventManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingEvent?: BureauEvent | null;
  signers: SignerOption[];
  initialDraft?: { title?: string; description?: string } | null;
  onSaved: (event: BureauEvent) => void;
}

function slugifyTitle(val: string): string {
  return val
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 72);
}

export function EventManagerModal({
  isOpen,
  onClose,
  editingEvent = null,
  signers,
  initialDraft = null,
  onSaved,
}: EventManagerModalProps) {
  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEditedManually, setSlugEditedManually] = useState(false);
  const [category, setCategory] = useState<BureauEvent["category"]>("Seminar");
  const [format, setFormat] = useState<BureauEvent["format"]>("Offline");
  const [description, setDescription] = useState("");
  const [speakerName, setSpeakerName] = useState("");
  const [speakerRole, setSpeakerRole] = useState("");
  const [locationName, setLocationName] = useState("");
  const [mapsUrl, setMapsUrl] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("12:00");
  const [quota, setQuota] = useState(150);
  const [checkinMode, setCheckinMode] = useState<AttendanceMode>("HYBRID");
  const [checkoutMode, setCheckoutMode] = useState<AttendanceMode>("PROJECTOR");
  const [certNumberPrefix, setCertNumberPrefix] = useState("SERT/KWU-UMB/2026");
  const [signerUserId, setSignerUserId] = useState("");
  const [classFasttrackCode, setClassFasttrackCode] = useState("");
  const [clearFasttrackCode, setClearFasttrackCode] = useState(false);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setClearFasttrackCode(false);
    if (editingEvent) {
      setTitle(editingEvent.title);
      setSlug(editingEvent.slug);
      setSlugEditedManually(true);
      setCategory(editingEvent.category || "Seminar");
      setFormat(editingEvent.format || "Offline");
      setDescription(editingEvent.description || "");
      setSpeakerName(editingEvent.speakerName);
      setSpeakerRole(editingEvent.speakerRole || "");
      setLocationName(editingEvent.locationName);
      setMapsUrl(editingEvent.mapsUrl || "");
      setEventDate(editingEvent.eventDate);
      setStartTime(editingEvent.startTime || "09:00");
      setEndTime(editingEvent.endTime || "12:00");
      setQuota(editingEvent.quota || 150);
      setCheckinMode(editingEvent.checkinMode || "HYBRID");
      setCheckoutMode(editingEvent.checkoutMode || "PROJECTOR");
      setCertNumberPrefix(editingEvent.certNumberPrefix || "SERT/KWU-UMB/2026");
      setSignerUserId(editingEvent.signerUserId || "");
      setClassFasttrackCode("");
    } else {
      const nextTitle = initialDraft?.title || "";
      const todayWib = getWibDateString();
      setTitle(nextTitle);
      setSlug(slugifyTitle(nextTitle));
      setSlugEditedManually(false);
      setCategory("Seminar");
      setFormat("Offline");
      setDescription(initialDraft?.description || "");
      setSpeakerName("");
      setSpeakerRole("");
      setLocationName("Auditorium Universitas Mercu Buana");
      setMapsUrl("");
      setEventDate(todayWib);
      setStartTime("09:00");
      setEndTime("12:00");
      setQuota(150);
      setCheckinMode("HYBRID");
      setCheckoutMode("PROJECTOR");
      setCertNumberPrefix("");
      setSignerUserId("");
      setClassFasttrackCode("");
    }
  }, [isOpen, editingEvent, initialDraft]);

  useEffect(() => {
    if (!isOpen || editingEvent) return;
    if (!signerUserId && signers.length > 0) {
      setSignerUserId(signers[0].id);
    }
  }, [isOpen, editingEvent, signers, signerUserId]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSaving(true);

    const payload: Record<string, unknown> = {
      title: title.trim(),
      category,
      format,
      description: description.trim(),
      speakerName: speakerName.trim(),
      speakerRole: speakerRole.trim(),
      locationName: locationName.trim(),
      mapsUrl: mapsUrl.trim(),
      eventDate,
      startTime,
      endTime,
      quota: Number(quota),
      checkinMode,
      checkoutMode,
      certNumberPrefix: certNumberPrefix.trim(),
      signerUserId: signerUserId || null,
    };

    if (!editingEvent) {
      payload.slug = slug.trim() || slugifyTitle(title);
    }
    if (clearFasttrackCode) {
      payload.classFasttrackCode = "";
    } else if (classFasttrackCode.trim()) {
      payload.classFasttrackCode = classFasttrackCode.trim();
    }

    const endpoint = editingEvent
      ? `/api/staf/events/${encodeURIComponent(editingEvent.id)}`
      : "/api/staf/events";
    const method = editingEvent ? "PATCH" : "POST";

    const res = await apiFetchJson<{ ok: boolean; event?: BureauEvent; message?: string }>(
      endpoint,
      {
        method,
        body: JSON.stringify(payload),
      }
    );
    setSaving(false);

    if (!res.ok || !res.data?.event) {
      setErrorMsg(res.message || "Gagal menyimpan data kegiatan.");
      return;
    }

    onSaved(res.data.event);
    onClose();
  };

  return (
    <ModalShell
      onClose={onClose}
      maxWidthClass="max-w-3xl"
      titleId="event-manager-modal-title"
      badge={
        <span className="pill pill-positive">
          <IconCalendar size={13} /> Kegiatan Gratis Biro KWU
        </span>
      }
      title={editingEvent ? "Ubah Konfigurasi Kegiatan" : "Terbitkan Kegiatan Baru"}
      subtitle="Seluruh kegiatan Biro Kewirausahaan terbuka gratis dengan presensi QR dan E-Sertifikat resmi."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-[#FCA5A5] bg-[#FFEDEA] px-4 py-3 text-xs font-semibold text-[#831C1E]"
          >
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="ev-title" className="mb-1 block text-xs font-bold text-[#1E293B]">
              Judul Kegiatan <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              id="ev-title"
              type="text"
              required
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (!editingEvent && !slugEditedManually) {
                  setSlug(slugifyTitle(e.target.value));
                }
              }}
              placeholder="Contoh: Seminar Nasional Kewirausahaan Digital 2026"
              className="field"
            />
          </div>

          {!editingEvent && (
            <div className="sm:col-span-2">
              <label htmlFor="ev-slug" className="mb-1 block text-xs font-bold text-[#1E293B]">
                Tautan Singkat Kegiatan <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                id="ev-slug"
                type="text"
                required
                value={slug}
                onChange={(e) => {
                  setSlugEditedManually(true);
                  setSlug(e.target.value);
                }}
                placeholder="seminar-kewirausahaan-digital-2026"
                className="field font-mono-num"
              />
            </div>
          )}

          <div>
            <label htmlFor="ev-cat" className="mb-1 block text-xs font-bold text-[#1E293B]">
              Kategori
            </label>
            <select
              id="ev-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value as BureauEvent["category"])}
              className="field"
            >
              {["Seminar", "Workshop", "Pelatihan", "Lomba", "Expo", "Meetup"].map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ev-format" className="mb-1 block text-xs font-bold text-[#1E293B]">
              Format Pelaksanaan
            </label>
            <select
              id="ev-format"
              value={format}
              onChange={(e) => setFormat(e.target.value as BureauEvent["format"])}
              className="field"
            >
              <option value="Offline">Offline (Tatap Muka)</option>
              <option value="Online">Online (Daring)</option>
              <option value="Hybrid">Hybrid</option>
            </select>
          </div>

          <div>
            <label htmlFor="ev-speaker" className="mb-1 block text-xs font-bold text-[#1E293B]">
              Nama Narasumber <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              id="ev-speaker"
              type="text"
              required
              value={speakerName}
              onChange={(e) => setSpeakerName(e.target.value)}
              placeholder="Nama lengkap & gelar narasumber"
              className="field"
            />
          </div>

          <div>
            <label htmlFor="ev-speaker-role" className="mb-1 block text-xs font-bold text-[#1E293B]">
              Jabatan / Instansi Narasumber
            </label>
            <input
              id="ev-speaker-role"
              type="text"
              value={speakerRole}
              onChange={(e) => setSpeakerRole(e.target.value)}
              placeholder="Contoh: Pendiri Startup & Praktisi Bisnis"
              className="field"
            />
          </div>

          <div>
            <label htmlFor="ev-loc" className="mb-1 block text-xs font-bold text-[#1E293B]">
              Lokasi / Ruangan <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              id="ev-loc"
              type="text"
              required
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
              className="field"
            />
          </div>

          <div>
            <label htmlFor="ev-maps" className="mb-1 block text-xs font-bold text-[#1E293B]">
              Tautan Peta / Rapat Daring (Opsional)
            </label>
            <input
              id="ev-maps"
              type="url"
              value={mapsUrl}
              onChange={(e) => setMapsUrl(e.target.value)}
              placeholder="https://maps.google.com/..."
              className="field"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <div>
            <label htmlFor="ev-date" className="mb-1 block text-xs font-bold text-[#1E293B]">
              Tanggal <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              id="ev-date"
              type="date"
              required
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="field font-mono-num"
            />
          </div>
          <div>
            <label htmlFor="ev-start" className="mb-1 block text-xs font-bold text-[#1E293B]">
              Jam Mulai <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              id="ev-start"
              type="time"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="field font-mono-num"
            />
          </div>
          <div>
            <label htmlFor="ev-end" className="mb-1 block text-xs font-bold text-[#1E293B]">
              Jam Selesai <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              id="ev-end"
              type="time"
              required
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="field font-mono-num"
            />
          </div>
          <div>
            <label htmlFor="ev-quota" className="mb-1 block text-xs font-bold text-[#1E293B]">
              Kuota Kursi <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              id="ev-quota"
              type="number"
              min={1}
              max={10000}
              required
              value={quota}
              onChange={(e) => setQuota(Number(e.target.value))}
              className="field font-mono-num"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="ev-signer" className="mb-1 block text-xs font-bold text-[#1E293B]">
              Pejabat Penandatangan E-Sertifikat
            </label>
            <select
              id="ev-signer"
              value={signerUserId}
              onChange={(e) => setSignerUserId(e.target.value)}
              className="field"
            >
              <option value="">Otomatis (Pejabat aktif yang berwenang)</option>
              {signers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.title})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="ev-cert-prefix" className="mb-1 block text-xs font-bold text-[#1E293B]">
              Awalan Nomor Sertifikat
            </label>
            <input
              id="ev-cert-prefix"
              type="text"
              value={certNumberPrefix}
              onChange={(e) => setCertNumberPrefix(e.target.value)}
              className="field font-mono-num"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="ev-in-mode" className="mb-1 block text-xs font-bold text-[#1E293B]">
              Metode Check-In
            </label>
            <select
              id="ev-in-mode"
              value={checkinMode}
              onChange={(e) => setCheckinMode(e.target.value as AttendanceMode)}
              className="field"
            >
              <option value="HYBRID">Gabungan (Gerbang & Proyektor)</option>
              <option value="GATEKEEPER">Pemindai Petugas Gerbang</option>
              <option value="PROJECTOR">Mandiri via Proyektor</option>
            </select>
          </div>
          <div>
            <label htmlFor="ev-out-mode" className="mb-1 block text-xs font-bold text-[#1E293B]">
              Metode Check-Out
            </label>
            <select
              id="ev-out-mode"
              value={checkoutMode}
              onChange={(e) => setCheckoutMode(e.target.value as AttendanceMode)}
              className="field"
            >
              <option value="PROJECTOR">Mandiri via Proyektor</option>
              <option value="HYBRID">Gabungan (Gerbang & Proyektor)</option>
              <option value="GATEKEEPER">Pemindai Petugas Gerbang</option>
            </select>
          </div>
          <div>
            <label htmlFor="ev-fasttrack" className="mb-1 block text-xs font-bold text-[#1E293B]">
              Kode Jalur Kelas (Opsional)
            </label>
            <input
              id="ev-fasttrack"
              type="text"
              disabled={clearFasttrackCode}
              value={classFasttrackCode}
              onChange={(e) => setClassFasttrackCode(e.target.value)}
              placeholder={editingEvent ? "Isi jika ingin mengganti kode" : "Opsional"}
              className="field font-mono-num"
            />
            {editingEvent && (
              <label className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-[#475569] cursor-pointer">
                <input
                  type="checkbox"
                  checked={clearFasttrackCode}
                  onChange={(e) => {
                    setClearFasttrackCode(e.target.checked);
                    if (e.target.checked) setClassFasttrackCode("");
                  }}
                  className="h-3.5 w-3.5 rounded border-[#94A3B8]"
                />
                <span>Nonaktifkan kode jalur kelas</span>
              </label>
            )}
          </div>
        </div>

        <div>
          <label htmlFor="ev-desc" className="mb-1 block text-xs font-bold text-[#1E293B]">
            Deskripsi Kegiatan
          </label>
          <textarea
            id="ev-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Jelaskan manfaat, susunan singkat, dan informasi penting bagi calon peserta..."
            className="field"
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button type="button" onClick={onClose} className="btn-glass">
            Batal
          </button>
          <button type="submit" disabled={saving} className="btn-primary">
            {saving
              ? "Menyimpan..."
              : editingEvent
              ? "Simpan Perubahan"
              : "Terbitkan Kegiatan"}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
