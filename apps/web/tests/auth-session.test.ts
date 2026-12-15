import assert from "node:assert/strict";
import test from "node:test";
import {
  getDefaultRedirectForRole,
  getSessionMaxAgeMsForRole,
  isCallbackAllowedForRole,
  isSessionRoleExpired,
  resolvePostLoginRedirect,
  sanitizeCallbackUrl,
} from "../src/lib/auth.config";

test("sanitizeCallbackUrl: rejects external, protocol-relative, and auth-loop paths", () => {
  assert.equal(sanitizeCallbackUrl(null), null);
  assert.equal(sanitizeCallbackUrl(""), null);
  assert.equal(sanitizeCallbackUrl("https://evil.com/admin"), null);
  assert.equal(sanitizeCallbackUrl("http://evil.com"), null);
  assert.equal(sanitizeCallbackUrl("//evil.com/admin"), null);
  assert.equal(sanitizeCallbackUrl("/\\evil.com"), null);
  assert.equal(sanitizeCallbackUrl("/admin\r\nSet-Cookie: a=1"), null);
  assert.equal(sanitizeCallbackUrl("/login"), null);
  assert.equal(sanitizeCallbackUrl("/register"), null);
  assert.equal(sanitizeCallbackUrl("/worker/login"), null);
  assert.equal(sanitizeCallbackUrl("/api/auth/signin"), null);
});

test("sanitizeCallbackUrl: accepts safe internal paths with query and hash", () => {
  assert.equal(sanitizeCallbackUrl("/admin/transaksi"), "/admin/transaksi");
  assert.equal(
    sanitizeCallbackUrl("/admin/monitoring?month=2026-12"),
    "/admin/monitoring?month=2026-12",
  );
  assert.equal(sanitizeCallbackUrl("/worker/jadwal#top"), "/worker/jadwal#top");
  assert.equal(sanitizeCallbackUrl("/profil"), "/profil");
});

test("role defaults and TTLs: Admin & Worker 12h, Member 7d", () => {
  assert.equal(getDefaultRedirectForRole("ADMIN"), "/admin");
  assert.equal(getDefaultRedirectForRole("WORKER"), "/worker");
  assert.equal(getDefaultRedirectForRole("MEMBER"), "/profil");

  assert.equal(getSessionMaxAgeMsForRole("ADMIN"), 12 * 60 * 60 * 1000);
  assert.equal(getSessionMaxAgeMsForRole("WORKER"), 12 * 60 * 60 * 1000);
  assert.equal(getSessionMaxAgeMsForRole("MEMBER"), 7 * 24 * 60 * 60 * 1000);
});

test("isSessionRoleExpired: detects expired role timestamps accurately", () => {
  const now = 1_700_000_000_000;
  assert.equal(isSessionRoleExpired(undefined, now), false);
  assert.equal(isSessionRoleExpired(null, now), false);
  assert.equal(isSessionRoleExpired(now + 60_000, now), false);
  assert.equal(isSessionRoleExpired(now - 1, now), true);
});

test("resolvePostLoginRedirect: honors role-matching callbackUrl and blocks cross-role paths", () => {
  assert.equal(isCallbackAllowedForRole("/admin/transaksi", "ADMIN"), true);
  assert.equal(isCallbackAllowedForRole("/admin/transaksi", "WORKER"), false);
  assert.equal(isCallbackAllowedForRole("/worker/jadwal", "WORKER"), true);
  assert.equal(isCallbackAllowedForRole("/worker/jadwal", "ADMIN"), false);

  assert.equal(
    resolvePostLoginRedirect("ADMIN", "/admin/transaksi?page=2"),
    "/admin/transaksi?page=2",
  );
  assert.equal(resolvePostLoginRedirect("ADMIN", "/worker/jadwal"), "/admin");
  assert.equal(resolvePostLoginRedirect("WORKER", "/admin/kasir"), "/worker");
  assert.equal(
    resolvePostLoginRedirect("WORKER", "/worker/scan"),
    "/worker/scan",
  );
  assert.equal(
    resolvePostLoginRedirect("MEMBER", "https://evil.com"),
    "/profil",
  );
  assert.equal(resolvePostLoginRedirect("MEMBER", "/reservasi"), "/reservasi");
});
