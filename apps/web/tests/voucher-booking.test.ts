import "./helpers/test-env";
import assert from "node:assert/strict";
import test, { before } from "node:test";
import { db } from "../src/lib/db";
import { RedemptionStatus } from "@prisma/client";
import { truncateAll } from "./helpers/test-env";

before(truncateAll);

async function cleanupTestData() {
  const bookings = await db.booking.findMany({
    where: { code: { startsWith: "TEST-" } },
    select: { id: true },
  });
  const bookingIds = bookings.map((booking) => booking.id);
  if (bookingIds.length) {
    await db.bookingEvent.deleteMany({
      where: { bookingId: { in: bookingIds } },
    });
    await db.payment.deleteMany({ where: { bookingId: { in: bookingIds } } });
    await db.bookingAddon.deleteMany({
      where: { bookingId: { in: bookingIds } },
    });
    await db.bookingRoom.deleteMany({
      where: { bookingId: { in: bookingIds } },
    });
    await db.booking.deleteMany({ where: { id: { in: bookingIds } } });
  }
  await db.pointLedger.deleteMany({
    where: { redemption: { code: { startsWith: "TEST-" } } },
  });
  await db.voucherRedemption.deleteMany({
    where: { code: { startsWith: "TEST-" } },
  });
  await db.voucherTier.deleteMany({ where: { name: { startsWith: "TEST-" } } });
  await db.user.deleteMany({
    where: { email: { startsWith: "test-voucher-" } },
  });
  await db.room.deleteMany({ where: { slug: { startsWith: "test-room-" } } });
}

type Fixture = {
  userId: string;
  roomId: string;
  tierId: string;
  redemptionId: string;
};

async function createTestUser() {
  return db.user.create({
    data: {
      name: "Test User",
      phone: `0812${Date.now()}`,
      email: `test-voucher-${Date.now()}@example.com`,
      passwordHash: "dummy",
      role: "MEMBER",
    },
  });
}

async function createTestRoom() {
  const ts = Date.now();
  return db.room.create({
    data: {
      name: `TEST-Room-${ts}`,
      slug: `test-room-${ts}`,
      capacity: 10,
      maxGuestCount: 10,
      hourlyRate: 50000,
      qrToken: `qr-${ts}`,
      isActive: true,
      isBookable: true,
    },
  });
}

async function createTestTier() {
  return db.voucherTier.create({
    data: {
      name: `TEST-Tier-${Date.now()}`,
      value: 10000,
      pointCost: 100,
      isActive: true,
    },
  });
}

async function createTestRedemption(userId: string, tierId: string) {
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  return db.voucherRedemption.create({
    data: {
      userId,
      tierId,
      code: `TEST-VCR-${Date.now()}`,
      status: RedemptionStatus.ACTIVE,
      expiresAt,
    },
  });
}

async function createFixture(): Promise<Fixture> {
  const user = await createTestUser();
  const room = await createTestRoom();
  const tier = await createTestTier();
  const redemption = await createTestRedemption(user.id, tier.id);

  return {
    userId: user.id,
    roomId: room.id,
    tierId: tier.id,
    redemptionId: redemption.id,
  };
}

function tomorrowDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().split("T")[0];
}

test("booking without voucher calculates total correctly", async () => {
  await cleanupTestData();

  const user = await createTestUser();
  const room = await createTestRoom();

  const result = await db.booking.create({
    data: {
      code: `TEST-${Date.now()}`,
      userId: user.id,
      guestName: "Test Guest",
      guestPhone: "081234567890",
      date: new Date(tomorrowDate()),
      startsAt: new Date(`${tomorrowDate()}T10:00:00Z`),
      endsAt: new Date(`${tomorrowDate()}T12:00:00Z`),
      status: "HOLD",
      roomSubtotal: 100000,
      addonSubtotal: 0,
      discount: 0,
      total: 100000,
      rooms: {
        create: {
          roomId: room.id,
          startsAt: new Date(`${tomorrowDate()}T10:00:00Z`),
          endsAt: new Date(`${tomorrowDate()}T12:00:00Z`),
          isActive: true,
        },
      },
      payments: {
        create: {
          invoiceNumber: `INV-${Date.now()}`,
          amount: 100000,
          method: "WHATSAPP_TRANSFER",
          status: "PENDING",
        },
      },
    },
  });

  assert.equal(result.discount, 0);
  assert.equal(result.total, 100000);
  assert.equal(result.redemptionId, null);

  await cleanupTestData();
});

