import assert from "node:assert/strict";
import test, { before, after } from "node:test";
import { db } from "../src/lib/db";
import {
  checkRateLimit,
  cleanupExpiredRateLimits,
} from "../src/lib/rate-limit";
import { validateUploadedImageFile } from "../src/lib/upload-validator";
import { normalizePhoneForRateLimit } from "../src/lib/phone";

before(async () => {
  await db.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS "RateLimitCounter" (
      "key" TEXT NOT NULL,
      "count" INTEGER NOT NULL DEFAULT 0,
      "windowStart" TIMESTAMPTZ(3) NOT NULL,
      "expiresAt" TIMESTAMPTZ(3) NOT NULL,
      CONSTRAINT "RateLimitCounter_pkey" PRIMARY KEY ("key")
    )
  `);
  await db.$executeRawUnsafe(
    `CREATE INDEX IF NOT EXISTS "RateLimitCounter_expiresAt_idx" ON "RateLimitCounter"("expiresAt")`,
  );
});

after(async () => {
  await db.rateLimitCounter.deleteMany({});
});

const WINDOW = 15 * 60 * 1000;

test("rate limit: allows requests up to the limit", async () => {
  const config = { action: "login:identity", windowMs: WINDOW, maxAttempts: 5 };
  const result = await checkRateLimit("rl-allow", config);
  assert.equal(result.allowed, true);
});

test("rate limit: blocks request that exceeds the limit with retry hint", async () => {
  const config = { action: "login:identity", windowMs: WINDOW, maxAttempts: 2 };
  await checkRateLimit("rl-block", config);
  await checkRateLimit("rl-block", config);
  const result = await checkRateLimit("rl-block", config);
  assert.equal(result.allowed, false);
  assert.ok(!result.allowed && result.retryAfterSeconds > 0);
});

test("rate limit: resets the count after the window expires", async () => {
  const config = { action: "login:identity", windowMs: 100, maxAttempts: 1 };
  await checkRateLimit("rl-reset", config);
  assert.equal((await checkRateLimit("rl-reset", config)).allowed, false);
  await new Promise((r) => setTimeout(r, 150));
  assert.equal((await checkRateLimit("rl-reset", config)).allowed, true);
});

test("rate limit: counts concurrent requests atomically", async () => {
  const config = { action: "login:ip", windowMs: WINDOW, maxAttempts: 100 };
  const N = 20;
  await Promise.all(
    Array.from({ length: N }, () => checkRateLimit("rl-parallel", config)),
  );
  const row = await db.rateLimitCounter.findFirst({
    where: { count: N },
  });
  assert.ok(row, `expected a counter row with count ${N}`);
});

test("rate limit: tracks IP and identity counters independently", async () => {
  const ipConfig = { action: "login:ip", windowMs: WINDOW, maxAttempts: 1 };
  const idConfig = {
    action: "login:identity",
    windowMs: WINDOW,
    maxAttempts: 1,
  };
  await checkRateLimit("203.0.113.7", ipConfig);
  assert.equal((await checkRateLimit("203.0.113.7", ipConfig)).allowed, false);
  assert.equal(
    (await checkRateLimit("user@example.com", idConfig)).allowed,
    true,
  );
});

test("rate limit: phone format variants resolve to one identity", async () => {
  const formats = ["08123456789", "628123456789", "+62 812-3456-789"];
  assert.deepEqual(formats.map(normalizePhoneForRateLimit), [
    "628123456789",
    "628123456789",
    "628123456789",
  ]);

  const config = { action: "login:identity", windowMs: WINDOW, maxAttempts: 2 };
  await checkRateLimit(normalizePhoneForRateLimit(formats[0]), config);
  await checkRateLimit(normalizePhoneForRateLimit(formats[1]), config);
  assert.equal(
    (await checkRateLimit(normalizePhoneForRateLimit(formats[2]), config))
      .allowed,
    false,
  );
});

test("rate limit: cleans up expired counters", async () => {
  await checkRateLimit("rl-cleanup", {
    action: "test",
    windowMs: 100,
    maxAttempts: 5,
  });
  assert.ok((await db.rateLimitCounter.count()) > 0);
  await new Promise((r) => setTimeout(r, 150));
  const cleaned = await cleanupExpiredRateLimits();
  assert.ok(cleaned > 0);
});

function fileOf(bytes: number[], name: string, type: string): File {
  return new File([new Uint8Array(bytes)], name, { type });
}

test("upload: accepts valid JPEG/PNG/WEBP", () => {
  assert.equal(
    validateUploadedImageFile(fileOf([0xff, 0xd8, 0xff], "a.jpg", "image/jpeg"))
      .valid,
    true,
  );
  assert.equal(
    validateUploadedImageFile(fileOf([137, 80, 78, 71], "a.png", "image/png"))
      .valid,
    true,
  );
  assert.equal(
    validateUploadedImageFile(fileOf([82, 73, 70, 70], "a.webp", "image/webp"))
      .valid,
    true,
  );
});

test("upload: rejects files larger than 5MB", () => {
  const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.jpg", {
    type: "image/jpeg",
  });
  const result = validateUploadedImageFile(big);
  assert.equal(result.valid, false);
  assert.ok(!result.valid && result.error.includes("5 MB"));
});

test("upload: rejects unsupported MIME type (fake image)", () => {
  const result = validateUploadedImageFile(
    new File([new Uint8Array([1, 2, 3])], "evil.svg", {
      type: "image/svg+xml",
    }),
  );
  assert.equal(result.valid, false);
});

test("upload: rejects empty file", () => {
  const result = validateUploadedImageFile(
    new File([], "empty.jpg", { type: "image/jpeg" }),
  );
  assert.equal(result.valid, false);
  assert.ok(!result.valid && result.error.includes("kosong"));
});

test("upload: rejects non-File input", () => {
  const result = validateUploadedImageFile({
    name: "fake.jpg",
    type: "image/jpeg",
  });
  assert.equal(result.valid, false);
  assert.ok(!result.valid && result.error.includes("tidak valid"));
});
