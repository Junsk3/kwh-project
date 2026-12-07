import crypto from "crypto";

export interface ServerDynamicQrState {
  windowIndex: number;
  secondsRemaining: number;
  code6Digit: string;
  qrPayload: string;
}

const STEP_SECONDS = 20;

function getMasterKeyBuffer(): Buffer {
  const configured = process.env.TOTP_MASTER_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return crypto.createHash("sha256").update(configured).digest();
  }
  if (process.env.NODE_ENV !== "production") {
    const devSeed =
      process.env.AUTH_COOKIE_SECRET ||
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      "kwu-umb-local-dev-totp-master-2026";
    return crypto.createHash("sha256").update(devSeed).digest();
  }
  throw new Error(
    "TOTP_MASTER_SECRET wajib dikonfigurasi di environment produksi."
  );
}

export function generateEventTotpSecret(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function encryptEventSecret(plainSecret: string): string {
  const key = getMasterKeyBuffer();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plainSecret, "utf-8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptEventSecret(storedValue: string): string {
  if (!storedValue) {
    throw new Error("Secret TOTP acara kosong.");
  }
  if (!storedValue.startsWith("v1:")) {
    return storedValue;
  }
  const parts = storedValue.split(":");
  if (parts.length !== 4) {
    throw new Error("Format enkripsi TOTP tidak valid.");
  }
  const [, ivHex, tagHex, dataHex] = parts;
  const key = getMasterKeyBuffer();
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf-8");
}

export function computeServerDynamicQrForWindow(
  eventSlug: string,
  plainTotpSecret: string,
  windowIndex: number
): { code6Digit: string; qrPayload: string } {
  const hmac = crypto
    .createHmac("sha256", plainTotpSecret)
    .update(`${eventSlug}:${windowIndex}`)
    .digest();

  // RFC 4226 dynamic truncation ke 6 digit
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  const code6Digit = String(binary % 1_000_000).padStart(6, "0");
  const sig = hmac.subarray(20, 26).toString("hex").toUpperCase();
  const qrPayload = `UMB-DYN|${eventSlug}|${windowIndex}|${code6Digit}|${sig}`;
  return { code6Digit, qrPayload };
}

export function getServerDynamicQrState(
  eventSlug: string,
  plainTotpSecret: string,
  nowMs: number = Date.now()
): ServerDynamicQrState {
  const totalSeconds = Math.floor(nowMs / 1000);
  const windowIndex = Math.floor(totalSeconds / STEP_SECONDS);
  const secondsRemaining = STEP_SECONDS - (totalSeconds % STEP_SECONDS);
  const { code6Digit, qrPayload } = computeServerDynamicQrForWindow(
    eventSlug,
    plainTotpSecret,
    windowIndex
  );
  return {
    windowIndex,
    secondsRemaining,
    code6Digit,
    qrPayload,
  };
}

function constantTimeStringMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf-8");
  const bufB = Buffer.from(b, "utf-8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyServerDynamicSubmission(
  eventSlug: string,
  plainTotpSecret: string,
  rawInput: string,
  nowMs: number = Date.now()
): { valid: boolean; methodUsed: "DYNAMIC_QR" | "DYNAMIC_PIN"; reason?: string } {
  const cleaned = rawInput.trim().replace(/\s+/g, "");
  const isQrMode = cleaned.startsWith("UMB-DYN|");
  const methodUsed = isQrMode ? "DYNAMIC_QR" : "DYNAMIC_PIN";

  if (!cleaned) {
    return {
      valid: false,
      methodUsed,
      reason: "Kode 6 digit atau token QR proyektor belum diisi.",
    };
  }

  const currentWindow = Math.floor(nowMs / 1000 / STEP_SECONDS);
  for (const offset of [0, -1]) {
    const candidate = computeServerDynamicQrForWindow(
      eventSlug,
      plainTotpSecret,
      currentWindow + offset
    );
    if (
      (isQrMode && constantTimeStringMatch(cleaned, candidate.qrPayload)) ||
      (!isQrMode && constantTimeStringMatch(cleaned, candidate.code6Digit))
    ) {
      return { valid: true, methodUsed };
    }
  }

  return {
    valid: false,
    methodUsed,
    reason: isQrMode
      ? "Token QR proyektor sudah kedaluwarsa (berlaku 20 detik). Pindai ulang layar proyektor ruangan."
      : "Kode PIN 6 digit tidak cocok atau sudah kedaluwarsa. Periksa kode terbaru di layar proyektor.",
  };
}

export function generateTicketCredentials(): {
  rawToken: string;
  ticketTokenHash: string;
  ticketPublicCode: string;
} {
  const rawToken = `UMB-TKT-${crypto.randomBytes(18).toString("base64url")}`;
  const ticketTokenHash = hashTicketToken(rawToken);
  const ticketPublicCode = `TKT-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
  return { rawToken, ticketTokenHash, ticketPublicCode };
}

export function hashTicketToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken.trim()).digest("hex");
}

export function generateCertificateVerifyCode(): string {
  return `UMB-VER-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
}

export function hashSensitiveCode(code: string): string {
  const key = getMasterKeyBuffer();
  return crypto
    .createHmac("sha256", key)
    .update(code.trim().toUpperCase())
    .digest("hex");
}
