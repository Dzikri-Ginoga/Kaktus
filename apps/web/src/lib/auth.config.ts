import type { NextAuthConfig } from "next-auth";

export type AppRole = "ADMIN" | "WORKER" | "MEMBER";

export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

export const ROLE_SESSION_TTL_MS: Record<AppRole, number> = {
  ADMIN: 12 * 60 * 60 * 1000,
  WORKER: 12 * 60 * 60 * 1000,
  MEMBER: 7 * 24 * 60 * 60 * 1000,
};

export function getSessionMaxAgeMsForRole(role: AppRole): number {
  return ROLE_SESSION_TTL_MS[role] ?? ROLE_SESSION_TTL_MS.MEMBER;
}

export function getDefaultRedirectForRole(role: AppRole): string {
  if (role === "ADMIN") return "/admin";
  if (role === "WORKER") return "/worker";
  return "/profil";
}

export function isSessionRoleExpired(
  roleExpiresAt?: number | null,
  nowMs = Date.now(),
): boolean {
  return typeof roleExpiresAt === "number" && nowMs > roleExpiresAt;
}

const DISALLOWED_CALLBACK_PREFIXES = [
  "/login",
  "/register",
  "/worker/login",
  "/api/auth",
];

export function sanitizeCallbackUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/")) return null;
  if (trimmed.startsWith("//") || trimmed.startsWith("/\\")) return null;
  if (/[\r\n]/.test(trimmed)) return null;

  try {
    const parsed = new URL(trimmed, "http://kaktus.local");
    if (parsed.origin !== "http://kaktus.local") return null;
    const pathname = parsed.pathname;
    if (
      DISALLOWED_CALLBACK_PREFIXES.some(
        (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
      )
    ) {
      return null;
    }
    return `${pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return null;
  }
}

export function isCallbackAllowedForRole(
  callbackUrl: string | null,
  role: AppRole,
): boolean {
  if (!callbackUrl) return false;
  if (callbackUrl === "/admin" || callbackUrl.startsWith("/admin/")) {
    return role === "ADMIN";
  }
  if (callbackUrl === "/worker" || callbackUrl.startsWith("/worker/")) {
    return role === "WORKER";
  }
  return true;
}

export function resolvePostLoginRedirect(
  role: AppRole,
  rawCallbackUrl?: string | null,
): string {
  const safeCallback = sanitizeCallbackUrl(rawCallbackUrl);
  if (safeCallback && isCallbackAllowedForRole(safeCallback, role)) {
    return safeCallback;
  }
  return getDefaultRedirectForRole(role);
}

export const authConfig = {
  trustHost: true,
  session: {
    strategy: "jwt",
    maxAge: SESSION_MAX_AGE_SECONDS,
  },
  pages: {
    signIn: "/login",
  },
  providers: [],
  callbacks: {
    async session({ session, token }) {
      if (token && session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as AppRole;
        session.user.phone = (token.phone as string) ?? "";
        if (typeof token.name === "string") {
          session.user.name = token.name;
        }
        if (typeof token.email === "string") {
          session.user.email = token.email;
        }
      }
      if (typeof token?.roleExpiresAt === "number") {
        session.roleExpiresAt = token.roleExpiresAt;
      }
      if (typeof token?.sessionVersion === "number") {
        session.sessionVersion = token.sessionVersion;
      }
      return session;
    },
  },
} satisfies NextAuthConfig;
