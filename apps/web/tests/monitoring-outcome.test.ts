import assert from "node:assert/strict";
import test from "node:test";
import { CleanlinessStatus, ChainStatus } from "@prisma/client";
import { decideChainOutcome } from "../src/features/worker/monitoring-outcome";
import { getEffectiveMaxAttempts } from "../src/features/worker/monitoring-config";

test("decideChainOutcome: CLEAN finalizes chain", () => {
  const result = decideChainOutcome(CleanlinessStatus.CLEAN, 1, 3);
  assert.equal(result.chainStatus, ChainStatus.FINALIZED_CLEAN);
  assert.equal(result.canRetry, false);
  assert.equal(result.finalized, true);
  assert.equal(result.retryReason, null);
  assert.equal(result.escalationReason, null);
});

test("decideChainOutcome: MESSY before max allows retry", () => {
  const result = decideChainOutcome(CleanlinessStatus.MESSY, 1, 3);
  assert.equal(result.chainStatus, ChainStatus.IN_PROGRESS);
  assert.equal(result.canRetry, true);
  assert.equal(result.finalized, false);
  assert.equal(result.retryReason, "AI_DETECTED_MESSY");
  assert.equal(result.escalationReason, null);
});

test("decideChainOutcome: MERAGUKAN before max allows retry", () => {
  const result = decideChainOutcome(CleanlinessStatus.MERAGUKAN, 2, 3);
  assert.equal(result.chainStatus, ChainStatus.IN_PROGRESS);
  assert.equal(result.canRetry, true);
  assert.equal(result.finalized, false);
  assert.equal(result.retryReason, "AI_DETECTED_MERAGUKAN");
  assert.equal(result.escalationReason, null);
});

test("decideChainOutcome: MESSY at max escalates with MAX_ATTEMPTS_REACHED", () => {
  const result = decideChainOutcome(CleanlinessStatus.MESSY, 3, 3);
  assert.equal(result.chainStatus, ChainStatus.ESCALATED);
  assert.equal(result.canRetry, false);
  assert.equal(result.finalized, false);
  assert.equal(result.retryReason, null);
  assert.equal(result.escalationReason, "MAX_ATTEMPTS_REACHED");
});

test("decideChainOutcome: MERAGUKAN at max escalates with NEEDS_ADMIN_REVIEW", () => {
  const result = decideChainOutcome(CleanlinessStatus.MERAGUKAN, 3, 3);
  assert.equal(result.chainStatus, ChainStatus.ESCALATED);
  assert.equal(result.canRetry, false);
  assert.equal(result.finalized, false);
  assert.equal(result.retryReason, null);
  assert.equal(result.escalationReason, "NEEDS_ADMIN_REVIEW");
});

test("decideChainOutcome: CLEAN at any attempt finalizes", () => {
  const result = decideChainOutcome(CleanlinessStatus.CLEAN, 3, 3);
  assert.equal(result.chainStatus, ChainStatus.FINALIZED_CLEAN);
  assert.equal(result.canRetry, false);
  assert.equal(result.finalized, true);
});

test("decideChainOutcome: effective limit with extraAttempts allows more retries", () => {
  const effectiveMax = getEffectiveMaxAttempts(3, 2);
  assert.equal(effectiveMax, 5);
  const result = decideChainOutcome(CleanlinessStatus.MESSY, 4, effectiveMax);
  assert.equal(result.chainStatus, ChainStatus.IN_PROGRESS);
  assert.equal(result.canRetry, true);
});

test("decideChainOutcome: MESSY at effective limit escalates", () => {
  const effectiveMax = getEffectiveMaxAttempts(3, 1);
  assert.equal(effectiveMax, 4);
  const result = decideChainOutcome(CleanlinessStatus.MESSY, 4, effectiveMax);
  assert.equal(result.chainStatus, ChainStatus.ESCALATED);
  assert.equal(result.canRetry, false);
  assert.equal(result.escalationReason, "MAX_ATTEMPTS_REACHED");
});

test("getEffectiveMaxAttempts: handles negative extraAttempts", () => {
  const result = getEffectiveMaxAttempts(3, -5);
  assert.equal(result, 3);
});
