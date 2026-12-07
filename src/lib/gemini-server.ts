export type CopyTone = "FORMAL" | "SANTAI" | "SINGKAT";

export interface GeminiEventCopyOutput {
  suggestedTitle: string;
  description: string;
  keyTakeaways: string[];
  whatsappBroadcast: string;
  instagramCaption: string;
  waBroadcast: string;
  igCaption: string;
}

export interface GeminiEvaluationSummaryOutput {
  headline: string;
  executiveSummary: string;
  strengths: string[];
  improvements: string[];
  actionItems: string[];
  lpjParagraph: string;
}

const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const FALLBACK_GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-2.5-flash-lite",
];

export function resolveGeminiEndpointUrl(
  _apiKey: string,
  model: string
): string {
  const cleanModel = encodeURIComponent(model.trim() || DEFAULT_GEMINI_MODEL);
  return `https://generativelanguage.googleapis.com/v1beta/models/${cleanModel}:generateContent`;
}

function getCandidateModels(): string[] {
  const envModel = process.env.GEMINI_MODEL?.trim();
  const list: string[] = [];
  if (envModel) list.push(envModel);
  for (const m of FALLBACK_GEMINI_MODELS) {
    if (!list.includes(m)) list.push(m);
  }
  return list;
}

function stripJsonCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const body = match ? match[1].trim() : trimmed;
  const firstBrace = body.indexOf("{");
  const lastBrace = body.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return body.slice(firstBrace, lastBrace + 1);
  }
  return body;
}

function extractTextFromGeminiPayload(payload: Record<string, any>): string {
  const parts = payload?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return "";
  const nonThoughtTexts = parts
    .filter((p: any) => p && typeof p.text === "string" && !p.thought)
    .map((p: any) => p.text.trim())
    .filter(Boolean);
  if (nonThoughtTexts.length > 0) {
    return nonThoughtTexts.join("\n");
  }
  const anyText = parts
    .filter((p: any) => p && typeof p.text === "string")
    .map((p: any) => p.text.trim())
    .filter(Boolean);
  return anyText.join("\n");
}

function sanitizeNoEmDash(val: unknown): string {
  return String(val ?? "")
    .replace(/\u2014/g, " - ")
    .replace(/\u2013/g, "-")
    .trim();
}

function normalizeStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => sanitizeNoEmDash(item)).filter(Boolean);
}

async function callGeminiJson<T>(prompt: string): Promise<T> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_NOT_CONFIGURED");
  }

  const candidateModels = getCandidateModels();
  let lastError: Error | null = null;

  for (const model of candidateModels) {
    const url = resolveGeminiEndpointUrl(apiKey, model);

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [{ text: prompt }],
            },
          ],
          generationConfig: {
            temperature: 0.45,
            responseMimeType: "application/json",
          },
        }),
        signal: AbortSignal.timeout(25_000),
      });

      if (!response.ok) {
        const errText = await response.text().catch(() => "");
        const err = new Error(
          `GEMINI_UPSTREAM_${response.status}:${errText.slice(0, 260)}`
        );
        lastError = err;
        // Retry next fallback model only on retired/unavailable model (404/400)
        if (response.status === 404 || response.status === 400) {
          continue;
        }
        throw err;
      }

      const payload = (await response.json()) as Record<string, any>;
      const textContent = extractTextFromGeminiPayload(payload);

      if (!textContent) {
        lastError = new Error("GEMINI_EMPTY_RESPONSE");
        continue;
      }

      const cleanJson = stripJsonCodeFence(textContent);
      return JSON.parse(cleanJson) as T;
    } catch (err) {
      if (err instanceof Error && err.name === "TimeoutError") {
        throw new Error("GEMINI_TIMEOUT", { cause: err });
      }
      if (
        err instanceof Error &&
        (err.message.startsWith("GEMINI_UPSTREAM_401") ||
          err.message.startsWith("GEMINI_UPSTREAM_403") ||
          err.message.startsWith("GEMINI_UPSTREAM_429"))
      ) {
        throw err;
      }
      lastError = err instanceof Error ? err : new Error("GEMINI_UNKNOWN_ERROR");
    }
  }

  throw lastError || new Error("GEMINI_UPSTREAM_FAILED");
}

