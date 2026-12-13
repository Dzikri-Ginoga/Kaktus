import assert from "node:assert/strict";

const BASE_URL = process.env.BASE_URL || "http://localhost:3001";
const CRON_SECRET = process.env.CRON_SECRET || "smoke-cron-secret-local-only";

async function runSmokeTests() {
  console.log(`🚀 Starting Kaktus Coffee Smoke Tests against ${BASE_URL}...`);

  // 1. Publik endpoints
  const publicPaths = ["/", "/menu", "/ulasan", "/reservasi/cek"];
  for (const path of publicPaths) {
    const res = await fetch(`${BASE_URL}${path}`);
    assert.equal(res.status, 200, `Public path ${path} should return 200`);
    const html = await res.text();
    assert.equal(
      html.includes("Internal Server Error"),
      false,
      `No error on ${path}`,
    );
    console.log(`  ✓ Public ${path} -> 200 OK`);
  }

  // 2. Security headers
  const rootRes = await fetch(`${BASE_URL}/`);
  assert.equal(
    rootRes.headers
      .get("strict-transport-security")
      ?.includes("max-age=31536000"),
    true,
    "HSTS header present",
  );
  assert.equal(
    rootRes.headers.get("x-frame-options"),
    "DENY",
    "X-Frame-Options present",
  );
  assert.equal(
    rootRes.headers.get("x-content-type-options"),
    "nosniff",
    "nosniff present",
  );
  assert.equal(
    rootRes.headers.get("referrer-policy"),
    "strict-origin-when-cross-origin",
    "Referrer-Policy present",
  );
  assert.ok(
    rootRes.headers.get("content-security-policy-report-only"),
    "CSP Report Only present",
  );
  console.log("  ✓ Security headers verified");

  // 3. Cron auth checks
  const cronNoAuth = await fetch(`${BASE_URL}/api/cron/expire-holds`);
  assert.equal(cronNoAuth.status, 401, "Cron without auth returns 401");

  const cronWrongAuth = await fetch(`${BASE_URL}/api/cron/expire-holds`, {
    headers: { authorization: "Bearer wrong-secret" },
  });
  assert.equal(cronWrongAuth.status, 401, "Cron with wrong secret returns 401");

  const cronCorrectAuth = await fetch(`${BASE_URL}/api/cron/expire-holds`, {
    headers: { authorization: `Bearer ${CRON_SECRET}` },
  });
  assert.equal(
    cronCorrectAuth.status,
    200,
    "Cron with correct secret returns 200",
  );
  const cronData = await cronCorrectAuth.json();
  assert.equal(cronData.ok, true, "Cron response ok");
  console.log("  ✓ Cron auth flow verified");

  console.log("✨ All automated smoke checks passed successfully!");
}

runSmokeTests().catch((err) => {
  console.error("❌ Smoke test failed:", err);
  process.exit(1);
});