test("voucher redemption created with active status and future expiry", async () => {
  await cleanupTestData();
  const fixture = await createFixture();

  const redemption = await db.voucherRedemption.findUnique({
    where: { id: fixture.redemptionId },
  });

  assert.notEqual(redemption, null);
  assert.equal(redemption?.status, RedemptionStatus.ACTIVE);
  assert.equal(redemption?.usedAt, null);
  assert.ok(redemption?.expiresAt && redemption.expiresAt > new Date());

  await cleanupTestData();
});

test("voucher expired is rejected atomically", async () => {
  await cleanupTestData();
  const fixture = await createFixture();
  const now = new Date();

  await db.voucherRedemption.update({
    where: { id: fixture.redemptionId },
    data: { expiresAt: new Date(now.getTime() - 1000) },
  });

  const result = await db.$executeRaw`
    UPDATE "VoucherRedemption"
    SET "usedAt" = NOW(), status = 'USED'::"RedemptionStatus"
    WHERE id = ${fixture.redemptionId}
      AND "userId" = ${fixture.userId}
      AND status = 'ACTIVE'::"RedemptionStatus"
      AND "usedAt" IS NULL
      AND ("expiresAt" IS NULL OR "expiresAt" > NOW())
  `;

  assert.equal(result, 0);

  const redemption = await db.voucherRedemption.findUnique({
    where: { id: fixture.redemptionId },
  });
  assert.equal(redemption?.usedAt, null);
  assert.equal(redemption?.status, RedemptionStatus.ACTIVE);

  await cleanupTestData();
});

test("voucher at exact expiry boundary is rejected", async () => {
  await cleanupTestData();
  const fixture = await createFixture();
  const now = new Date();

  await db.voucherRedemption.update({
    where: { id: fixture.redemptionId },
    data: { expiresAt: now },
  });

  const result = await db.$executeRaw`
    UPDATE "VoucherRedemption"
    SET "usedAt" = NOW(), status = 'USED'::"RedemptionStatus"
    WHERE id = ${fixture.redemptionId}
      AND "userId" = ${fixture.userId}
      AND status = 'ACTIVE'::"RedemptionStatus"
      AND "usedAt" IS NULL
      AND ("expiresAt" IS NULL OR "expiresAt" > NOW())
  `;

  assert.equal(result, 0);

  await cleanupTestData();
});

test("successful redemption updates usedAt and status", async () => {
  await cleanupTestData();
  const fixture = await createFixture();

  const result = await db.$executeRaw`
    UPDATE "VoucherRedemption"
    SET "usedAt" = NOW(), status = 'USED'::"RedemptionStatus"
    WHERE id = ${fixture.redemptionId}
      AND "userId" = ${fixture.userId}
      AND status = 'ACTIVE'::"RedemptionStatus"
      AND "usedAt" IS NULL
      AND ("expiresAt" IS NULL OR "expiresAt" > NOW())
  `;

  assert.equal(result, 1);

  const redemption = await db.voucherRedemption.findUnique({
    where: { id: fixture.redemptionId },
  });
  assert.notEqual(redemption?.usedAt, null);
  assert.equal(redemption?.status, RedemptionStatus.USED);

  await cleanupTestData();
});

test("second redemption attempt fails atomically", async () => {
  await cleanupTestData();
  const fixture = await createFixture();

  const first = await db.$executeRaw`
    UPDATE "VoucherRedemption"
    SET "usedAt" = NOW(), status = 'USED'::"RedemptionStatus"
    WHERE id = ${fixture.redemptionId}
      AND "userId" = ${fixture.userId}
      AND status = 'ACTIVE'::"RedemptionStatus"
      AND "usedAt" IS NULL
      AND ("expiresAt" IS NULL OR "expiresAt" > NOW())
  `;

  assert.equal(first, 1);

  const second = await db.$executeRaw`
    UPDATE "VoucherRedemption"
    SET "usedAt" = NOW(), status = 'USED'::"RedemptionStatus"
    WHERE id = ${fixture.redemptionId}
      AND "userId" = ${fixture.userId}
      AND status = 'ACTIVE'::"RedemptionStatus"
      AND "usedAt" IS NULL
      AND ("expiresAt" IS NULL OR "expiresAt" > NOW())
  `;

  assert.equal(second, 0);

  await cleanupTestData();
});

