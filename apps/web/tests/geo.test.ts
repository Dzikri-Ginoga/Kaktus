import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { haversineDistanceMeters, isValidCoordinates } from "../src/lib/geo";

describe("geo utilities", () => {
  it("returns 0 meters for identical coordinates", () => {
    const dist = haversineDistanceMeters(-6.2, 106.816666, -6.2, 106.816666);
    assert.equal(dist, 0);
  });

  it("computes realistic short distance (~111m per 0.001 deg latitude)", () => {
    const dist = haversineDistanceMeters(-6.2, 106.8, -6.201, 106.8);
    assert.ok(dist > 105 && dist < 118, `Expected ~111m, got ${dist}`);
  });

  it("validates coordinate ranges accurately", () => {
    assert.equal(isValidCoordinates(-6.2, 106.8), true);
    assert.equal(isValidCoordinates(91, 106.8), false);
    assert.equal(isValidCoordinates(-6.2, -181), false);
    assert.equal(isValidCoordinates(Number.NaN, 106.8), false);
  });
});
