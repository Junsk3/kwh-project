"use client";

import React, { useEffect, useState } from "react";
import {
  AiCopywriterOutput,
  AiEvaluationSummaryOutput,
  BureauEvent,
} from "@/lib/types";
import { apiFetchJson } from "@/lib/db-service";
import { ModalShell } from "@/components/ui/ModalShell";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { IconCopy, IconSparkles } from "@/components/ui/Icons";

interface AiEventAssistantModalProps {
  isOpen: boolean;
  onClose: () => void;
  events: BureauEvent[];
  defaultEventId?: string;
  defaultMode?: "COPYWRITER" | "EVALUATION_SUMMARY";
  onApplyCopy?: (payload: { title: string; description: string }) => void;
}

export function AiEventAssistantModal({
  isOpen,
  onClose,
  events,
  defaultEventId = "",
  defaultMode = "COPYWRITER",
  onApplyCopy,
}: AiEventAssistantModalProps) {
  const [mode, setMode] = useState<"COPYWRITER" | "EVALUATION_SUMMARY">(defaultMode);

  // Copywriter form
  const [topic, setTopic] = useState("");
  const [targetAudience, setTargetAudience] = useState("Mahasiswa S1 Universitas Mercu Buana");
  const [tone, setTone] = useState<"FORMAL" | "SANTAI" | "SINGKAT">("FORMAL");
  const [speakerName, setSpeakerName] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [locationName, setLocationName] = useState("");
  const [copyResult, setCopyResult] = useState<AiCopywriterOutput | null>(null);

  // Evaluation summary form
  const [selectedEventId, setSelectedEventId] = useState(
    defaultEventId || events[0]?.id || ""
  );
  const [evalStats, setEvalStats] = useState<{
    totalRespondents: number;
    averageRating: number;
  } | null>(null);
  const [evalSummary, setEvalSummary] = useState<AiEvaluationSummaryOutput | null>(null);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setMode(defaultMode);
    setErrorMsg(null);
    setCopyResult(null);
    setEvalSummary(null);
    setEvalStats(null);
    setCopiedField(null);
  }, [isOpen, defaultMode]);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedEventId((curr) => {
      if (defaultEventId && events.some((e) => e.id === defaultEventId)) {
        return defaultEventId;
      }
      if (curr && events.some((e) => e.id === curr)) {
        return curr;
      }
      return events[0]?.id || "";
    });
  }, [isOpen, defaultEventId, events]);

  if (!isOpen) return null;

  const handleCopyText = async (label: string, text: string) => {
    const clean = (text || "").trim();
    if (!clean) return;
    try {
      await navigator.clipboard.writeText(clean);
      setCopiedField(label);
      setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleGenerateCopy = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setCopyResult(null);
    setLoading(true);
    const res = await apiFetchJson<{
      ok: boolean;
      result?: AiCopywriterOutput;
      message?: string;
    }>("/api/staf/ai-assist", {
      method: "POST",
      body: JSON.stringify({
        mode: "COPYWRITER",
        topic: topic.trim(),
        targetAudience: targetAudience.trim(),
        tone,
        speakerName: speakerName.trim() || undefined,
        eventDate: eventDate || undefined,
        locationName: locationName.trim() || undefined,
      }),
    });
    setLoading(false);

    if (!res.ok || !res.data?.result) {
      setErrorMsg(res.message || "Gagal menyusun draf publikasi dengan Asisten AI.");
      return;
    }

    const r = res.data.result;
    setCopyResult({
      suggestedTitle: r.suggestedTitle || topic.trim(),
      description: r.description || "",
      keyTakeaways: Array.isArray(r.keyTakeaways) ? r.keyTakeaways : [],
      whatsappBroadcast: r.whatsappBroadcast || r.waBroadcast || "",
      instagramCaption: r.instagramCaption || r.igCaption || "",
    });
  };

  const handleSummarizeFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setEvalSummary(null);
    setEvalStats(null);
    if (!selectedEventId) {
      setErrorMsg("Pilih kegiatan terlebih dahulu.");
      return;
    }

    setLoading(true);
    const res = await apiFetchJson<{
      ok: boolean;
      stats?: { totalRespondents: number; averageRating: number };
      summary?: AiEvaluationSummaryOutput;
      message?: string;
    }>("/api/staf/ai-assist", {
      method: "POST",
      body: JSON.stringify({
        mode: "EVALUATION_SUMMARY",
        eventId: selectedEventId,
      }),
    });
    setLoading(false);

    if (!res.ok || !res.data?.summary) {
      setErrorMsg(res.message || "Gagal merangkum evaluasi peserta.");
      return;
    }

    const s = res.data.summary;
    setEvalStats(res.data.stats || null);
    setEvalSummary({
      headline: s.headline || "",
      executiveSummary: s.executiveSummary || s.lpjParagraph || s.headline || "",
      strengths: Array.isArray(s.strengths) ? s.strengths : [],
      improvements: Array.isArray(s.improvements) ? s.improvements : [],
      actionItems: Array.isArray(s.actionItems) ? s.actionItems : [],
      lpjParagraph: s.lpjParagraph || s.executiveSummary || "",
    });
  };

  return (
    <ModalShell
      onClose={onClose}
      maxWidthClass="max-w-3xl"
      titleId="ai-assist-modal-title"
      badge={
        <span className="pill pill-brand">
          <IconSparkles size={13} /> Asisten AI Gemini
        </span>
      }
      title="Asisten Penulisan & Analisis Evaluasi Acara"
      subtitle="Bantu penyusunan materi publikasi kegiatan dan ringkasan masukan peserta secara cepat."
    >
      <div className="space-y-5">
        <div className="flex justify-center">
          <SegmentedControl
            ariaLabel="Mode Asisten AI"
            value={mode}
            onChange={(val) => {
              setMode(val);
              setErrorMsg(null);
            }}
            options={[
              { value: "COPYWRITER", label: "Penulis Publikasi Acara" },
              { value: "EVALUATION_SUMMARY", label: "Ringkasan Evaluasi Peserta" },
            ]}
          />
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-[#FCA5A5] bg-[#FFEDEA] px-4 py-3 text-xs font-semibold text-[#831C1E]"
          >
            {errorMsg}
          </div>
        )}

        {mode === "COPYWRITER" ? (
          <div className="space-y-5">
            <form onSubmit={handleGenerateCopy} className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="ai-topic" className="mb-1 block text-xs font-bold text-[#1E293B]">
                    Topik / Tema Kegiatan <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="ai-topic"
                    type="text"
                    required
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="Contoh: Validasi Ide Startup Kampus"
                    className="field"
                  />
                </div>
                <div>
                  <label htmlFor="ai-audience" className="mb-1 block text-xs font-bold text-[#1E293B]">
                    Sasaran Peserta <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="ai-audience"
                    type="text"
                    required
                    value={targetAudience}
                    onChange={(e) => setTargetAudience(e.target.value)}
                    className="field"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label htmlFor="ai-tone" className="mb-1 block text-xs font-bold text-[#1E293B]">
                    Gaya Bahasa
                  </label>
                  <select
                    id="ai-tone"
                    value={tone}
                    onChange={(e) =>
                      setTone(e.target.value as "FORMAL" | "SANTAI" | "SINGKAT")
                    }
                    className="field"
                  >
                    <option value="FORMAL">Formal Akademik</option>
                    <option value="SANTAI">Santai & Komunikatif</option>
                    <option value="SINGKAT">Ringkas & Langsung</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="ai-speaker" className="mb-1 block text-xs font-bold text-[#1E293B]">
                    Narasumber (Opsional)
                  </label>
                  <input
                    id="ai-speaker"
                    type="text"
                    value={speakerName}
                    onChange={(e) => setSpeakerName(e.target.value)}
                    placeholder="Nama narasumber"
                    className="field"
                  />
                </div>
                <div>
                  <label htmlFor="ai-date" className="mb-1 block text-xs font-bold text-[#1E293B]">
                    Tanggal (Opsional)
                  </label>
                  <input
                    id="ai-date"
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="field font-mono-num"
                  />
                </div>
                <div>
                  <label htmlFor="ai-loc" className="mb-1 block text-xs font-bold text-[#1E293B]">
                    Lokasi (Opsional)
                  </label>
                  <input
                    id="ai-loc"
                    type="text"
                    value={locationName}
                    onChange={(e) => setLocationName(e.target.value)}
                    placeholder="Auditorium Tower"
                    className="field"
                  />
                </div>
              </div>

              <button type="submit" disabled={loading} className="btn-primary w-full">
                <IconSparkles size={16} />
                <span>{loading ? "Menyusun Materi..." : "Susun Draf Publikasi"}</span>
              </button>
            </form>

            {copyResult && (
              <div className="space-y-3 rounded-2xl border border-[#CBD5E1] bg-[#F8FAFC] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-extrabold text-[#003366]">
                    Hasil Rekomendasi Publikasi
                  </h3>
                  {onApplyCopy && (
                    <button
                      type="button"
                      onClick={() => {
                        onApplyCopy({
                          title: copyResult.suggestedTitle || topic.trim(),
                          description: copyResult.description,
                        });
                        onClose();
                      }}
                      className="btn-primary !min-h-[38px] !text-xs"
                    >
                      Terapkan ke Form Acara
                    </button>
                  )}
                </div>

                {[
                  { key: "title", label: "Saran Judul", text: copyResult.suggestedTitle },
                  { key: "desc", label: "Deskripsi Katalog", text: copyResult.description },
                  {
                    key: "wa",
                    label: "Pesan Broadcast WhatsApp",
                    text: copyResult.whatsappBroadcast,
                  },
                  {
                    key: "ig",
                    label: "Takarir Instagram",
                    text: copyResult.instagramCaption,
                  },
                ].map((block) => (
                  <div
                    key={block.key}
                    className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#475569]">{block.label}</span>
                      <button
                        type="button"
                        onClick={() => handleCopyText(block.key, block.text)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0056A3] hover:underline"
                      >
                        <IconCopy size={13} />
                        <span>{copiedField === block.key ? "Tersalin" : "Salin"}</span>
                      </button>
                    </div>
                    <p className="whitespace-pre-line text-sm text-[#1E293B]">
                      {block.text || "-"}
                    </p>
                  </div>
                ))}

                {copyResult.keyTakeaways.length > 0 && (
                  <div className="rounded-xl border border-[#E2E8F0] bg-white p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#475569]">
                        Poin Manfaat Peserta
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(
                            "takeaways",
                            copyResult.keyTakeaways.map((t) => `- ${t}`).join("\n")
                          )
                        }
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0056A3] hover:underline"
                      >
                        <IconCopy size={13} />
                        <span>{copiedField === "takeaways" ? "Tersalin" : "Salin"}</span>
                      </button>
                    </div>
                    <ul className="list-disc space-y-1 pl-5 text-sm text-[#1E293B]">
                      {copyResult.keyTakeaways.map((point, idx) => (
                        <li key={idx}>{point}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            <form onSubmit={handleSummarizeFeedback} className="space-y-4">
              <div>
                <label htmlFor="ai-eval-event" className="mb-1.5 block text-xs font-bold text-[#1E293B]">
                  Pilih Kegiatan untuk Dianalisis
                </label>
                <select
                  id="ai-eval-event"
                  value={selectedEventId}
                  onChange={(e) => setSelectedEventId(e.target.value)}
                  className="field"
                >
                  {events.length === 0 && <option value="">Belum ada kegiatan</option>}
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={loading || !selectedEventId}
                className="btn-primary w-full"
              >
                <IconSparkles size={16} />
                <span>
                  {loading ? "Menganalisis Evaluasi..." : "Rangkum Evaluasi Peserta"}
                </span>
              </button>
            </form>

            {evalSummary && (
              <div className="space-y-4 rounded-2xl border border-[#CBD5E1] bg-[#F8FAFC] p-5">
                {evalStats && (
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="pill pill-brand font-mono-num">
                      {evalStats.totalRespondents} Responden
                    </span>
                    <span className="pill pill-positive font-mono-num">
                      Rata-rata {evalStats.averageRating} / 5.0
                    </span>
                  </div>
                )}

                {evalSummary.headline && (
                  <div className="rounded-xl border border-[#93C5FD] bg-[#EBF3FC] px-4 py-3 text-sm font-bold text-[#003366]">
                    {evalSummary.headline}
                  </div>
                )}

                <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#475569]">
                      Ringkasan Eksekutif
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText("exec", evalSummary.executiveSummary)
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0056A3] hover:underline"
                    >
                      <IconCopy size={13} />
                      <span>{copiedField === "exec" ? "Tersalin" : "Salin"}</span>
                    </button>
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#131822]">
                    {evalSummary.executiveSummary}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-[#6EE7B7] bg-[#F0FDF4] p-4">
                    <div className="text-xs font-bold text-[#047857]">Poin Kekuatan</div>
                    {evalSummary.strengths.length > 0 ? (
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[#04250E]">
                        {evalSummary.strengths.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 text-xs text-[#475569]">Belum ada catatan khusus.</p>
                    )}
                  </div>
                  <div className="rounded-xl border border-[#FCD34D] bg-[#FFFBEB] p-4">
                    <div className="text-xs font-bold text-[#92400E]">Area Perbaikan</div>
                    {evalSummary.improvements.length > 0 ? (
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[#92400E]">
                        {evalSummary.improvements.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 text-xs text-[#475569]">Belum ada saran perbaikan.</p>
                    )}
                  </div>
                </div>

                {evalSummary.actionItems.length > 0 && (
                  <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                    <div className="text-xs font-bold text-[#003366]">
                      Rekomendasi Tindak Lanjut
                    </div>
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[#334155]">
                      {evalSummary.actionItems.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {evalSummary.lpjParagraph && (
                  <div className="rounded-xl border border-[#E2E8F0] bg-white p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#003366]">
                        Paragraf Siap Salin untuk LPJ
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyText("lpj", evalSummary.lpjParagraph)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0056A3] hover:underline"
                      >
                        <IconCopy size={13} />
                        <span>{copiedField === "lpj" ? "Tersalin" : "Salin LPJ"}</span>
                      </button>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#334155]">
                      {evalSummary.lpjParagraph}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </ModalShell>
  );
}
