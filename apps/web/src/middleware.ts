import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import {
  authConfig,
  getDefaultRedirectForRole,
  isSessionRoleExpired,
  type AppRole,
} from "@/lib/auth.config";

const { auth } = NextAuth(authConfig);

const AUTH_PAGES = new Set(["/login", "/register", "/worker/login"]);

export default auth((req) => {
  const { pathname, search } = req.nextUrl;
  const user = req.auth?.user;
  const role = user?.role as AppRole | undefined;
  const isExpired = isSessionRoleExpired(req.auth?.roleExpiresAt);
  const hasActiveSession = Boolean(user?.id && role && !isExpired);

  if (AUTH_PAGES.has(pathname)) {
    if (hasActiveSession && role) {
      return NextResponse.redirect(
        new URL(getDefaultRedirectForRole(role), req.url),
      );
    }
    return NextResponse.next();
  }

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    if (!hasActiveSession || !role) {
      const loginUrl = new URL("/login", req.url);
      loginUrl.searchParams.set("callbackUrl", `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }
    if (role !== "ADMIN") {
      return NextResponse.redirect(
        new URL(getDefaultRedirectForRole(role), req.url),
      );
    }
    return NextResponse.next();
  }

  if (pathname === "/worker" || pathname.startsWith("/worker/")) {
    if (!hasActiveSession || !role) {
      const loginUrl = new URL("/worker/login", req.url);
      loginUrl.searchParams.set("callbackUrl", `${pathname}${search}`);
      return NextResponse.redirect(loginUrl);
    }
    if (role !== "WORKER") {
      return NextResponse.redirect(
        new URL(getDefaultRedirectForRole(role), req.url),
      );
    }
    return NextResponse.next();
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/admin/:path*", "/worker/:path*", "/login", "/register"],
};
