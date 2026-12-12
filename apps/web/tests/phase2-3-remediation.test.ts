import assert from "node:assert/strict";
import test from "node:test";
import {
  getAvailableStartHours,
  RESERVATION_CLOSE_HOUR,
  RESERVATION_OPEN_HOUR,
  validateReservationHours,
} from "../src/lib/booking-hours";
import { createBookingSchema } from "../src/features/booking/schemas/booking";
import { transactionVoucherConfig } from "../src/features/admin/config/transaction-voucher";
import { STANDARD_MENU_CATEGORIES } from "../src/features/admin/components/MenuAndFnbCrudPanel";

test("getAvailableStartHours returns flexible hourly slots within 08:00–21:00 WIB", () => {
  assert.equal(RESERVATION_OPEN_HOUR, 8);
  assert.equal(RESERVATION_CLOSE_HOUR, 21);

  assert.deepEqual(
    getAvailableStartHours(1),
    [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20],
  );
  assert.deepEqual(
    getAvailableStartHours(2),
    [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19],
  );
  assert.deepEqual(
    getAvailableStartHours(4),
    [8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
  );
});

test("validateReservationHours enforces 08:00 start and 21:00 max end boundary", () => {
  assert.deepEqual(validateReservationHours(8, 1), { valid: true });
  assert.deepEqual(validateReservationHours(20, 1), { valid: true });
  assert.deepEqual(validateReservationHours(17, 4), { valid: true });
  assert.deepEqual(validateReservationHours(19, 2), { valid: true });

  assert.equal(validateReservationHours(7, 1).valid, false);
  assert.equal(validateReservationHours(21, 1).valid, false);
  assert.equal(validateReservationHours(20, 2).valid, false);
  assert.equal(validateReservationHours(19, 3).valid, false);
  assert.equal(validateReservationHours(18, 4).valid, false);
  assert.equal(validateReservationHours(10, 0).valid, false);
  assert.equal(validateReservationHours(10.5, 1).valid, false);
});

test("createBookingSchema enforces reservation hours and guestCount bounds", () => {
  const basePayload = {
    date: "2026-12-20",
    startHour: 19,
    durationHours: 2,
    roomIds: ["room_1"],
    guestName: "Budi Santoso",
    guestPhone: "081234567890",
  };

  const validRes = createBookingSchema.safeParse({
    ...basePayload,
    guestCount: 10,
  });
  assert.equal(validRes.success, true);

  const pastClose = createBookingSchema.safeParse({
    ...basePayload,
    startHour: 19,
    durationHours: 3, // ends 22:00 > 21:00
  });
  assert.equal(pastClose.success, false);

  const beforeOpen = createBookingSchema.safeParse({
    ...basePayload,
    startHour: 7,
    durationHours: 1,
  });
  assert.equal(beforeOpen.success, false);

  const invalidGuestCount = createBookingSchema.safeParse({
    ...basePayload,
    guestCount: 0,
  });
  assert.equal(invalidGuestCount.success, false);
});

test("MenuAndFnbCrudPanel categories match canonical ML databaseCategories", () => {
  const expected = Object.keys(
    transactionVoucherConfig.databaseCategories,
  ).sort();
  const actual = [...STANDARD_MENU_CATEGORIES].sort();
  assert.deepEqual(actual, expected);
});
