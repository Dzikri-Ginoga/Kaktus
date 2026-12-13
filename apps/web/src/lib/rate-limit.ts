import { createHash } from "node:crypto";
import { db } from "@/lib/db";

export type RateLimitConfig = {
  action: string;
  windowMs: number;
  maxAttempts: number;
};

export type RateLimitResult =
  { allowed: true } | { allowed: false; retryAfterSeconds: number };

function hashKey(input: string): string {
  return createHash("sha256").update(input).digest("hex");
}

export async function checkRateLimit(
  identifier: string,
  config: RateLimitConfig,
): Promise<RateLimitResult> {
  const key = hashKey(`${config.action}:${identifier}`);
  const now = new Date();
  const windowStart = new Date(now.getTime() - config.windowMs);
  const expiresAt = new Date(now.getTime() + config.windowMs);

  const [updated] = await db.$queryRaw<{ count: number; windowStart: Date }[]>`
    INSERT INTO "RateLimitCounter" ("key", "count", "windowStart", "expiresAt")
    VALUES (${key}, 1, ${now}, ${expiresAt})
    ON CONFLICT ("key") DO UPDATE
    SET "count" = CASE
      WHEN "RateLimitCounter"."windowStart" < ${windowStart} THEN 1
      ELSE "RateLimitCounter"."count" + 1
    END,
    "windowStart" = CASE
      WHEN "RateLimitCounter"."windowStart" < ${windowStart} THEN ${now}
      ELSE "RateLimitCounter"."windowStart"
    END,
    "expiresAt" = ${expiresAt}
    RETURNING "count", "windowStart"
  `;

  if (!updated || updated.count <= config.maxAttempts) {
    return { allowed: true };
  }

  const retryAfterMs =
    updated.windowStart.getTime() + config.windowMs - now.getTime();
  const retryAfterSeconds = Math.ceil(retryAfterMs / 1000);

  return { allowed: false, retryAfterSeconds: Math.max(1, retryAfterSeconds) };
}

export async function cleanupExpiredRateLimits(): Promise<number> {
  const result = await db.rateLimitCounter.deleteMany({
    where: { expiresAt: { lt: new Date() } },
  });
  return result.count;
}
