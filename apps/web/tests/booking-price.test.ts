import assert from "node:assert/strict";
import test from "node:test";
import { calculateBookingPrice } from "../src/lib/booking-price";

test("harga: voucher nominal tanpa addon tanpa service charge", () => {
  const r = calculateBookingPrice({
    roomSubtotal: 100000,
    addonSubtotal: 0,
    discount: 10000,
    serviceChargePercent: 0,
  });
  assert.equal(r.baseSubtotal, 100000);
  assert.equal(r.discountedSubtotal, 90000);
  assert.equal(r.serviceChargeAmount, 0);
  assert.equal(r.total, 90000);
});

test("harga: voucher dengan addon dan service charge 10%", () => {
  const r = calculateBookingPrice({
    roomSubtotal: 100000,
    addonSubtotal: 20000,
    discount: 10000,
    serviceChargePercent: 10,
  });
  assert.equal(r.baseSubtotal, 120000);
  assert.equal(r.discountedSubtotal, 110000);
  assert.equal(r.serviceChargeAmount, 11000);
  assert.equal(r.total, 121000);
});

test("harga: diskon lebih besar dari basis tidak membuat total negatif", () => {
  const r = calculateBookingPrice({
    roomSubtotal: 100000,
    addonSubtotal: 0,
    discount: 999999,
    serviceChargePercent: 0,
  });
  assert.equal(r.discountedSubtotal, 0);
  assert.equal(r.total, 0);
});

test("harga: service charge dihitung dari nilai setelah diskon", () => {
  const r = calculateBookingPrice({
    roomSubtotal: 100000,
    addonSubtotal: 50000,
    discount: 50000,
    serviceChargePercent: 10,
  });
  assert.equal(r.baseSubtotal, 150000);
  assert.equal(r.discountedSubtotal, 100000);
  assert.equal(r.serviceChargeAmount, 10000);
  assert.equal(r.total, 110000);
});

test("harga: tanpa voucher identik dengan sebelumnya", () => {
  const r = calculateBookingPrice({
    roomSubtotal: 100000,
    addonSubtotal: 0,
    discount: 0,
    serviceChargePercent: 0,
  });
  assert.equal(r.total, 100000);
  assert.equal(r.discountedSubtotal, r.baseSubtotal);
});
