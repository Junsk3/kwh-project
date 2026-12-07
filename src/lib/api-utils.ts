const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type UuidString = `${string}-${string}-${string}-${string}-${string}`;

export function isUuid(val: unknown): val is UuidString {
  return typeof val === "string" && UUID_REGEX.test(val.trim());
}

export function sanitizeTextParam(val: unknown, maxLen = 160): string {
  return String(val ?? "")
    .replace(/[,()*'"\\;\r\n]/g, "")
    .trim()
    .slice(0, maxLen);
}

export function getWibDateString(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function sanitizeSafeHttpUrl(raw: unknown, maxLen = 500): string | null {
  const str = String(raw ?? "").trim().slice(0, maxLen);
  if (!str) return null;
  try {
    const parsed = new URL(str);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function parsePagination(
  reqUrl: string,
  defaultLimit = 25,
  maxLimit = 100
): { page: number; limit: number; from: number; to: number } {
  const { searchParams } = new URL(reqUrl);
  const rawPage = Number.parseInt(searchParams.get("page") || "1", 10);
  const rawLimit = Number.parseInt(
    searchParams.get("limit") || String(defaultLimit),
    10
  );
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit > 0
      ? Math.min(rawLimit, maxLimit)
      : defaultLimit;
  const from = (page - 1) * limit;
  const to = from + limit - 1;
  return { page, limit, from, to };
}

export function escapeHtml(val: unknown): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function isResendConfigured(apiKey?: string): apiKey is string {
  if (!apiKey) return false;
  const trimmed = apiKey.trim();
  if (!trimmed) return false;
  if (
    trimmed.includes("your_") ||
    trimmed.includes("placeholder") ||
    trimmed === "re_123456789"
  ) {
    return false;
  }
  return true;
}
