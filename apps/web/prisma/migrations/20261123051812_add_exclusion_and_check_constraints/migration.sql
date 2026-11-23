-- Enable btree_gist extension for combining equality and range operators in GiST indexes
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- Prevent overlapping bookings for the same room when BookingRoom is active
ALTER TABLE "BookingRoom"
  ADD CONSTRAINT "no_overlapping_active_room_bookings"
  EXCLUDE USING gist (
    "roomId" WITH =,
    tstzrange("startsAt", "endsAt") WITH &&
  )
  WHERE ("isActive");

-- CHECK constraint: Booking startsAt must be before endsAt
ALTER TABLE "Booking"
  ADD CONSTRAINT "booking_ends_after_starts"
  CHECK ("endsAt" > "startsAt");

-- CHECK constraint: BookingRoom startsAt must be before endsAt
ALTER TABLE "BookingRoom"
  ADD CONSTRAINT "booking_room_ends_after_starts"
  CHECK ("endsAt" > "startsAt");

-- CHECK constraint: Review rating must be between 1 and 5
ALTER TABLE "Review"
  ADD CONSTRAINT "review_rating_range"
  CHECK ("rating" >= 1 AND "rating" <= 5);
