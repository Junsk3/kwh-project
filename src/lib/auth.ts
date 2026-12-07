import { UserRole } from "./types";

export type { UserRole };

export interface AuthSession {
  role: UserRole;
  userId: string;
  identifier: string;
  email?: string | null;
  nipOrNim?: string | null;
  fullName: string;
  title: string;
  internId?: string;
  studyProgramName?: string | null;
  facultyName?: string | null;
  workUnit?: string | null;
  canSignCertificate?: boolean;
  mustChangePassword?: boolean;
  loginAt: string;
}

export type UserSession = AuthSession;

const SESSION_CACHE_KEY = "kwu_umb_session_hint_v3";

export function saveSession(session: AuthSession): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(session));
  } catch {
    // Non-critical client UI hint
  }
}

export function getSession(): AuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(SESSION_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthSession;
  } catch {
    return null;
  }
}

export async function fetchCurrentSession(): Promise<AuthSession | null> {
  if (typeof window === "undefined") return null;
  try {
    const res = await fetch("/api/auth/me", {
      method: "GET",
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) {
      sessionStorage.removeItem(SESSION_CACHE_KEY);
      return null;
    }
    const json = await res.json();
    if (json?.ok && json.session) {
      saveSession(json.session as AuthSession);
      return json.session as AuthSession;
    }
    return null;
  } catch {
    return null;
  }
}

export async function clearSession(options?: {
  allDevices?: boolean;
}): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.removeItem(SESSION_CACHE_KEY);
    localStorage.removeItem("kwu_umb_auth_session_v1");
  } catch {
    // Ignore storage cleanup errors
  }
  try {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "include",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ allDevices: Boolean(options?.allDevices) }),
    });
  } catch {
    // Ignore network errors during logout cleanup
  }
}

export function hasRouteAccess(
  session: AuthSession | null,
  targetPath: string
): boolean {
  const cleanPath = targetPath.split("?")[0].trim() || "/";
  if (
    cleanPath === "/" ||
    cleanPath.startsWith("/portal") ||
    cleanPath.startsWith("/acara") ||
    cleanPath.startsWith("/tiket") ||
    cleanPath.startsWith("/verify") ||
    cleanPath.startsWith("/login") ||
    cleanPath.startsWith("/daftar-internal")
  ) {
    return true;
  }
  if (!session) return false;
  if (cleanPath.startsWith("/admin")) {
    return session.role === "SUPER_ADMIN";
  }
  if (cleanPath.startsWith("/staf")) {
    return (
      session.role === "SUPER_ADMIN" ||
      session.role === "ADMIN" ||
      session.role === "STAFF"
    );
  }
  if (cleanPath.startsWith("/magang")) {
    return session.role === "INTERN";
  }
  if (
    cleanPath.startsWith("/scanner") ||
    cleanPath.startsWith("/ganti-sandi")
  ) {
    return ["SUPER_ADMIN", "ADMIN", "STAFF", "INTERN"].includes(session.role);
  }
  return true;
}