export async function generateEventCopyWithGemini(input: {
  topic: string;
  targetAudience: string;
  tone: CopyTone;
  speakerName?: string;
  eventDate?: string;
  locationName?: string;
}): Promise<GeminiEventCopyOutput> {
  const toneGuide =
    input.tone === "FORMAL"
      ? "Formal akademik kampus Universitas Mercu Buana, lugas, dan profesional."
      : input.tone === "SANTAI"
      ? "Hangat, komunikatif untuk mahasiswa, tetapi tetap kredibel dan tidak berlebihan."
      : "Singkat, padat, langsung ke inti manfaat kegiatan.";

  const prompt = [
    "Anda adalah staf komunikasi Biro Kewirausahaan Universitas Mercu Buana (UMB).",
    "Susun materi publikasi acara kampus dalam Bahasa Indonesia.",
    "Aturan ketat: jangan gunakan karakter em dash, jangan gunakan buzzword berlebihan, jangan mengarang angka statistik atau testimoni fiktif.",
    `Topik acara: ${input.topic}`,
    `Sasaran peserta: ${input.targetAudience}`,
    input.speakerName ? `Narasumber: ${input.speakerName}` : "",
    input.eventDate ? `Tanggal: ${input.eventDate}` : "",
    input.locationName ? `Lokasi: ${input.locationName}` : "",
    `Gaya bahasa: ${toneGuide}`,
    "",
    "Kembalikan HANYA objek JSON valid dengan struktur persis berikut:",
    "{",
    '  "suggestedTitle": "Saran judul kegiatan yang jelas, menarik, dan profesional (maksimal 90 karakter)",',
    '  "description": "Deskripsi acara 2 paragraf yang informatif dan jelas untuk halaman katalog acara",',
    '  "keyTakeaways": ["poin manfaat utama 1", "poin manfaat utama 2", "poin manfaat utama 3"],',
    '  "whatsappBroadcast": "Teks pesan siaran WhatsApp resmi siap sebar lengkap dengan tempat, jadwal/narasumber jika tersedia, dan ajakan daftar gratis di Portal Biro KWU UMB",',
    '  "instagramCaption": "Takarir Instagram ringkas beserta tagar kampus relevan"',
    "}",
  ]
    .filter(Boolean)
    .join("\n");

  const parsed = await callGeminiJson<Record<string, unknown>>(prompt);
  const suggestedTitle =
    sanitizeNoEmDash(parsed.suggestedTitle || parsed.title) || input.topic;
  const description = sanitizeNoEmDash(parsed.description);
  const keyTakeaways = normalizeStringList(parsed.keyTakeaways);
  const whatsappBroadcast = sanitizeNoEmDash(
    parsed.whatsappBroadcast || parsed.waBroadcast
  );
  const instagramCaption = sanitizeNoEmDash(
    parsed.instagramCaption || parsed.igCaption
  );

  return {
    suggestedTitle,
    description,
    keyTakeaways,
    whatsappBroadcast,
    instagramCaption,
    waBroadcast: whatsappBroadcast,
    igCaption: instagramCaption,
  };
}

export async function summarizeFeedbackWithGemini(input: {
  eventTitle: string;
  totalRespondents: number;
  averageRating: number;
  comments: string[];
}): Promise<GeminiEvaluationSummaryOutput> {
  const sanitizedComments = input.comments
    .slice(0, 60)
    .map((c, idx) => `${idx + 1}. ${c.replace(/\s+/g, " ").trim().slice(0, 300)}`)
    .join("\n");

  const prompt = [
    "Anda adalah analis evaluasi kegiatan Biro Kewirausahaan Universitas Mercu Buana.",
    "Rangkum umpan balik nyata peserta berikut untuk lampiran Laporan Pertanggungjawaban (LPJ).",
    "Aturan ketat: hanya rangkum berdasarkan komentar yang tersedia, jangan mengarang fakta baru, dan jangan gunakan karakter em dash.",
    `Nama Kegiatan: ${input.eventTitle}`,
    `Jumlah Responden: ${input.totalRespondents}`,
    `Rata-Rata Penilaian: ${input.averageRating.toFixed(2)} dari 5.00`,
    "Daftar komentar peserta:",
    sanitizedComments || "Belum ada komentar tertulis, rangkum berdasarkan skor rata-rata saja.",
    "",
    "Kembalikan HANYA objek JSON valid dengan struktur persis berikut:",
    "{",
    '  "headline": "Kesimpulan 1 kalimat tingkat kepuasan peserta",',
    '  "executiveSummary": "Ringkasan eksekutif 2 sampai 3 kalimat yang jelas untuk pimpinan biro",',
    '  "strengths": ["poin apresiasi utama 1", "poin apresiasi utama 2"],',
    '  "improvements": ["saran perbaikan operasional 1", "saran perbaikan operasional 2"],',
    '  "actionItems": ["langkah tindak lanjut konkret 1", "langkah tindak lanjut konkret 2"],',
    '  "lpjParagraph": "Satu paragraf ringkasan formal siap salin ke dokumen LPJ Biro KWU UMB"',
    "}",
  ].join("\n");

  const parsed = await callGeminiJson<Record<string, unknown>>(prompt);
  const headline = sanitizeNoEmDash(parsed.headline);
  const lpjParagraph = sanitizeNoEmDash(
    parsed.lpjParagraph || parsed.executiveSummary
  );
  const executiveSummary =
    sanitizeNoEmDash(parsed.executiveSummary) || lpjParagraph || headline;

  return {
    headline: headline || executiveSummary,
    executiveSummary,
    strengths: normalizeStringList(parsed.strengths),
    improvements: normalizeStringList(parsed.improvements),
    actionItems: normalizeStringList(parsed.actionItems),
    lpjParagraph: lpjParagraph || executiveSummary,
  };
}