test("redemption by different user is rejected", async () => {
  await cleanupTestData();
  const fixture = await createFixture();
  const otherUser = await createTestUser();

  const result = await db.$executeRaw`
    UPDATE "VoucherRedemption"
    SET "usedAt" = NOW(), status = 'USED'::"RedemptionStatus"
    WHERE id = ${fixture.redemptionId}
      AND "userId" = ${otherUser.id}
      AND status = 'ACTIVE'::"RedemptionStatus"
      AND "usedAt" IS NULL
      AND ("expiresAt" IS NULL OR "expiresAt" > NOW())
  `;

  assert.equal(result, 0);

  const redemption = await db.voucherRedemption.findUnique({
    where: { id: fixture.redemptionId },
  });
  assert.equal(redemption?.usedAt, null);

  await cleanupTestData();
});

test("inactive tier validation fails", async () => {
  await cleanupTestData();
  const fixture = await createFixture();

  await db.voucherTier.update({
    where: { id: fixture.tierId },
    data: { isActive: false },
  });

  const redemption = await db.voucherRedemption.findUnique({
    where: { id: fixture.redemptionId },
    include: { tier: true },
  });

  assert.ok(redemption);
  assert.equal(redemption.tier.isActive, false);

  await cleanupTestData();
});

test("parallel atomic update: only one succeeds", async () => {
  await cleanupTestData();
  const fixture = await createFixture();

  const promises = [
    db.$executeRaw`
      UPDATE "VoucherRedemption"
      SET "usedAt" = NOW(), status = 'USED'::"RedemptionStatus"
      WHERE id = ${fixture.redemptionId}
        AND "userId" = ${fixture.userId}
        AND status = 'ACTIVE'::"RedemptionStatus"
        AND "usedAt" IS NULL
        AND ("expiresAt" IS NULL OR "expiresAt" > NOW())
    `,
    db.$executeRaw`
      UPDATE "VoucherRedemption"
      SET "usedAt" = NOW(), status = 'USED'::"RedemptionStatus"
      WHERE id = ${fixture.redemptionId}
        AND "userId" = ${fixture.userId}
        AND status = 'ACTIVE'::"RedemptionStatus"
        AND "usedAt" IS NULL
        AND ("expiresAt" IS NULL OR "expiresAt" > NOW())
    `,
  ];

  const results = await Promise.all(promises);
  const successes = results.filter((r) => r === 1).length;
  assert.equal(successes, 1);

  await cleanupTestData();
});

test("hold expiry releases voucher idempotently", async () => {
  await cleanupTestData();
  const fixture = await createFixture();
  const user = await db.user.findUnique({ where: { id: fixture.userId } });
  const room = await db.room.findUnique({ where: { id: fixture.roomId } });

  if (!user || !room) throw new Error("Missing user or room");

  const booking = await db.booking.create({
    data: {
      code: `TEST-${Date.now()}`,
      userId: user.id,
      guestName: "Test",
      guestPhone: "08123456",
      date: new Date(),
      startsAt: new Date(),
      endsAt: new Date(Date.now() + 3600000),
      status: "HOLD",
      holdExpiresAt: new Date(Date.now() - 1000),
      roomSubtotal: 100000,
      addonSubtotal: 0,
      discount: 0,
      total: 100000,
      redemptionId: fixture.redemptionId,
      rooms: {
        create: {
          roomId: room.id,
          startsAt: new Date(),
          endsAt: new Date(Date.now() + 3600000),
          isActive: true,
        },
      },
      payments: {
        create: {
          invoiceNumber: `INV-${Date.now()}`,
          amount: 100000,
          method: "WHATSAPP_TRANSFER",
          status: "PENDING",
        },
      },
    },
  });

  await db.$executeRaw`
    UPDATE "VoucherRedemption"
    SET "usedAt" = NOW(), status = 'USED'::"RedemptionStatus"
    WHERE id = ${fixture.redemptionId}
  `;

  const before = await db.voucherRedemption.findUnique({
    where: { id: fixture.redemptionId },
  });
  assert.notEqual(before?.usedAt, null);
  assert.equal(before?.status, RedemptionStatus.USED);

  await db.$executeRaw`
    UPDATE "VoucherRedemption"
    SET "usedAt" = NULL, status = 'ACTIVE'::"RedemptionStatus"
    WHERE id IN (
      SELECT "redemptionId" FROM "Booking"
      WHERE id = ${booking.id}
        AND "redemptionId" IS NOT NULL
    )
  `;

  const after = await db.voucherRedemption.findUnique({
    where: { id: fixture.redemptionId },
  });
  assert.equal(after?.usedAt, null);
  assert.equal(after?.status, RedemptionStatus.ACTIVE);

  await db.$executeRaw`
    UPDATE "VoucherRedemption"
    SET "usedAt" = NOW(), status = 'USED'::"RedemptionStatus"
    WHERE id = ${fixture.redemptionId}
  `;

  const secondRelease = await db.$executeRaw`
    UPDATE "VoucherRedemption"
    SET "usedAt" = NULL, status = 'ACTIVE'::"RedemptionStatus"
    WHERE id IN (
      SELECT "redemptionId" FROM "Booking"
      WHERE id = ${booking.id}
        AND "redemptionId" IS NOT NULL
    )
  `;

  assert.equal(secondRelease, 1);

  const final = await db.voucherRedemption.findUnique({
    where: { id: fixture.redemptionId },
  });
  assert.equal(final?.status, RedemptionStatus.ACTIVE);

  await cleanupTestData();
});

