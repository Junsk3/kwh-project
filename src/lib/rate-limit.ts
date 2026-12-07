import crypto from "crypto";
import { supabaseAdmin } from "./supabase";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

const memoryBuckets = new Map<string, { count: number; windowStartMs: number }>();

function pruneMemoryBuckets(nowMs: number, maxWindowMs: number): void {
  if (memoryBuckets.size < 2000) return;
  for (const [key, entry] of memoryBuckets.entries()) {
    if (nowMs - entry.windowStartMs > maxWindowMs) {
      memoryBuckets.delete(key);
    }
  }
}

export function getClientIpHash(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for") || "";
  const realIp = req.headers.get("x-real-ip") || "";
  const rawIp = forwarded.split(",")[0]?.trim() || realIp.trim() || "unknown";
  const salt = process.env.AUTH_COOKIE_SECRET || "kwu-ip-hash-dev";
  return crypto
    .createHmac("sha256", salt)
    .update(rawIp)
    .digest("hex")
    .slice(0, 24);
}

export async function checkRateLimit(
  bucketKey: string,
  maxAttempts: number,
  windowSeconds: number
): Promise<RateLimitResult> {
  if (supabaseAdmin) {
    try {
      const { data, error } = await supabaseAdmin.rpc("rpc_check_rate_limit", {
        p_bucket_key: bucketKey,
        p_max_attempts: maxAttempts,
        p_window_seconds: windowSeconds,
      });

      if (!error && data && typeof data.allowed === "boolean") {
        return {
          allowed: Boolean(data.allowed),
          remaining: Number(data.remaining ?? 0),
          retryAfterSeconds: Number(data.retry_after_seconds ?? 0),
        };
      }
    } catch {
      // Fallback to bounded local memory if RPC is pending migration
    }
  }

  const now = Date.now();
  const windowMs = Math.max(1000, windowSeconds * 1000);
  pruneMemoryBuckets(now, windowMs);

  const existing = memoryBuckets.get(bucketKey);
  if (!existing || now - existing.windowStartMs >= windowMs) {
    memoryBuckets.set(bucketKey, { count: 1, windowStartMs: now });
    return {
      allowed: true,
      remaining: Math.max(0, maxAttempts - 1),
      retryAfterSeconds: 0,
    };
  }

  if (existing.count >= maxAttempts) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((windowMs - (now - existing.windowStartMs)) / 1000)
    );
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  existing.count += 1;
  memoryBuckets.set(bucketKey, existing);
  return {
    allowed: true,
    remaining: Math.max(0, maxAttempts - existing.count),
    retryAfterSeconds: 0,
  };
}
