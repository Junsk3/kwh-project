import crypto from "crypto";

export const PBKDF2_ITERATIONS = 210_000;
const LEGACY_ITERATIONS = 10_000;
const KEY_LENGTH = 64;
const DIGEST = "sha512";

export interface HashedPassword {
  salt: string;
  hash: string;
}

export function hashPassword(
  plainText: string,
  existingSalt?: string
): HashedPassword {
  const salt = existingSalt || crypto.randomBytes(16).toString("hex");
  const derived = crypto
    .pbkdf2Sync(plainText.trim(), salt, PBKDF2_ITERATIONS, KEY_LENGTH, DIGEST)
    .toString("hex");
  return {
    salt,
    hash: `v2:${PBKDF2_ITERATIONS}:${derived}`,
  };
}

export function verifyPassword(
  plainText: string,
  salt: string,
  storedHash: string
): boolean {
  if (!plainText || !salt || !storedHash) return false;
  const trimmed = plainText.trim();

  let iterations = LEGACY_ITERATIONS;
  let expectedHex = storedHash;

  if (storedHash.startsWith("v2:")) {
    const parts = storedHash.split(":");
    if (parts.length !== 3) return false;
    const parsedIter = Number.parseInt(parts[1], 10);
    if (!Number.isFinite(parsedIter) || parsedIter < 10_000) return false;
    iterations = parsedIter;
    expectedHex = parts[2];
  }

  try {
    const derivedHex = crypto
      .pbkdf2Sync(trimmed, salt, iterations, KEY_LENGTH, DIGEST)
      .toString("hex");
    const derivedBuf = Buffer.from(derivedHex, "hex");
    const expectedBuf = Buffer.from(expectedHex, "hex");
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

export function validatePasswordStrength(plainText: string): {
  valid: boolean;
  message?: string;
} {
  const value = plainText.trim();
  if (value.length < 8) {
    return {
      valid: false,
      message: "Kata sandi minimal terdiri dari 8 karakter.",
    };
  }
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) {
    return {
      valid: false,
      message: "Kata sandi wajib mengandung minimal 1 huruf dan 1 angka.",
    };
  }
  return { valid: true };
}
