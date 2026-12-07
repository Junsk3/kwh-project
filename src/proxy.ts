import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { AUTH_COOKIE_NAME, verifySessionToken } from "@/lib/server-auth";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const rawToken = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  const session = verifySessionToken(rawToken);

  if (!session) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (session.mustChangePassword && !pathname.startsWith("/ganti-sandi")) {
    return NextResponse.redirect(new URL("/ganti-sandi", request.url));
  }

  const { role } = session;

  if (pathname.startsWith("/admin")) {
    if (role !== "SUPER_ADMIN") {
      if (role === "INTERN") {
        return NextResponse.redirect(new URL("/magang", request.url));
      }
      return NextResponse.redirect(new URL("/staf", request.url));
    }
  }

  if (pathname.startsWith("/staf")) {
    if (!["SUPER_ADMIN", "ADMIN", "STAFF"].includes(role)) {
      if (role === "INTERN") {
        return NextResponse.redirect(new URL("/magang", request.url));
      }
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  if (pathname.startsWith("/magang")) {
    if (role !== "INTERN") {
      if (role === "SUPER_ADMIN") {
        return NextResponse.redirect(new URL("/admin/approvals", request.url));
      }
      return NextResponse.redirect(new URL("/staf", request.url));
    }
  }

  if (pathname.startsWith("/scanner")) {
    if (!["SUPER_ADMIN", "ADMIN", "STAFF", "INTERN"].includes(role)) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/staf/:path*",
    "/magang/:path*",
    "/scanner/:path*",
    "/ganti-sandi/:path*",
  ],
};