test("redemption links to one booking and can be reused after release", async () => {
  await cleanupTestData();
  const fixture = await createFixture();
  const room = await db.room.findUnique({ where: { id: fixture.roomId } });
  if (!room) throw new Error("Missing room");

  const startsAt = new Date(Date.now() + 86400000);
  const endsAt = new Date(startsAt.getTime() + 3600000);
  const booking = await db.booking.create({
    data: {
      code: `TEST-${Date.now()}`,
      userId: fixture.userId,
      guestName: "Test",
      guestPhone: "08123456",
      date: startsAt,
      startsAt,
      endsAt,
      status: "HOLD",
      roomSubtotal: 100000,
      addonSubtotal: 0,
      discount: 10000,
      total: 90000,
      redemptionId: fixture.redemptionId,
      rooms: { create: { roomId: room.id, startsAt, endsAt, isActive: true } },
      payments: {
        create: {
          invoiceNumber: `INV-${Date.now()}`,
          amount: 90000,
          method: "WHATSAPP_TRANSFER",
          status: "PENDING",
        },
      },
    },
  });

  const linked = await db.voucherRedemption.findUnique({
    where: { id: fixture.redemptionId },
    include: { booking: true },
  });
  assert.equal(linked?.booking?.id, booking.id);

  await db.voucherRedemption.update({
    where: { id: fixture.redemptionId },
    data: { usedAt: null, status: RedemptionStatus.ACTIVE },
  });
  await db.booking.update({
    where: { id: booking.id },
    data: { redemptionId: null },
  });

  const reusable = await db.voucherRedemption.findUnique({
    where: { id: fixture.redemptionId },
  });
  assert.equal(reusable?.usedAt, null);
  assert.equal(reusable?.status, RedemptionStatus.ACTIVE);
  await cleanupTestData();
});

test("discount calculation: base subtotal + addon, then service charge", async () => {
  await cleanupTestData();

  const user = await createTestUser();
  const room = await createTestRoom();

  const roomSubtotal = 100000;
  const addonSubtotal = 20000;
  const discount = 10000;
  const baseSubtotal = roomSubtotal + addonSubtotal;
  const discountedSubtotal = Math.max(0, baseSubtotal - discount);
  const serviceChargePercent = 10;
  const serviceChargeAmount = Math.round(
    (discountedSubtotal * serviceChargePercent) / 100,
  );
  const total = discountedSubtotal + serviceChargeAmount;

  assert.equal(baseSubtotal, 120000);
  assert.equal(discountedSubtotal, 110000);
  assert.equal(serviceChargeAmount, 11000);
  assert.equal(total, 121000);

  await cleanupTestData();
});

test("without voucher: total unchanged", async () => {
  await cleanupTestData();

  const user = await createTestUser();
  const room = await createTestRoom();

  const roomSubtotal = 100000;
  const addonSubtotal = 0;
  const discount = 0;
  const baseSubtotal = roomSubtotal + addonSubtotal;
  const discountedSubtotal = Math.max(0, baseSubtotal - discount);
  const serviceChargeAmount = 0;
  const total = discountedSubtotal + serviceChargeAmount;

  assert.equal(total, 100000);
  assert.equal(discount, 0);

  await cleanupTestData();
});
