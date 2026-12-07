import crypto from "crypto";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "./supabase";
import { UserRole } from "./types";

export const AUTH_COOKIE_NAME = "kwu_auth_token";
export const ROLE_COOKIE_NAME = "kwu_role";
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 jam

export interface SignedTokenPayload {
  userId: string;
  role: UserRole;
  identifier: string;
  fullName: string;
  title: string;
  internId?: string;
  canSignCertificate?: boolean;
  mustChangePassword?: boolean;
  sv: number;
  exp: number;
}

export interface AuthenticatedServerUser {
  userId: string;
  email: string | null;
  usernameOrNim: string;
  fullName: string;
  nipOrNim: string | null;
  role: UserRole;
  title: string;
  canSignCertificate: boolean;
  mustChangePassword: boolean;
  internId?: string;
  sessionVersion: number;
}

export function getAuthSigningSecret(): string | null {
  const configured = process.env.AUTH_COOKIE_SECRET?.trim();
  if (configured && configured.length >= 16) return configured;

  if (process.env.NODE_ENV !== "production") {
    return (
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.SUPABASE_SECRET_KEY ||
      "kwu-umb-local-dev-cookie-secret-2026"
    );
  }
  return null;
}

export function signSessionToken(
  payload: Omit<SignedTokenPayload, "exp">,
  secret: string
): string {
  const fullPayload: SignedTokenPayload = {
    ...payload,
    exp: Date.now() + SESSION_TTL_SECONDS * 1000,
  };
  const payloadB64 = Buffer.from(
    JSON.stringify(fullPayload),
    "utf-8"
  ).toString("base64url");
  const signatureHex = crypto
    .createHmac("sha256", secret)
    .update(payloadB64)
    .digest("hex");
  return `${payloadB64}.${signatureHex}`;
}

export function verifySessionToken(
  token: string | undefined,
  secretOverride?: string | null
): SignedTokenPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, signatureHex] = parts;
  if (!payloadB64 || !signatureHex) return null;

  const secret = secretOverride ?? getAuthSigningSecret();
  if (!secret) return null;

  const expectedSigHex = crypto
    .createHmac("sha256", secret)
    .update(payloadB64)
    .digest("hex");

  try {
    const sigBuf = Buffer.from(signatureHex, "hex");
    const expectedBuf = Buffer.from(expectedSigHex, "hex");
    if (
      sigBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(sigBuf, expectedBuf)
    ) {
      return null;
    }

    const parsed = JSON.parse(
      Buffer.from(payloadB64, "base64url").toString("utf-8")
    ) as Partial<SignedTokenPayload>;

    if (
      !parsed ||
      typeof parsed.userId !== "string" ||
      typeof parsed.role !== "string" ||
      !["SUPER_ADMIN", "ADMIN", "STAFF", "INTERN"].includes(parsed.role) ||
      typeof parsed.exp !== "number" ||
      Date.now() > parsed.exp
    ) {
      return null;
    }

    return {
      userId: parsed.userId,
      role: parsed.role as UserRole,
      identifier: String(parsed.identifier || ""),
      fullName: String(parsed.fullName || ""),
      title: String(parsed.title || ""),
      internId: typeof parsed.internId === "string" ? parsed.internId : undefined,
      canSignCertificate: Boolean(parsed.canSignCertificate),
      mustChangePassword: Boolean(parsed.mustChangePassword),
      sv: typeof parsed.sv === "number" ? parsed.sv : 1,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function extractCookieFromRequest(req: Request, name: string): string | undefined {
  const cookieHeader = req.headers.get("cookie") || "";
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]+)`));
  if (!match || !match[1]) return undefined;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

export function setAuthCookies(
  response: NextResponse,
  signedToken: string,
  role: UserRole
): void {
  const isProd = process.env.NODE_ENV === "production";
  response.cookies.set(AUTH_COOKIE_NAME, signedToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  response.cookies.set(ROLE_COOKIE_NAME, role, {
    httpOnly: false,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export function clearAuthCookies(response: NextResponse): void {
  const isProd = process.env.NODE_ENV === "production";
  response.cookies.set(AUTH_COOKIE_NAME, "", {
    httpOnly: true,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  response.cookies.set(ROLE_COOKIE_NAME, "", {
    httpOnly: false,
    secure: isProd,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export type AuthCheckOutcome =
  | { ok: true; user: AuthenticatedServerUser; token: SignedTokenPayload }
  | { ok: false; response: NextResponse };

export async function requireAuth(
  req: Request,
  allowedRoles?: UserRole[]
): Promise<AuthCheckOutcome> {
  const rawToken = extractCookieFromRequest(req, AUTH_COOKIE_NAME);
  const parsed = verifySessionToken(rawToken);
  if (!parsed) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, message: "Sesi autentikasi tidak valid atau telah berakhir." },
        { status: 401 }
      ),
    };
  }

  if (!supabaseAdmin) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, message: "Konfigurasi layanan basis data server belum tersedia." },
        { status: 503 }
      ),
    };
  }

  const { data: userRow, error } = await supabaseAdmin
    .from("app_users")
    .select(
      "id, email, username_or_nim, full_name, nip_or_nim, role, title, can_sign_certificate, approval_status, must_change_password, is_active, session_version"
    )
    .eq("id", parsed.userId)
    .maybeSingle();

  if (error || !userRow) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, message: "Akun pengguna tidak ditemukan atau tidak aktif." },
        { status: 401 }
      ),
    };
  }

  if (userRow.approval_status !== "APPROVED" || !userRow.is_active) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          ok: false,
          message:
            userRow.approval_status === "PENDING"
              ? "Akun Anda masih menunggu persetujuan Super Admin."
              : "Akun Anda tidak aktif atau ditolak oleh administrator.",
        },
        { status: 403 }
      ),
    };
  }

  if ((userRow.session_version ?? 1) !== parsed.sv) {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, message: "Sesi telah dicabut. Silakan masuk kembali." },
        { status: 401 }
      ),
    };
  }

  const liveRole = userRow.role as UserRole;
  if (allowedRoles && !allowedRoles.includes(liveRole)) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          ok: false,
          message: "Akses ditolak: peran akun Anda tidak memiliki otoritas untuk aksi ini.",
        },
        { status: 403 }
      ),
    };
  }

  let internId: string | undefined;
  if (liveRole === "INTERN") {
    const { data: internRow } = await supabaseAdmin
      .from("intern_profiles")
      .select("id")
      .eq("user_id", userRow.id)
      .maybeSingle();
    internId = internRow?.id;
  }

  return {
    ok: true,
    token: parsed,
    user: {
      userId: userRow.id,
      email: userRow.email ?? null,
      usernameOrNim: userRow.username_or_nim,
      fullName: userRow.full_name,
      nipOrNim: userRow.nip_or_nim ?? null,
      role: liveRole,
      title: userRow.title || liveRole,
      canSignCertificate: Boolean(userRow.can_sign_certificate),
      mustChangePassword: Boolean(userRow.must_change_password),
      internId,
      sessionVersion: userRow.session_version ?? 1,
    },
  };
}
