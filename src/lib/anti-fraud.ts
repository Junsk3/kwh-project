// Utilitas aman sisi klien untuk validasi email, pembuat matriks QR, dan pemformat waktu WIB.
// Logika kriptografi TOTP presensi sekarang berjalan sepenuhnya di server (src/lib/totp-server.ts).
import QRCode from "qrcode";

export interface DynamicQrState {
  windowIndex: number;
  secondsRemaining: number;
  code6Digit: string;
  qrPayload: string;
}

export function getCurrentDynamicQrState(
  eventSlug: string,
  _unusedSecret?: string,
  nowMs: number = Date.now()
): DynamicQrState {
  const totalSeconds = Math.floor(nowMs / 1000);
  const windowIndex = Math.floor(totalSeconds / 20);
  const secondsRemaining = 20 - (totalSeconds % 20);
  return {
    windowIndex,
    secondsRemaining,
    code6Digit: "------",
    qrPayload: `UMB-DYN|${eventSlug}|FETCH_FROM_SERVER`,
  };
}

export function generateTicketToken(eventSlug: string, nim: string): string {
  return `UMB-TKT|${eventSlug}|${nim.trim()}|SERVER`;
}

export interface EmailValidationResult {
  isValidFormat: boolean;
  suggestedEmail?: string;
  warningMessage?: string;
}

const DOMAIN_TYPO_MAP: Record<string, string> = {
  "gamil.com": "gmail.com",
  "gmial.com": "gmail.com",
  "gmai.com": "gmail.com",
  "gmail.co": "gmail.com",
  "gmail.con": "gmail.com",
  "yaho.com": "yahoo.com",
  "yahoo.co": "yahoo.com",
  "outlok.com": "outlook.com",
  "mercubuana.ac.i": "mercubuana.ac.id",
  "student.mercubuana.ac.i": "student.mercubuana.ac.id",
  "mercubuana.com": "student.mercubuana.ac.id",
};

export function validateParticipantEmail(rawEmail: string): EmailValidationResult {
  const email = rawEmail.trim().toLowerCase();
  if (!email) {
    return { isValidFormat: false, warningMessage: "Alamat email wajib diisi." };
  }
  const parts = email.split("@");
  if (parts.length !== 2 || !parts[0] || !parts[1].includes(".")) {
    return {
      isValidFormat: false,
      warningMessage:
        "Format email belum lengkap (contoh: nama@student.mercubuana.ac.id).",
    };
  }
  const [localPart, domain] = parts;
  if (DOMAIN_TYPO_MAP[domain]) {
    const corrected = `${localPart}@${DOMAIN_TYPO_MAP[domain]}`;
    return {
      isValidFormat: true,
      suggestedEmail: corrected,
      warningMessage: `Terdeteksi kemungkinan salah ketik domain "@${domain}". Apakah maksud Anda "${corrected}"?`,
    };
  }
  return { isValidFormat: true };
}

export function buildQrMatrix(payload: string): boolean[][] {
  try {
    const text = (payload && payload.trim()) || "EMPTY";
    const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
    const size = qr.modules.size;
    const grid: boolean[][] = [];
    for (let r = 0; r < size; r++) {
      const row: boolean[] = [];
      for (let c = 0; c < size; c++) {
        row.push(Boolean(qr.modules.get(r, c)));
      }
      grid.push(row);
    }
    return grid;
  } catch (err) {
    console.error("Gagal membuat matriks QR:", err);
    return Array.from({ length: 25 }, () => Array(25).fill(false));
  }
}

export function formatTimeWib(isoOrTimeStr?: string | null): string {
  if (!isoOrTimeStr) return "-";
  const str = isoOrTimeStr.trim();
  if (/^\d{2}[:.]\d{2}(:\d{2})?$/.test(str)) {
    return str.slice(0, 5).replace(".", ":");
  }
  try {
    const d = new Date(str);
    if (isNaN(d.getTime())) return str;
    return d
      .toLocaleTimeString("id-ID", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
      .replace(".", ":");
  } catch {
    return str.includes("T") ? str.slice(11, 16) : str;
  }
}

const SHORT_MONTHS_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

export function formatShortDateWib(isoOrDateStr?: string | null): string {
  if (!isoOrDateStr) return "-";
  const str = isoOrDateStr.trim();
  const hasExplicitOffset = /Z$|[+-]\d{2}:?\d{2}$/i.test(str);
  if (hasExplicitOffset) {
    try {
      const d = new Date(str);
      if (!isNaN(d.getTime())) {
        const parts = new Intl.DateTimeFormat("en-US", {
          timeZone: "Asia/Jakarta",
          month: "numeric",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        }).formatToParts(d);
        const get = (t: string) => parts.find((p) => p.type === t)?.value || "";
        const monthIdx = parseInt(get("month"), 10) - 1;
        const day = parseInt(get("day"), 10);
        const hour = get("hour") === "24" ? "00" : get("hour");
        const minute = get("minute");
        return `${day} ${SHORT_MONTHS_ID[monthIdx] || get("month")}, ${hour}:${minute}`;
      }
    } catch {
      // Fallback ke parsing regex
    }
  }
  const match = str.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
  if (!match) return str;
  const [, , monthStr, dayStr, hourStr, minStr] = match;
  const monthIdx = parseInt(monthStr, 10) - 1;
  const dayNum = parseInt(dayStr, 10);
  const monthLabel = SHORT_MONTHS_ID[monthIdx] || monthStr;
  if (hourStr && minStr) {
    return `${dayNum} ${monthLabel}, ${hourStr}:${minStr}`;
  }
  return `${dayNum} ${monthLabel}`;
}

const DEVICE_FP_STORAGE_KEY = "kwu_umb_device_seed_v1";

export function getDeviceFingerprint(): string {
  if (typeof window === "undefined") return "server";
  try {
    let seed = localStorage.getItem(DEVICE_FP_STORAGE_KEY);
    if (!seed) {
      seed =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(DEVICE_FP_STORAGE_KEY, seed);
    }
    const ua = navigator.userAgent || "unknown";
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Jakarta";
    return `${seed}|${ua.slice(0, 60)}|${tz}`;
  } catch {
    return "browser-session";
  }
}
